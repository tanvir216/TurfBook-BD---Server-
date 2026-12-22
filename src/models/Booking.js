const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    player: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    turf: { type: mongoose.Schema.Types.ObjectId, ref: "Turf", required: true },
    // Copied from the turf at booking time so owner queries stay simple
    // even if the turf is edited later.
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    date: { type: String, required: true }, // "YYYY-MM-DD" (local booking date)
    startHour: { type: Number, required: true, min: 0, max: 23 }, // 18 = 6 PM
    endHour: { type: Number, required: true, min: 1, max: 24 }, // 20 = 8 PM
    totalPrice: { type: Number, required: true, min: 0 }, // BDT, calculated on server
    // Booking lifecycle: Pending -> Approved -> Completed, or Cancelled.
    status: {
      type: String,
      enum: ["Pending", "Approved", "Completed", "Cancelled"],
      default: "Pending",
    },
    // Payment is tracked separately: a booking can be Pending + Paid
    // (player paid, waiting for owner approval).
    paymentStatus: {
      type: String,
      enum: ["Unpaid", "Paid", "Failed"],
      default: "Unpaid",
    },
    stripeSessionId: { type: String, default: "" },
  },
  { timestamps: true },
);

// Speeds up the double-booking overlap check (same turf + same date).
bookingSchema.index({ turf: 1, date: 1 });

module.exports = mongoose.model("Booking", bookingSchema);
