const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { upload } = require("../middleware/uploadMiddleware");
const { protect } = require("../middleware/authMiddleware");
const {
  createFile,
  getFiles,
  downloadFile,
  deleteFile,
} = require("../controllers/fileController");

const router = express.Router();
const uploadRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler(req, res) {
    return res.status(429).json({
      success: false,
      message: "Too many uploads. Try again later.",
      requestId: req.requestId,
    });
  },
});

router.get("/", protect, getFiles);
router.post("/", protect, uploadRateLimit, upload.single("file"), createFile);
router.get("/:id/download", protect, downloadFile);
router.delete("/:id", protect, deleteFile);

module.exports = router;
