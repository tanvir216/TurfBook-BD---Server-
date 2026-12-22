const mongoose = require("mongoose");

// A payment record is created only AFTER the server verifies the Stripe
// session. The admin dashboard lists these records.
const paymentSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
    },
    player: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    amount: { type: Number, required: true }, // BDT
    currency: { type: String, default: "bdt" },
    method: { type: String, default: "Stripe" },
    transactionId: { type: String, required: true, unique: true }, // Stripe session id
    status: { type: String, enum: ["Paid", "Failed"], default: "Paid" },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Payment", paymentSchema);
