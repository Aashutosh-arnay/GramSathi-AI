
const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const {
    analyzeFarmSathiImageController,
} = require("../controllers/mediaAnalysis.controller");

const {
    askFarmSathiController
} = require("../controllers/farmsathi.controller");

router.post("/chat", protect, askFarmSathiController);
router.post("/ask", protect, askFarmSathiController);
router.post("/diagnose", protect, analyzeFarmSathiImageController);

module.exports = router;
