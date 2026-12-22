const express = require("express");
const Booking = require("../models/Booking");
const Turf = require("../models/Turf");
const { verifyToken, verifyRole } = require("../middleware/auth");
const { validateBooking } = require("../utils/validators");

const router = express.Router();

const populateBooking = (query) =>
  query
    .populate("turf", "name area address image pricePerHour sportType")
    .populate("player", "name email")
    .populate("owner", "name email");

// ---------------------------------------------------------------------------
// THE BUSINESS RULE: no double booking.
// Two time ranges overlap when:  newStart < existingEnd  AND  newEnd > existingStart
// Example: existing 18-20, new 19-21 -> 19 < 20 and 21 > 18 -> overlap. Blocked.
//          existing 18-20, new 20-22 -> 20 < 20 is false -> no overlap. Allowed.
// A slot counts as taken when the existing booking is Paid / Approved /
// Completed, or a fresh Unpaid Pending booking (< 15 min old, player is
// probably on the payment page right now). Old unpaid bookings free the slot.
// ---------------------------------------------------------------------------
async function findOverlappingBooking(turfId, date, startHour, endHour) {
  const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
  return Booking.findOne({
    turf: turfId,
    date,
    status: { $in: ["Pending", "Approved", "Completed"] },
    startHour: { $lt: endHour },
    endHour: { $gt: startHour },
    $or: [
      { paymentStatus: "Paid" },
      { status: { $in: ["Approved", "Completed"] } },
      { paymentStatus: "Unpaid", createdAt: { $gte: fifteenMinutesAgo } },
    ],
  });
}

// POST /api/bookings — player creates a booking (Pending + Unpaid, slot held)
router.post(
  "/",
  verifyToken,
  verifyRole("player", "admin"),
  async (req, res) => {
    try {
      const { turfId, date, startHour, endHour } = req.body;
      const error = validateBooking({ date, startHour, endHour });
      if (error)
        return res.status(400).json({ success: false, message: error });

      const turf = await Turf.findById(turfId);
      if (!turf || !turf.isActive)
        return res
          .status(404)
          .json({ success: false, message: "Turf not found" });

      const start = Number(startHour);
      const end = Number(endHour);
      if (start < turf.openingHour || end > turf.closingHour) {
        return res.status(400).json({
          success: false,
          message: `This turf is open from ${turf.openingHour}:00 to ${turf.closingHour}:00`,
        });
      }

      const overlap = await findOverlappingBooking(turf._id, date, start, end);
      if (overlap) {
        return res.status(409).json({
          success: false,
          message:
            "This time slot is already booked. Please choose another slot.",
        });
      }

      // Price is calculated on the SERVER from the turf's price.
      // We never trust a price sent by the client.
      const totalPrice = (end - start) * turf.pricePerHour;

      const booking = await Booking.create({
        player: req.user._id,
        turf: turf._id,
        owner: turf.owner,
        date,
        startHour: start,
        endHour: end,
        totalPrice,
        status: "Pending",
        paymentStatus: "Unpaid",
      });

      const populated = await populateBooking(Booking.findById(booking._id));
      return res
        .status(201)
        .json({
          success: true,
          message: "Booking created. Please complete payment.",
          booking: populated,
        });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not create booking" });
    }
  },
);

// GET /api/bookings/my — player's own booking history (with payment status)
router.get(
  "/my",
  verifyToken,
  verifyRole("player", "admin"),
  async (req, res) => {
    try {
      const bookings = await populateBooking(
        Booking.find({ player: req.user._id }).sort({ createdAt: -1 }),
      );
      return res.json({ success: true, bookings });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not load your bookings" });
    }
  },
);

// GET /api/bookings/requests — booking requests for the owner's turfs
router.get(
  "/requests",
  verifyToken,
  verifyRole("owner", "admin"),
  async (req, res) => {
    try {
      const filter = req.user.role === "admin" ? {} : { owner: req.user._id };
      const bookings = await populateBooking(
        Booking.find(filter).sort({ createdAt: -1 }),
      );
      return res.json({ success: true, bookings });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not load booking requests" });
    }
  },
);

// GET /api/bookings — admin sees all bookings
router.get("/", verifyToken, verifyRole("admin"), async (req, res) => {
  try {
    const bookings = await populateBooking(
      Booking.find().sort({ createdAt: -1 }),
    );
    return res.json({ success: true, bookings });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Could not load bookings" });
  }
});

// PATCH /api/bookings/:id/status  { status: "Approved" | "Cancelled" | "Completed" }
// Owner approves / declines / completes bookings for OWN turfs; admin can do any.
router.patch(
  "/:id/status",
  verifyToken,
  verifyRole("owner", "admin"),
  async (req, res) => {
    try {
      const { status } = req.body;
      if (!["Approved", "Cancelled", "Completed"].includes(status)) {
        return res
          .status(400)
          .json({
            success: false,
            message: "Status must be Approved, Cancelled or Completed",
          });
      }
      const booking = await Booking.findById(req.params.id);
      if (!booking)
        return res
          .status(404)
          .json({ success: false, message: "Booking not found" });
      if (
        req.user.role !== "admin" &&
        booking.owner.toString() !== req.user._id.toString()
      ) {
        return res
          .status(403)
          .json({
            success: false,
            message: "You can only manage bookings for your own turfs",
          });
      }
      // Simple state machine: only sensible transitions are allowed.
      const allowedFrom = {
        Approved: ["Pending"],
        Cancelled: ["Pending", "Approved"],
        Completed: ["Approved"],
      };
      if (!allowedFrom[status].includes(booking.status)) {
        return res.status(400).json({
          success: false,
          message: `A ${booking.status} booking cannot be changed to ${status}`,
        });
      }
      booking.status = status;
      await booking.save();
      const populated = await populateBooking(Booking.findById(booking._id));
      return res.json({
        success: true,
        message: `Booking ${status.toLowerCase()} successfully`,
        booking: populated,
      });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not update booking status" });
    }
  },
);

// PATCH /api/bookings/:id/cancel — player cancels OWN Pending/Approved booking
router.patch(
  "/:id/cancel",
  verifyToken,
  verifyRole("player", "admin"),
  async (req, res) => {
    try {
      const booking = await Booking.findById(req.params.id);
      if (!booking)
        return res
          .status(404)
          .json({ success: false, message: "Booking not found" });
      if (
        req.user.role !== "admin" &&
        booking.player.toString() !== req.user._id.toString()
      ) {
        return res
          .status(403)
          .json({
            success: false,
            message: "You can only cancel your own bookings",
          });
      }
      if (!["Pending", "Approved"].includes(booking.status)) {
        return res
          .status(400)
          .json({
            success: false,
            message: `A ${booking.status} booking cannot be cancelled`,
          });
      }
      booking.status = "Cancelled";
      await booking.save();
      return res.json({
        success: true,
        message: "Booking cancelled successfully",
        booking,
      });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not cancel booking" });
    }
  },
);

// DELETE /api/bookings/:id — player deletes OWN cancelled booking (cleanup)
router.delete(
  "/:id",
  verifyToken,
  verifyRole("player", "admin"),
  async (req, res) => {
    try {
      const booking = await Booking.findById(req.params.id);
      if (!booking)
        return res
          .status(404)
          .json({ success: false, message: "Booking not found" });
      if (
        req.user.role !== "admin" &&
        booking.player.toString() !== req.user._id.toString()
      ) {
        return res
          .status(403)
          .json({
            success: false,
            message: "You can only delete your own bookings",
          });
      }
      if (booking.status !== "Cancelled") {
        return res
          .status(400)
          .json({
            success: false,
            message: "Only cancelled bookings can be deleted",
          });
      }
      await booking.deleteOne();
      return res.json({
        success: true,
        message: "Booking deleted successfully",
      });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not delete booking" });
    }
  },
);

module.exports = router;
