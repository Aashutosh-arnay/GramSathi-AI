
const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const {
    attachmentProcessingUnavailable,
} = require("../controllers/unsupportedMedia.controller");

const {
    askFarmSathiController
} = require("../controllers/farmsathi.controller");

router.post("/chat", protect, askFarmSathiController);
router.post("/ask", protect, askFarmSathiController);
router.post("/diagnose", protect, attachmentProcessingUnavailable);

module.exports = router;
