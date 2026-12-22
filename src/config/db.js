const mongoose = require("mongoose");

// On Vercel the same function instance can be reused for many requests,
// so we cache the connection promise instead of connecting on every request.
let cached = global.__turfbookMongoose;
if (!cached) cached = global.__turfbookMongoose = { conn: null, promise: null };

async function connectDB() {
  if (cached.conn) return cached.conn;
  if (!process.env.MONGODB_URI) {
    throw new Error(
      "MONGODB_URI is not set. Copy .env.example to .env and fill it in.",
    );
  }
  if (!cached.promise) {
    cached.promise = mongoose.connect(process.env.MONGODB_URI).then((m) => m);
  }
  cached.conn = await cached.promise;
  return cached.conn;
}

module.exports = connectDB;
