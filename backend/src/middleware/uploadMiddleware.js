const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const multer = require("multer");
const { stagingDirectory } = require("../services/fileStorage.service");

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;
const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

fs.mkdirSync(stagingDirectory, { recursive: true, mode: 0o700 });

const storage = multer.diskStorage({
  destination: stagingDirectory,
  filename(req, file, callback) {
    callback(null, randomUUID());
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter(req, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      const error = new Error("Only JPEG, PNG, WebP images and PDF files are allowed");
      error.statusCode = 415;
      return callback(error);
    }
    return callback(null, true);
  },
});

const hasAllowedSignature = async (filePath, mimeType) => {
  const fileHandle = await fs.promises.open(filePath, "r");
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await fileHandle.read(header, 0, header.length, 0);

    if (mimeType === "image/jpeg") {
      return bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    }
    if (mimeType === "image/png") {
      return bytesRead >= 8 && header.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      );
    }
    if (mimeType === "image/webp") {
      return bytesRead >= 12 &&
        header.toString("ascii", 0, 4) === "RIFF" &&
        header.toString("ascii", 8, 12) === "WEBP";
    }
    if (mimeType === "application/pdf") {
      return bytesRead >= 5 && header.toString("ascii", 0, 5) === "%PDF-";
    }
    return false;
  } finally {
    await fileHandle.close();
  }
};

module.exports = { upload, MAX_FILE_SIZE_BYTES, hasAllowedSignature };
