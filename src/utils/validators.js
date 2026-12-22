// Manual validators, written in plain JavaScript so every rule is easy to
// explain. The client validates too (for fast feedback), but the server
// NEVER trusts the client — it validates again here.

const SPORT_TYPES = ["Football", "Cricket", "Badminton", "Multi-sport"];
const SURFACES = ["Artificial Grass", "Natural Grass", "Concrete", "Indoor Court"];

function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

// Returns an error message string, or null when the input is valid.
function validateRegister({ name, email, password, role }) {
  if (!name || name.trim().length < 2) return "Name must be at least 2 characters";
  if (!isValidEmail(email)) return "Please provide a valid email";
  if (!password || password.length < 6) return "Password must be at least 6 characters";
  // Users may register as player or owner. Nobody can self-register as admin.
  if (role && !["player", "owner"].includes(role)) return "Role must be player or owner";
  return null;
}

function validateTurf(body) {
  const { name, description, area, address, sportType, surface, capacity, pricePerHour, openingHour, closingHour } = body;
  if (!name || name.trim().length < 3) return "Turf name must be at least 3 characters";
  if (!description || description.trim().length < 10) return "Description must be at least 10 characters";
  if (!area || !area.trim()) return "Area is required (e.g. Mirpur)";
  if (!address || !address.trim()) return "Address is required";
  if (!SPORT_TYPES.includes(sportType)) return `Sport type must be one of: ${SPORT_TYPES.join(", ")}`;
  if (!SURFACES.includes(surface)) return `Surface must be one of: ${SURFACES.join(", ")}`;
  if (!Number.isFinite(Number(capacity)) || Number(capacity) < 2 || Number(capacity) > 100)
    return "Capacity must be between 2 and 100 players";
  if (!Number.isFinite(Number(pricePerHour)) || Number(pricePerHour) < 100)
    return "Price per hour must be at least 100 BDT";
  const open = openingHour === undefined ? 6 : Number(openingHour);
  const close = closingHour === undefined ? 23 : Number(closingHour);
  if (!(open >= 0 && open <= 23) || !(close >= 1 && close <= 24) || close <= open)
    return "Closing hour must be after opening hour";
  if (body.image && !/^https?:\/\/.+/.test(body.image)) return "Image must be a valid http(s) URL";
  return null;
}

function validateBooking({ date, startHour, endHour }) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Date must be in YYYY-MM-DD format";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const bookingDate = new Date(`${date}T00:00:00`);
  if (Number.isNaN(bookingDate.getTime())) return "Invalid date";
  if (bookingDate < today) return "You cannot book a date in the past";
  const start = Number(startHour);
  const end = Number(endHour);
  if (!Number.isInteger(start) || !Number.isInteger(end)) return "Start and end hour must be whole hours";
  if (start < 0 || end > 24 || end <= start) return "End hour must be after start hour";
  if (end - start > 6) return "You can book at most 6 hours at a time";
  return null;
}

module.exports = { isValidEmail, validateRegister, validateTurf, validateBooking, SPORT_TYPES, SURFACES };
