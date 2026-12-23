const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email"],
    },
    password: { type: String, select: false },
    role: {
      type: String,
      enum: ["player", "owner", "admin"],
      default: "player",
    },
    isBlocked: { type: Boolean, default: false },
    authProvider: { type: String, enum: ["local", "google"], default: "local" },
    avatar: { type: String, default: "" },
    savedTurfs: [{ type: mongoose.Schema.Types.ObjectId, ref: "Turf" }],
  },
  { timestamps: true },
);

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    isBlocked: this.isBlocked,
    authProvider: this.authProvider,
    avatar: this.avatar,
    savedTurfs: (this.savedTurfs || []).map((id) => id.toString()),
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model("User", userSchema);
