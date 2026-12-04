const fs = require("node:fs");
const path = require("node:path");
const mongoose = require("mongoose");
const Conversation = require("../models/conversation");
const FileAsset = require("../models/FileAsset");
const { parsePagination } = require("../utils/pagination");
const {
  storageProvider,
  cleanupTemporaryFile,
  persistUploadedFile,
  getStoredFileStream,
  removeStoredFile,
} = require("../services/fileStorage.service");
const { hasAllowedSignature } = require("../middleware/uploadMiddleware");

const serializeFile = (file) => ({
  id: file._id,
  originalName: file.originalName,
  conversationId: file.conversation || null,
  mimeType: file.mimeType,
  size: file.size,
  createdAt: file.createdAt,
});

const sanitizeOriginalName = (originalName) => {
  const normalized = path.basename(originalName.replace(/[\\/]/g, "_"))
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 255);
  return normalized || "upload";
};

const cleanupUpload = async (file) => {
  if (!file) return;
  await cleanupTemporaryFile(file.path);
};

const createFile = async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: "A file is required" });
  }

  let persistedProvider;
  try {
    await fs.promises.chmod(req.file.path, 0o600);
    if (!(await hasAllowedSignature(req.file.path, req.file.mimetype))) {
      await cleanupUpload(req.file);
      return res.status(415).json({
        success: false,
        message: "File content does not match an allowed image or PDF type",
      });
    }

    let conversationId = null;
    const body = req.body || {};
    if (body.conversationId !== undefined) {
      if (!mongoose.isValidObjectId(body.conversationId)) {
        await cleanupUpload(req.file);
        return res.status(400).json({
          success: false,
          message: "conversationId must be a valid conversation ID",
        });
      }

      const conversation = await Conversation.findOne({
        _id: body.conversationId,
        user: req.userId,
      });
      if (!conversation) {
        await cleanupUpload(req.file);
        return res.status(404).json({ success: false, message: "Conversation not found" });
      }
      conversationId = conversation._id;
    }

    persistedProvider = await persistUploadedFile({
      storageName: req.file.filename,
      sourcePath: req.file.path,
      mimeType: req.file.mimetype,
    });

    const file = await FileAsset.create({
      user: req.userId,
      conversation: conversationId,
      originalName: sanitizeOriginalName(req.file.originalname),
      storageName: req.file.filename,
      storageProvider: persistedProvider,
      mimeType: req.file.mimetype,
      size: req.file.size,
    });

    return res.status(201).json({
      success: true,
      message: "File uploaded successfully",
      file: serializeFile(file),
    });
  } catch (error) {
    if (persistedProvider) {
      try {
        await removeStoredFile(persistedProvider, req.file.filename);
      } catch (storageCleanupError) {
        console.error("Persisted upload cleanup failed:", storageCleanupError.message);
      }
    }
    try {
      await cleanupUpload(req.file);
    } catch (cleanupError) {
      console.error("Uploaded file cleanup failed:", cleanupError.message);
    }
    return next(error);
  }
};

const getFiles = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = { user: req.userId };
    if (req.query.conversationId !== undefined) {
      if (!mongoose.isValidObjectId(req.query.conversationId)) {
        return res.status(400).json({
          success: false,
          message: "conversationId must be a valid conversation ID",
        });
      }
      const conversation = await Conversation.findOne({
        _id: req.query.conversationId,
        user: req.userId,
      });
      if (!conversation) {
        return res.status(404).json({ success: false, message: "Conversation not found" });
      }
      filter.conversation = conversation._id;
    }

    const [files, total] = await Promise.all([
      FileAsset.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      FileAsset.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: files.length,
      total,
      page: pagination.page,
      limit: pagination.limit,
      pages: Math.ceil(total / pagination.limit),
      files: files.map(serializeFile),
    });
  } catch (error) {
    return next(error);
  }
};

const downloadFile = async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid file ID" });
  }

  try {
    const file = await FileAsset.findOne({
      _id: req.params.id,
      user: req.userId,
    });
    if (!file) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const fileStream = await getStoredFileStream(file.storageProvider, file.storageName);
    res.type(file.mimeType);
    res.attachment(file.originalName);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Length", file.size);
    fileStream.on("error", next);
    return fileStream.pipe(res);
  } catch (error) {
    return next(error);
  }
};

const deleteFile = async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid file ID" });
  }

  try {
    const file = await FileAsset.findOne({
      _id: req.params.id,
      user: req.userId,
    });
    if (!file) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    const removed = await removeStoredFile(file.storageProvider, file.storageName);
    if (!removed) {
      console.warn(`Stored file content missing for asset ${file._id}`);
    }
    await FileAsset.deleteOne({ _id: file._id, user: req.userId });

    return res.status(200).json({ success: true, message: "File deleted successfully" });
  } catch (error) {
    return next(error);
  }
};

module.exports = { createFile, getFiles, downloadFile, deleteFile };
