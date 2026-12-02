const fs = require("node:fs");
const path = require("node:path");

const uploadDirectory = path.resolve(
  process.env.UPLOAD_DIR || path.join(__dirname, "../../uploads")
);
const storageNamePattern = /^[0-9a-f-]{36}$/i;

const getStoredFilePath = (storageName) => {
  if (typeof storageName !== "string" || !storageNamePattern.test(storageName)) {
    throw new Error("Invalid stored file identifier");
  }
  return path.join(uploadDirectory, storageName);
};

const removeStoredFile = async (storageName) => {
  try {
    await fs.promises.unlink(getStoredFilePath(storageName));
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
};

module.exports = { uploadDirectory, getStoredFilePath, removeStoredFile };
