const express = require("express");
const User = require("../models/User");
const Turf = require("../models/Turf");
const Booking = require("../models/Booking");
const Payment = require("../models/Payment");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

// GET /api/dashboard/stats
// One endpoint, three different answers: the stats depend on the caller's
// role, and every number comes from real database queries.
router.get("/stats", verifyToken, async (req, res) => {
  try {
    const user = req.user;

    if (user.role === "admin") {
      const [
        totalUsers,
        totalTurfs,
        totalBookings,
        payments,
        bookingsByStatus,
      ] = await Promise.all([
        User.countDocuments(),
        Turf.countDocuments(),
        Booking.countDocuments(),
        Payment.find({ status: "Paid" }),
        Booking.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      ]);
      return res.json({
        success: true,
        role: "admin",
        stats: {
          totalUsers,
          totalTurfs,
          totalBookings,
          totalRevenue: payments.reduce((sum, p) => sum + p.amount, 0),
        },
        chart: statusChart(bookingsByStatus),
      });
    }

    if (user.role === "owner") {
      const myBookings = await Booking.find({ owner: user._id });
      const [myTurfs, bookingsByStatus] = await Promise.all([
        Turf.countDocuments({ owner: user._id }),
        Booking.aggregate([
          { $match: { owner: user._id } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
      ]);
      return res.json({
        success: true,
        role: "owner",
        stats: {
          myTurfs,
          totalBookings: myBookings.length,
          pendingRequests: myBookings.filter((b) => b.status === "Pending")
            .length,
          totalRevenue: myBookings
            .filter(
              (b) => b.paymentStatus === "Paid" && b.status !== "Cancelled",
            )
            .reduce((sum, b) => sum + b.totalPrice, 0),
        },
        chart: statusChart(bookingsByStatus),
      });
    }

    // player
    const myBookings = await Booking.find({ player: user._id });
    const bookingsByStatus = await Booking.aggregate([
      { $match: { player: user._id } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]);
    return res.json({
      success: true,
      role: "player",
      stats: {
        totalBookings: myBookings.length,
        upcomingBookings: myBookings.filter((b) =>
          ["Pending", "Approved"].includes(b.status),
        ).length,
        completedBookings: myBookings.filter((b) => b.status === "Completed")
          .length,
        totalSpent: myBookings
          .filter((b) => b.paymentStatus === "Paid")
          .reduce((sum, b) => sum + b.totalPrice, 0),
      },
      chart: statusChart(bookingsByStatus),
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "Could not load dashboard stats" });
  }
});

// Always return all four statuses (0 when none) so the chart is stable.
function statusChart(grouped) {
  const counts = { Pending: 0, Approved: 0, Completed: 0, Cancelled: 0 };
  for (const row of grouped) counts[row._id] = row.count;
  return Object.entries(counts).map(([label, value]) => ({ label, value }));
}

module.exports = router;
