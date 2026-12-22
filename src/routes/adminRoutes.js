const express = require("express");
const User = require("../models/User");
const { verifyToken, verifyRole } = require("../middleware/auth");

const router = express.Router();

// Every route in this file is admin-only. verifyToken checks WHO you are,
// verifyRole("admin") checks whether you are ALLOWED here.
router.use(verifyToken, verifyRole("admin"));

// GET /api/admin/users?search=&role=
router.get("/users", async (req, res) => {
  try {
    const filter = {};
    if (req.query.role) filter.role = req.query.role;
    if (req.query.search) {
      const regex = new RegExp(
        req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i",
      );
      filter.$or = [{ name: regex }, { email: regex }];
    }
    const users = await User.find(filter).sort({ createdAt: -1 });
    return res.json({ success: true, users: users.map((u) => u.toSafeJSON()) });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Could not load users" });
  }
});

// PATCH /api/admin/users/:id/role  { role }
router.patch("/users/:id/role", async (req, res) => {
  try {
    const { role } = req.body;
    if (!["player", "owner", "admin"].includes(role)) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Role must be player, owner or admin",
        });
    }
    if (req.params.id === req.user._id.toString()) {
      return res
        .status(400)
        .json({ success: false, message: "You cannot change your own role" });
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { returnDocument: "after" },
    );
    if (!user)
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    return res.json({
      success: true,
      message: `${user.name} is now a ${role}`,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Could not change user role" });
  }
});

// PATCH /api/admin/users/:id/block  { isBlocked: true | false }
router.patch("/users/:id/block", async (req, res) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res
        .status(400)
        .json({ success: false, message: "You cannot block yourself" });
    }
    const isBlocked = req.body.isBlocked === true;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isBlocked },
      { returnDocument: "after" },
    );
    if (!user)
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    return res.json({
      success: true,
      message: isBlocked
        ? `${user.name} has been blocked`
        : `${user.name} has been unblocked`,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Could not update user" });
  }
});

module.exports = router;
