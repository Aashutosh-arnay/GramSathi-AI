
const mongoose = require("mongoose");
const Conversation = require("../models/conversation");
const Message = require("../models/Message");
const { parsePagination } = require("../utils/pagination");

// @desc    Add a user message to a conversation
// @route   POST /api/conversations/:id/messages
// @access  Private

const addMessage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { content } = req.body || {};

    // Validate conversation ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    // Validate message content
    if (
      typeof content !== "string" ||
      !content.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Message content is required",
      });
    }

    if (content.trim().length > 10000) {
      return res.status(400).json({
        success: false,
        message: "Message cannot exceed 10000 characters",
      });
    }

    // Verify conversation ownership
    const conversation = await Conversation.findOne({
      _id: id,
      user: req.userId,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // Create user message
    const message = await Message.create({
      conversation: conversation._id,
      role: "user",
      content: content.trim(),
    });

    // Update conversation activity timestamp
    conversation.updatedAt = new Date();
    await conversation.save();

    return res.status(201).json({
      success: true,
      message: "Message added successfully",
      data: message,
    });
  } catch (error) {
    return next(error);
  }
};

const getMessages = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Validate conversation ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    // Verify conversation ownership
    const conversation = await Conversation.findOne({
      _id: id,
      user: req.userId,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const pagination = parsePagination(req.query, 50);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = { conversation: conversation._id };
    const [messages, total] = await Promise.all([
      Message.find(filter)
        .sort({ createdAt: 1, _id: 1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      Message.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: messages.length,
      total,
      page: pagination.page,
      limit: pagination.limit,
      pages: Math.ceil(total / pagination.limit),
      messages,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = { addMessage, getMessages };
