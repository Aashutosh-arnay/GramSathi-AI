const express = require("express");
const { createFeedback } = require("../controllers/feedbackController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", protect, createFeedback);

module.exports = router;
