const express = require("express");
const Stripe = require("stripe");
const Booking = require("../models/Booking");
const Payment = require("../models/Payment");
const { verifyToken, verifyRole } = require("../middleware/auth");

const router = express.Router();

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

function clientBaseUrl() {
  return (process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")[0]
    .trim();
}

router.post(
  "/checkout",
  verifyToken,
  verifyRole("player", "admin"),
  async (req, res) => {
    try {
      const stripe = getStripe();
      if (!stripe) {
        return res.status(503).json({
          success: false,
          message:
            "Online payment is not configured yet (STRIPE_SECRET_KEY missing on the server)",
        });
      }
      const booking = await Booking.findById(req.body.bookingId).populate(
        "turf",
        "name area",
      );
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
            message: "You can only pay for your own bookings",
          });
      }
      if (booking.paymentStatus === "Paid") {
        return res
          .status(400)
          .json({ success: false, message: "This booking is already paid" });
      }
      if (booking.status === "Cancelled") {
        return res
          .status(400)
          .json({
            success: false,
            message: "A cancelled booking cannot be paid",
          });
      }

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        allowed_payment_method_types: ["card"],
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "bdt",
              unit_amount: Math.round(booking.totalPrice * 100),
              product_data: {
                name: `${booking.turf.name} (${booking.turf.area})`,
                description: `Turf booking on ${booking.date}, ${booking.startHour}:00 - ${booking.endHour}:00`,
              },
            },
          },
        ],
        metadata: {
          bookingId: booking._id.toString(),
          playerId: req.user._id.toString(),
        },
        success_url: `${clientBaseUrl()}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientBaseUrl()}/payment/cancel?bookingId=${booking._id}`,
      });

      booking.stripeSessionId = session.id;
      await booking.save();
      return res.json({ success: true, url: session.url });
    } catch (error) {
      console.error("Stripe checkout error:", error.message);
      return res
        .status(500)
        .json({
          success: false,
          message: "Could not start payment. Please try again.",
        });
    }
  },
);

router.post(
  "/verify",
  verifyToken,
  verifyRole("player", "admin"),
  async (req, res) => {
    try {
      const stripe = getStripe();
      if (!stripe) {
        return res.status(503).json({
          success: false,
          message:
            "Online payment is not configured yet (STRIPE_SECRET_KEY missing on the server)",
        });
      }
      const { sessionId } = req.body;
      if (!sessionId)
        return res
          .status(400)
          .json({ success: false, message: "sessionId is required" });

      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.payment_status !== "paid") {
        return res
          .status(400)
          .json({ success: false, message: "Payment was not completed" });
      }

      const booking = await Booking.findById(session.metadata.bookingId);
      if (!booking)
        return res
          .status(404)
          .json({
            success: false,
            message: "Booking not found for this payment",
          });
      if (
        req.user.role !== "admin" &&
        booking.player.toString() !== req.user._id.toString()
      ) {
        return res
          .status(403)
          .json({
            success: false,
            message: "This payment belongs to another user",
          });
      }

      if (booking.paymentStatus !== "Paid") {
        booking.paymentStatus = "Paid";
        await booking.save();
        await Payment.findOneAndUpdate(
          { transactionId: session.id },
          {
            booking: booking._id,
            player: booking.player,
            amount: booking.totalPrice,
            currency: "bdt",
            method: "Stripe",
            transactionId: session.id,
            status: "Paid",
          },
          { upsert: true, returnDocument: "after" },
        );
      }

      return res.json({
        success: true,
        message: "Payment verified. Waiting for owner approval.",
        booking,
      });
    } catch (error) {
      console.error("Stripe verify error:", error.message);
      return res
        .status(500)
        .json({ success: false, message: "Payment verification failed" });
    }
  },
);

router.get("/", verifyToken, verifyRole("admin"), async (req, res) => {
  try {
    const payments = await Payment.find()
      .populate("player", "name email")
      .populate({
        path: "booking",
        select: "date startHour endHour status turf",
        populate: { path: "turf", select: "name area" },
      })
      .sort({ createdAt: -1 });
    const totalRevenue = payments
      .filter((p) => p.status === "Paid")
      .reduce((sum, p) => sum + p.amount, 0);
    return res.json({ success: true, payments, totalRevenue });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Could not load payments" });
  }
});

module.exports = router;
