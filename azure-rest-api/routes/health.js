const express = require("express");
const router = express.Router();

// GET /health
// Simple liveness/readiness probe. Also useful for App Service's
// health check feature and for autoscale/monitoring sanity checks.
router.get("/", (req, res) => {
  res.status(200).json({
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptimeSeconds: process.uptime(),
    nodeEnv: process.env.NODE_ENV || "development",
  });
});

module.exports = router;
