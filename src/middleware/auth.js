const jwt = require("jsonwebtoken");
const User = require("../models/User");

// ---------------------------------------------------------------------------
// verifyToken = AUTHENTICATION ("who are you?")
// It reads the JWT from the httpOnly cookie (normal browser use) or from an
// "Authorization: Bearer <token>" header (handy for testing the API with
// Postman/Thunder Client). If the token is missing or invalid, the request
// stops here with 401 and never reaches the route handler.
// ---------------------------------------------------------------------------
async function verifyToken(req, res, next) {
  try {
    let token = req.cookies?.token;
    if (!token && req.headers.authorization?.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }
    if (!token) {
      return res
        .status(401)
        .json({ success: false, message: "Please log in first" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Load the fresh user from DB so role changes / blocks apply immediately,
    // instead of trusting the role that was inside the old token.
    const user = await User.findById(decoded.id);
    if (!user) {
      return res
        .status(401)
        .json({ success: false, message: "User no longer exists" });
    }
    if (user.isBlocked) {
      return res
        .status(403)
        .json({
          success: false,
          message: "Your account has been blocked by admin",
        });
    }

    req.user = user; // route handlers can now use req.user
    next();
  } catch (error) {
    return res
      .status(401)
      .json({
        success: false,
        message: "Invalid or expired token, please log in again",
      });
  }
}

// ---------------------------------------------------------------------------
// verifyRole = AUTHORIZATION ("are you allowed to do this?")
// Usage: router.post("/turfs", verifyToken, verifyRole("owner", "admin"), handler)
// A player with a perfectly valid token still gets 403 here. Hiding a button
// on the frontend is NOT security — this server check is the real protection.
// ---------------------------------------------------------------------------
function verifyRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. This action is only for: ${allowedRoles.join(", ")}`,
      });
    }
    next();
  };
}

module.exports = { verifyToken, verifyRole };
