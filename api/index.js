// Vercel serverless entry point. vercel.json rewrites every request here,
// and Express handles the routing exactly like it does locally.
require("dotenv").config();
module.exports = require("../src/app");
