const mongoose = require("mongoose");
const Conversation = require("../models/conversation");
const Feedback = require("../models/Feedback");
const Message = require("../models/Message");

const createFeedback = async (req, res, next) => {
  const { messageId, rating, comment } = req.body || {};

  if (!mongoose.isValidObjectId(messageId)) {
    return res.status(400).json({ success: false, message: "Valid messageId is required" });
  }

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ success: false, message: "Rating must be an integer from 1 to 5" });
  }

  if (comment !== undefined && (typeof comment !== "string" || comment.trim().length > 1000)) {
    return res.status(400).json({ success: false, message: "Comment must be a string of at most 1000 characters" });
  }

  try {
    const message = await Message.findById(messageId);
    if (!message || message.role !== "assistant") {
      return res.status(404).json({ success: false, message: "Assistant message not found" });
    }

    const conversation = await Conversation.findOne({
      _id: message.conversation,
      user: req.userId,
    });
    if (!conversation) {
      return res.status(404).json({ success: false, message: "Assistant message not found" });
    }

    const feedback = await Feedback.create({
      user: req.userId,
      conversation: conversation._id,
      message: message._id,
      rating,
      ...(comment === undefined ? {} : { comment: comment.trim() }),
    });

    return res.status(201).json({
      success: true,
      message: "Feedback submitted successfully",
      feedback,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Feedback has already been submitted for this answer",
      });
    }

    return next(error);
  }
};

module.exports = { createFeedback };
