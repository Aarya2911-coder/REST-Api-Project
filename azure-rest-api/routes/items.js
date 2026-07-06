const express = require("express");
const router = express.Router();

// In-memory sample data just to demonstrate a working REST API.
// Replace with a real database call in a production scenario.
let items = [
  { id: 1, name: "Sample Item 1" },
  { id: 2, name: "Sample Item 2" },
];

// GET /api/items - list all items
router.get("/", (req, res) => {
  res.json(items);
});

// GET /api/items/:id - get one item
router.get("/:id", (req, res) => {
  const item = items.find((i) => i.id === parseInt(req.params.id, 10));
  if (!item) return res.status(404).json({ error: "Item not found" });
  res.json(item);
});

// POST /api/items - create an item
router.post("/", (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: "name is required" });

  const newItem = { id: items.length + 1, name };
  items.push(newItem);
  res.status(201).json(newItem);
});

module.exports = router;
