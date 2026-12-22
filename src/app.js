const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const turfRoutes = require("./routes/turfRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const adminRoutes = require("./routes/adminRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");

const app = express();

// CORS: only our own frontend origin(s) may call this API WITH cookies.
// credentials:true + an exact origin is required for the httpOnly cookie
// to travel between client and server. A wildcard "*" would not work here.
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser tools (Postman etc.) which send no Origin header.
      if (!origin || allowedOrigins.includes(origin))
        return callback(null, true);
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());

// Make sure MongoDB is connected before any route runs (important on Vercel,
// where each request may hit a fresh function instance).
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    return res
      .status(503)
      .json({ success: false, message: "Database connection failed" });
  }
});

app.get("/", (req, res) => {
  res.json({ success: true, message: "TurfBook BD API is running" });
});
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "OK",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/turfs", turfRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/dashboard", dashboardRoutes);

// Unknown route
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Central error handler (e.g. CORS rejection, invalid JSON body)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  res
    .status(500)
    .json({ success: false, message: err.message || "Server error" });
});

module.exports = app;
