const express = require("express");
const Turf = require("../models/Turf");
const Booking = require("../models/Booking");
const User = require("../models/User");
const { verifyToken, verifyRole } = require("../middleware/auth");
const { validateTurf } = require("../utils/validators");

const router = express.Router();

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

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

router.get("/saved", verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate("savedTurfs");
    const turfs = (user.savedTurfs || []).filter(
      (turf) => turf && turf.isActive,
    );
    return res.json({ success: true, turfs });
  } catch {
    return res
      .status(500)
      .json({ success: false, message: "Could not load saved turfs" });
  }
});

router.post("/:id/save", verifyToken, async (req, res) => {
  try {
    const turf = await Turf.findById(req.params.id);
    if (!turf)
      return res
        .status(404)
        .json({ success: false, message: "Turf not found" });
    const user = await User.findById(req.user._id);
    const alreadySaved = user.savedTurfs.some(
      (id) => id.toString() === turf._id.toString(),
    );
    if (alreadySaved) {
      user.savedTurfs = user.savedTurfs.filter(
        (id) => id.toString() !== turf._id.toString(),
      );
    } else {
      user.savedTurfs.push(turf._id);
    }
    await user.save();
    return res.json({
      success: true,
      saved: !alreadySaved,
      savedTurfs: user.savedTurfs.map((id) => id.toString()),
      message: alreadySaved ? "Removed from saved turfs" : "Saved to your list",
    });
  } catch {
    return res
      .status(500)
      .json({ success: false, message: "Could not update saved turfs" });
  }
});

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
        owner: req.user._id,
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
