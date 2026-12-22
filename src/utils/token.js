const jwt = require("jsonwebtoken");

// ---------------------------------------------------------------------------
// Where the token lives, and why:
// The JWT is stored in an httpOnly cookie. JavaScript on the page cannot read
// an httpOnly cookie, so even if some script were injected into the page
// (XSS), it could not steal the token. That is safer than localStorage,
// which any script on the page can read.
//
// Cross-site note: in production the client and server are on different
// Vercel domains, so the cookie needs SameSite=None + Secure, otherwise the
// browser will not send it with fetch() calls. Locally (http://localhost)
// Secure cookies do not work, so we use SameSite=Lax there.
// ---------------------------------------------------------------------------

function signToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

function cookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days, matches JWT_EXPIRES_IN default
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
