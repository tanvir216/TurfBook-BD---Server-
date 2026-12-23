const jwt = require("jsonwebtoken");

function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" },
  );
}

function cookieOptions() {
  const isProduction =
    process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    partitioned: isProduction,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  };
}

function sendTokenCookie(res, user) {
  const token = signToken(user);
  res.cookie("token", token, cookieOptions());
  return token;
}

function clearTokenCookie(res) {
  res.clearCookie("token", { ...cookieOptions(), maxAge: undefined });
}

module.exports = { signToken, sendTokenCookie, clearTokenCookie };
