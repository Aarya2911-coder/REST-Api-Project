const express = require("express");
const router = express.Router();
const { getSecret, listSecretNames } = require("../config/keyvault");

// GET /api/secrets - list secret NAMES only (never values) to verify
// connectivity to Key Vault via managed identity.
router.get("/", async (req, res) => {
  try {
    const names = await listSecretNames();
    res.json({ vault: process.env.KEY_VAULT_NAME, secretNames: names });
  } catch (err) {
    console.error("Error listing secrets:", err.message);
    res.status(500).json({ error: "Failed to list secrets", details: err.message });
  }
});

// GET /api/secrets/:name - retrieve a specific secret VALUE.
// In a real app you would never expose this over an unauthenticated
// endpoint — this route exists purely to prove end-to-end retrieval
// during testing/verification. Protect or remove it in production.
router.get("/:name", async (req, res) => {
  try {
    const value = await getSecret(req.params.name);
    res.json({ name: req.params.name, value });
  } catch (err) {
    console.error("Error retrieving secret:", err.message);
    res.status(500).json({ error: "Failed to retrieve secret", details: err.message });
  }
});

module.exports = router;
