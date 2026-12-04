const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const Conversation = require("../models/conversation");
const Message = require("../models/Message");

const createRequestError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const createAIChatController = ({
  module,
  contextFields,
  ask,
  ConversationModel = Conversation,
  MessageModel = Message,
  createRequestId = randomUUID,
}) => {
  return async (req, res) => {
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const rawQuestion =
        body.message === undefined ? body.question : body.message;

      if (typeof rawQuestion !== "string" || !rawQuestion.trim()) {
        throw createRequestError(400, "Question is required");
      }

      const question = rawQuestion.trim();
      if (question.length > 2000) {
        throw createRequestError(
          400,
          "Question cannot exceed 2000 characters"
        );
      }

      const language = body.language === undefined ? "hi" : body.language;
      if (!["hi", "en"].includes(language)) {
        throw createRequestError(400, "Language must be either hi or en");
      }

      if (
        body.attachments !== undefined &&
        (!Array.isArray(body.attachments) || body.attachments.length > 0)
      ) {
        throw createRequestError(
          400,
          "Attachments are not supported yet"
        );
      }

      const rawContext = body.context === undefined ? {} : body.context;
      if (
        rawContext === null ||
        typeof rawContext !== "object" ||
        Array.isArray(rawContext)
      ) {
        throw createRequestError(400, "Context must be an object");
      }

      const context = {};
      for (const field of contextFields) {
        const value = rawContext[field];
        if (value !== undefined && value !== null && typeof value !== "string") {
          throw createRequestError(400, `Context field '${field}' must be a string`);
        }
        if (value !== undefined) context[field] = value;
      }
      if (module === "nyayasathi" && context.country === undefined) {
        context.country = "India";
      }

      const { conversationId } = body;
      if (
        typeof conversationId !== "string" ||
        !mongoose.isValidObjectId(conversationId)
      ) {
        throw createRequestError(400, "A valid conversationId is required");
      }

      const conversation = await ConversationModel.findOne({
        _id: conversationId,
        user: req.userId,
        module,
      });
      if (!conversation) {
        throw createRequestError(404, "Conversation not found");
      }

      const previousMessages = await MessageModel.find({
        conversation: conversation._id,
      })
        .sort({ createdAt: -1, _id: -1 })
        .limit(6)
        .lean();
      const history = previousMessages
        .reverse()
        .map(({ role, content }) => ({ role, content }));

      const request = {
        requestId: createRequestId(),
        conversationId: conversation._id.toString(),
        message: question,
        language,
        history,
        attachments: [],
        context,
      };
      const result = await ask(request);

      if (
        !result ||
        typeof result.answer !== "string" ||
        typeof result.requestId !== "string" ||
        typeof result.answerStatus !== "string"
      ) {
        throw createRequestError(502, "AI service returned an invalid response");
      }

      await MessageModel.create([
        {
          conversation: conversation._id,
          role: "user",
          content: question,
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

      conversation.updatedAt = new Date();
      await conversation.save();

      return res.status(200).json({
        ...result,
        conversationId: conversation._id.toString(),
      });
    } catch (error) {
      if (error.statusCode) {
        const response = {
          success: false,
          message: error.message,
          requestId: error.requestId || req.requestId,
        };
        if (error.code) response.code = error.code;
        if (typeof error.retryable === "boolean") {
          response.retryable = error.retryable;
        }
        return res.status(error.statusCode).json(response);
      }

      console.error(`${module} chat request failed:`, error.message);
      return res.status(500).json({
        success: false,
        message: "Internal server error",
        requestId: req.requestId,
      });
    }
  };
};

module.exports = { createAIChatController };
