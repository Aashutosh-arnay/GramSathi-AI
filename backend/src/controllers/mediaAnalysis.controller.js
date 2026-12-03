const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const Conversation = require("../models/conversation");
const FileAsset = require("../models/FileAsset");
const Message = require("../models/Message");
const {
  getStoredFileStream,
} = require("../services/fileStorage.service");
const {
  analyzeFarmSathiImage,
  explainNyayaSathiDocument,
} = require("../services/ai.service");

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_SIZE_BYTES = 25 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const requestError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createMediaAnalysisController = ({
  module,
  allowedMimeTypes,
  maximumFileSize,
  defaultMessage,
  contextFields,
  analyze,
  createRequestId = randomUUID,
  ConversationModel = Conversation,
  FileAssetModel = FileAsset,
  MessageModel = Message,
  openFileStream = getStoredFileStream,
}) => async (req, res) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const { conversationId, fileId } = body;
    if (!mongoose.isValidObjectId(conversationId)) {
      throw requestError(400, "A valid conversationId is required");
    }
    if (!mongoose.isValidObjectId(fileId)) {
      throw requestError(400, "A valid fileId is required");
    }

    const rawQuestion = body.message === undefined ? defaultMessage : body.message;
    if (typeof rawQuestion !== "string" || !rawQuestion.trim()) {
      throw requestError(400, "Question is required");
    }
    const message = rawQuestion.trim();
    if (message.length > 2000) {
      throw requestError(400, "Question cannot exceed 2000 characters");
    }

    const language = body.language === undefined ? "hi" : body.language;
    if (!["hi", "en"].includes(language)) {
      throw requestError(400, "Language must be either hi or en");
    }

    const rawContext = body.context === undefined ? {} : body.context;
    if (
      rawContext === null ||
      typeof rawContext !== "object" ||
      Array.isArray(rawContext)
    ) {
      throw requestError(400, "Context must be an object");
    }
    const context = {};
    for (const field of contextFields) {
      const value = rawContext[field];
      if (value !== undefined && value !== null && typeof value !== "string") {
        throw requestError(400, `Context field '${field}' must be a string`);
      }
      if (typeof value === "string" && value.length > 120) {
        throw requestError(400, `Context field '${field}' cannot exceed 120 characters`);
      }
      if (value !== undefined) context[field] = value;
    }
    if (module === "nyayasathi" && context.country === undefined) {
      context.country = "India";
    }

    const conversation = await ConversationModel.findOne({
      _id: conversationId,
      user: req.userId,
      module,
    });
    if (!conversation) {
      throw requestError(404, "Conversation not found");
    }

    const file = await FileAssetModel.findOne({ _id: fileId, user: req.userId });
    if (!file || (file.conversation && !file.conversation.equals(conversation._id))) {
      throw requestError(404, "File not found");
    }
    if (!allowedMimeTypes.has(file.mimeType)) {
      throw requestError(415, "This endpoint does not support this file type");
    }
    if (file.size > maximumFileSize) {
      throw requestError(413, "File exceeds the AI analysis size limit");
    }

    const stream = await openFileStream(file.storageProvider, file.storageName);
    const requestId = createRequestId();
    const result = await analyze({
      requestId,
      conversationId: conversation._id.toString(),
      message,
      language,
      context,
      stream,
      mimeType: file.mimeType,
      size: file.size,
    });

    if (
      !result ||
      typeof result.answer !== "string" ||
      typeof result.requestId !== "string" ||
      typeof result.answerStatus !== "string"
    ) {
      throw requestError(502, "AI service returned an invalid response");
    }

    await MessageModel.create([
      {
        conversation: conversation._id,
        role: "user",
        content: message,
        metadata: { fileId: file._id.toString(), mediaType: file.mimeType },
      },
      {
        conversation: conversation._id,
        role: "assistant",
        content: result.answer,
        requestId: result.requestId,
        language: result.language,
        answerStatus: result.answerStatus,
        sources: result.sources || [],
        followUpQuestions: result.followUpQuestions || [],
        disclaimer: result.disclaimer,
        metadata: result.metadata,
      },
    ]);

    if (!file.conversation) {
      file.conversation = conversation._id;
      await file.save();
    }
    conversation.updatedAt = new Date();
    await conversation.save();

    return res.status(200).json({
      ...result,
      conversationId: conversation._id.toString(),
      fileId: file._id.toString(),
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
        requestId: error.requestId || req.requestId,
        ...(error.code ? { code: error.code } : {}),
        ...(typeof error.retryable === "boolean"
          ? { retryable: error.retryable }
          : {}),
      });
    }

    console.error(`${module} media analysis failed:`, error.message);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      requestId: req.requestId,
    });
  }
};

const analyzeFarmSathiImageController = createMediaAnalysisController({
  module: "farmsathi",
  allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
  maximumFileSize: MAX_IMAGE_SIZE_BYTES,
  defaultMessage: "Please describe the visible crop issue and suggest safe next steps.",
  contextFields: ["state", "district", "crop", "cropStage"],
  analyze: analyzeFarmSathiImage,
});

const explainNyayaSathiDocumentController = createMediaAnalysisController({
  module: "nyayasathi",
  allowedMimeTypes: new Set(["application/pdf"]),
  maximumFileSize: MAX_PDF_SIZE_BYTES,
  defaultMessage: "Please explain this document in plain language and identify important dates, obligations, and actions.",
  contextFields: ["country", "state", "category"],
  analyze: explainNyayaSathiDocument,
});

module.exports = {
  createMediaAnalysisController,
  analyzeFarmSathiImageController,
  explainNyayaSathiDocumentController,
  MAX_IMAGE_SIZE_BYTES,
  MAX_PDF_SIZE_BYTES,
};
