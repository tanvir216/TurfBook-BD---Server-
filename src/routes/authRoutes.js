const express = require("express");
const bcrypt = require("bcryptjs");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const { verifyToken } = require("../middleware/auth");
const { sendTokenCookie, clearTokenCookie } = require("../utils/token");
const { validateRegister, isValidEmail } = require("../utils/validators");

const router = express.Router();

// POST /api/auth/register  { name, email, password, role: "player" | "owner" }
router.post("/register", async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const error = validateRegister({ name, email, password, role });
    if (error) return res.status(400).json({ success: false, message: error });

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing)
      return res
        .status(409)
        .json({
          success: false,
          message: "An account with this email already exists",
        });

    // Never store the plain password — store a bcrypt hash.
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      role: role === "owner" ? "owner" : "player", // admin can never be self-chosen
    });

    sendTokenCookie(res, user);
    return res
      .status(201)
      .json({
        success: true,
        message: "Registration successful",
        user: user.toSafeJSON(),
      });
  } catch (error) {
    return res
      .status(500)
      .json({
        success: false,
        message: "Registration failed. Please try again.",
      });
  }
});

// POST /api/auth/login  { email, password }
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!isValidEmail(email) || !password) {
      return res
        .status(400)
        .json({ success: false, message: "Email and password are required" });
    }
    const user = await User.findOne({
      email: email.toLowerCase().trim(),
    }).select("+password");
    // Same message for wrong email and wrong password, so attackers
    // cannot guess which emails are registered.
    if (!user || !user.password) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password" });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password" });
    if (user.isBlocked) {
      return res
        .status(403)
        .json({
          success: false,
          message: "Your account has been blocked by admin",
        });
    }

    sendTokenCookie(res, user);
    return res.json({
      success: true,
      message: "Login successful",
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Login failed. Please try again." });
  }
});

// POST /api/auth/google  { credential, role? }
// The client sends the Google ID token; we verify it with Google using our
// client ID, then issue OUR OWN JWT — the rest of the app only knows our JWT.
router.post("/google", async (req, res) => {
  try {
    const { credential, role } = req.body;
    if (!process.env.GOOGLE_CLIENT_ID) {
      return res
        .status(503)
        .json({
          success: false,
          message:
            "Google login is not configured on the server (GOOGLE_CLIENT_ID missing)",
        });
    }
    if (!credential)
      return res
        .status(400)
        .json({ success: false, message: "Google credential is required" });

    const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload?.email)
      return res
        .status(401)
        .json({ success: false, message: "Could not verify Google account" });

    let user = await User.findOne({ email: payload.email.toLowerCase() });
    if (!user) {
      user = await User.create({
        name: payload.name || payload.email.split("@")[0],
        email: payload.email.toLowerCase(),
        role: role === "owner" ? "owner" : "player", // new Google users default to player
        authProvider: "google",
        avatar: payload.picture || "",
      });
    }
    if (user.isBlocked) {
      return res
        .status(403)
        .json({
          success: false,
          message: "Your account has been blocked by admin",
        });
    }

    sendTokenCookie(res, user);
    return res.json({
      success: true,
      message: "Login successful",
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return res
      .status(401)
      .json({
        success: false,
        message: "Google login failed. Please try again.",
      });
  }
});

// GET /api/auth/me — who is logged in? (used by the client on page load)
router.get("/me", verifyToken, (req, res) => {
  return res.json({ success: true, user: req.user.toSafeJSON() });
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  clearTokenCookie(res);
  return res.json({ success: true, message: "Logged out successfully" });
});

module.exports = router;
