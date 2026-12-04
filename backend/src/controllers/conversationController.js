const mongoose = require("mongoose");
const Conversation = require("../models/conversation");
const Message = require("../models/Message");
const Feedback = require("../models/Feedback");
const FileAsset = require("../models/FileAsset");
const { parsePagination } = require("../utils/pagination");

// @desc    Create a new conversation
// @route   POST /api/conversations
// @access  Private

const createConversation = async (req, res, next) => {
  try {
    const { module, title } = req.body || {};

    // Validate module
    if (!["farmsathi", "nyayasathi"].includes(module)) {
      return res.status(400).json({
        success: false,
        message: "Module must be farmsathi or nyayasathi",
      });
    }

    // Validate optional title
    if (title !== undefined && (typeof title !== "string" || !title.trim())) {
      return res.status(400).json({
        success: false,
        message: "Title must be a non-empty string",
      });
    }

    if (typeof title === "string" && title.trim().length > 120) {
      return res.status(400).json({
        success: false,
        message: "Title cannot exceed 120 characters",
      });
    }

    // Create conversation
    const conversation = await Conversation.create({
      user: req.userId,
      module,
      title: title ? title.trim() : "New conversation",
    });

    return res.status(201).json({
      success: true,
      message: "Conversation created successfully",
      conversation,
    });
  } catch (error) {
    return next(error);
  }
};

const getConversations = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query);
    if (pagination.error) {
      return res.status(400).json({ success: false, message: pagination.error });
    }

    const filter = { user: req.userId };
    if (req.query.module !== undefined) {
      if (!["farmsathi", "nyayasathi"].includes(req.query.module)) {
        return res.status(400).json({
          success: false,
          message: "Module must be farmsathi or nyayasathi",
        });
      }
      filter.module = req.query.module;
    }

    const [conversations, total] = await Promise.all([
      Conversation.find(filter)
        .sort({ updatedAt: -1, _id: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit),
      Conversation.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      count: conversations.length,
      total,
      page: pagination.page,
      limit: pagination.limit,
      pages: Math.ceil(total / pagination.limit),
      conversations,
    });
  } catch (error) {
    return next(error);
  }
};

const getConversationById = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Validate conversation ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    // Find conversation belonging to logged-in user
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

    return res.status(200).json({
      success: true,
      message: "Conversation fetched successfully",
      conversation,
    });
  } catch (error) {
    return next(error);
  }
};


const deleteConversation = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Validate conversation ID
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    // Check conversation ownership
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

    // Delete associated feedback
    await Feedback.deleteMany({
      conversation: conversation._id,
    });

    // Delete associated messages
    await Message.deleteMany({
      conversation: conversation._id,
    });

    await FileAsset.updateMany(
      { conversation: conversation._id, user: req.userId },
      { $set: { conversation: null } }
    );

    // Delete conversation
    await Conversation.deleteOne({
      _id: conversation._id,
      user: req.userId,
    });

    return res.status(200).json({
      success: true,
      message: "Conversation deleted successfully",
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createConversation,
  getConversations,
  getConversationById,
  deleteConversation
};
