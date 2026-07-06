// IMPORTANT: appInsights must be required FIRST, before express, so it can
// auto-instrument the HTTP server and dependencies.
require("./appInsights");

require("dotenv").config();

const express = require("express");
const morgan = require("morgan");

const healthRoutes = require("./routes/health");
const itemsRoutes = require("./routes/items");
const secretsRoutes = require("./routes/secrets");

const app = express();

// --- Logging ---
// Combined Apache-style logs to stdout. Azure App Service captures stdout/stderr
// automatically when "Application Logging (Filesystem)" or App Insights is enabled.
app.use(morgan("combined"));

app.use(express.json());

// --- Routes ---
app.get("/", (req, res) => {
  res.json({
    message: "Azure REST API sample is running",
    endpoints: ["/health", "/api/items", "/api/secrets", "/api/secrets/:name"],
  });
});

app.use("/health", healthRoutes);
app.use("/api/items", itemsRoutes);
app.use("/api/secrets", secretsRoutes);

// --- 404 handler ---
app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

// --- Central error handler ---
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

// Azure App Service injects PORT via environment variable — always bind to it.
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
