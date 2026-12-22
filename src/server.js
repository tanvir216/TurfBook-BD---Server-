require("dotenv").config();
const app = require("./app");
const connectDB = require("./config/db");

// Local development entry point. On Vercel, api/index.js is used instead
// and there is no long-running server to listen on a port.
const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`TurfBook BD server running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to connect to MongoDB:", error.message);
    process.exit(1);
  });
