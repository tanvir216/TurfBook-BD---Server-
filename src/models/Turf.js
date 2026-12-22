const mongoose = require("mongoose");

const turfSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 100,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 1000,
    },
    area: { type: String, required: true, trim: true }, // e.g. Mirpur, Uttara
    address: { type: String, required: true, trim: true, maxlength: 200 },
    sportType: {
      type: String,
      enum: ["Football", "Cricket", "Badminton", "Multi-sport"],
      required: true,
    },
    surface: {
      type: String,
      enum: ["Artificial Grass", "Natural Grass", "Concrete", "Indoor Court"],
      required: true,
    },
    capacity: { type: Number, required: true, min: 2, max: 100 }, // players it fits
    pricePerHour: { type: Number, required: true, min: 100, max: 100000 }, // BDT
    image: { type: String, default: "" },
    facilities: { type: [String], default: [] }, // e.g. ["Floodlights", "Parking"]
    openingHour: { type: Number, default: 6, min: 0, max: 23 }, // 6 = 6 AM
    closingHour: { type: Number, default: 23, min: 1, max: 24 }, // 23 = 11 PM
    rating: { type: Number, default: 0, min: 0, max: 5 },
    totalReviews: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

module.exports = mongoose.model("Turf", turfSchema);
