
const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const {
    explainNyayaSathiDocumentController,
} = require("../controllers/mediaAnalysis.controller");

const {
    askNyayaSathiController
} = require("../controllers/nyayasathi.controller");

router.post("/chat", protect, askNyayaSathiController);
router.post("/ask", protect, askNyayaSathiController);
router.post("/explain-document", protect, explainNyayaSathiDocumentController);

module.exports = router;
