const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email"],
    },
    // select:false means the hash is never returned by normal queries.
    // Login explicitly asks for it with .select("+password").
    password: { type: String, select: false },
    role: { type: String, enum: ["player", "owner", "admin"], default: "player" },
    // Admin can block a user; a blocked user cannot log in or use the API.
    isBlocked: { type: Boolean, default: false },
    authProvider: { type: String, enum: ["local", "google"], default: "local" },
    avatar: { type: String, default: "" },
  },
  { timestamps: true }
);

// One safe shape we return to the client everywhere (never the password).
userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    isBlocked: this.isBlocked,
    authProvider: this.authProvider,
    avatar: this.avatar,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model("User", userSchema);
