const express = require("express");
const Turf = require("../models/Turf");
const Booking = require("../models/Booking");
const { verifyToken, verifyRole } = require("../middleware/auth");
const { validateTurf } = require("../utils/validators");

const router = express.Router();

// Escape user input before putting it in a RegExp (search text is not code).
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/turfs?search=&area=&sportType=&minPrice=&maxPrice=&sort=&page=&limit=
// Public listing with SERVER-SIDE search, filter, sort and pagination.
router.get("/", async (req, res) => {
  try {
    const { search, area, sportType, minPrice, maxPrice, sort } = req.query;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(24, Math.max(1, parseInt(req.query.limit) || 9));

    const filter = { isActive: true };
    if (search) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [{ name: regex }, { area: regex }, { address: regex }];
    }
    if (area) filter.area = new RegExp(`^${escapeRegex(area.trim())}$`, "i");
    if (sportType) filter.sportType = sportType;
    if (minPrice || maxPrice) {
      filter.pricePerHour = {};
      if (minPrice) filter.pricePerHour.$gte = Number(minPrice);
      if (maxPrice) filter.pricePerHour.$lte = Number(maxPrice);
    }

    const sortOptions = {
      "price-asc": { pricePerHour: 1 },
      "price-desc": { pricePerHour: -1 },
      newest: { createdAt: -1 },
      rating: { rating: -1, totalReviews: -1 },
    };
    const sortBy = sortOptions[sort] || { createdAt: -1 };

    const total = await Turf.countDocuments(filter);
    const turfs = await Turf.find(filter)
      .populate("owner", "name email")
      .sort(sortBy)
      .skip((page - 1) * limit)
      .limit(limit);

    return res.json({
      success: true,
      turfs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Could not load turfs" });
  }
});

// GET /api/turfs/areas — distinct areas for the filter dropdown
router.get("/areas", async (req, res) => {
  try {
    const areas = await Turf.distinct("area", { isActive: true });
    return res.json({ success: true, areas: areas.sort() });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Could not load areas" });
  }
});

// GET /api/turfs/my — turfs owned by the logged-in owner
// (declared before "/:id" so "my" is not treated as an id)
router.get(
  "/my",
  verifyToken,
  verifyRole("owner", "admin"),
  async (req, res) => {
    try {
      const filter = req.user.role === "admin" ? {} : { owner: req.user._id };
      const turfs = await Turf.find(filter).sort({ createdAt: -1 });
      return res.json({ success: true, turfs });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not load your turfs" });
    }
  },
);

// GET /api/turfs/:id — public details
router.get("/:id", async (req, res) => {
  try {
    const turf = await Turf.findById(req.params.id).populate(
      "owner",
      "name email",
    );
    if (!turf)
      return res
        .status(404)
        .json({ success: false, message: "Turf not found" });
    return res.json({ success: true, turf });
  } catch (error) {
    return res.status(404).json({ success: false, message: "Turf not found" });
  }
});

// GET /api/turfs/:id/availability?date=YYYY-MM-DD
// Returns the hour ranges already taken, so the client can disable those slots.
router.get("/:id/availability", async (req, res) => {
  try {
    const { date } = req.query;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res
        .status(400)
        .json({
          success: false,
          message: "A valid date (YYYY-MM-DD) is required",
        });
    }
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    const bookings = await Booking.find({
      turf: req.params.id,
      date,
      status: { $in: ["Pending", "Approved", "Completed"] },
      $or: [
        { paymentStatus: "Paid" },
        { status: { $in: ["Approved", "Completed"] } },
        // A fresh unpaid booking holds its slot for 15 minutes while paying.
        { paymentStatus: "Unpaid", createdAt: { $gte: fifteenMinutesAgo } },
      ],
    }).select("startHour endHour status paymentStatus");

    return res.json({
      success: true,
      bookedSlots: bookings.map((b) => ({
        startHour: b.startHour,
        endHour: b.endHour,
      })),
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Could not load availability" });
  }
});

// POST /api/turfs — owner (or admin) creates a turf
router.post(
  "/",
  verifyToken,
  verifyRole("owner", "admin"),
  async (req, res) => {
    try {
      const error = validateTurf(req.body);
      if (error)
        return res.status(400).json({ success: false, message: error });

      const turf = await Turf.create({
        ...pickTurfFields(req.body),
        owner: req.user._id, // owner always comes from the token, never from the client
      });
      return res
        .status(201)
        .json({ success: true, message: "Turf created successfully", turf });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not create turf" });
    }
  },
);

// PUT /api/turfs/:id — owner edits OWN turf; admin can edit any
router.put(
  "/:id",
  verifyToken,
  verifyRole("owner", "admin"),
  async (req, res) => {
    try {
      const turf = await Turf.findById(req.params.id);
      if (!turf)
        return res
          .status(404)
          .json({ success: false, message: "Turf not found" });

      // Ownership check on the server — hiding the edit button is not enough.
      if (
        req.user.role !== "admin" &&
        turf.owner.toString() !== req.user._id.toString()
      ) {
        return res
          .status(403)
          .json({
            success: false,
            message: "You can only edit your own turfs",
          });
      }

      const merged = { ...turf.toObject(), ...pickTurfFields(req.body) };
      const error = validateTurf(merged);
      if (error)
        return res.status(400).json({ success: false, message: error });

      Object.assign(turf, pickTurfFields(req.body));
      await turf.save();
      return res.json({
        success: true,
        message: "Turf updated successfully",
        turf,
      });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not update turf" });
    }
  },
);

// DELETE /api/turfs/:id — owner deletes OWN turf; admin can delete any
router.delete(
  "/:id",
  verifyToken,
  verifyRole("owner", "admin"),
  async (req, res) => {
    try {
      const turf = await Turf.findById(req.params.id);
      if (!turf)
        return res
          .status(404)
          .json({ success: false, message: "Turf not found" });
      if (
        req.user.role !== "admin" &&
        turf.owner.toString() !== req.user._id.toString()
      ) {
        return res
          .status(403)
          .json({
            success: false,
            message: "You can only delete your own turfs",
          });
      }
      await turf.deleteOne();
      return res.json({ success: true, message: "Turf deleted successfully" });
    } catch (error) {
      return res
        .status(500)
        .json({ success: false, message: "Could not delete turf" });
    }
  },
);

// Only these fields may come from the client. This stops a user from
// sending e.g. { owner: "someone-else", rating: 5 } in the request body.
function pickTurfFields(body) {
  const fields = {};
  const allowed = [
    "name",
    "description",
    "area",
    "address",
    "sportType",
    "surface",
    "capacity",
    "pricePerHour",
    "image",
    "facilities",
    "openingHour",
    "closingHour",
  ];
  for (const key of allowed) {
    if (body[key] !== undefined) fields[key] = body[key];
  }
  if (fields.capacity !== undefined) fields.capacity = Number(fields.capacity);
  if (fields.pricePerHour !== undefined)
    fields.pricePerHour = Number(fields.pricePerHour);
  if (fields.openingHour !== undefined)
    fields.openingHour = Number(fields.openingHour);
  if (fields.closingHour !== undefined)
    fields.closingHour = Number(fields.closingHour);
  if (typeof fields.facilities === "string") {
    fields.facilities = fields.facilities
      .split(",")
      .map((f) => f.trim())
      .filter(Boolean);
  }
  return fields;
}

module.exports = router;
