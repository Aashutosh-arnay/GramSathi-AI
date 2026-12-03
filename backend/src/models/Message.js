
const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },

    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },

    content: {
      type: String,
      required: true,
      trim: true,
    },

    requestId: {
      type: String,
    },

    language: {
      type: String,
      enum: ["en", "hi"],
    },

    answerStatus: {
      type: String,
      enum: ["supported", "needs_clarification", "insufficient_information"],
    },

    sources: {
      type: [mongoose.Schema.Types.Mixed],
      default: undefined,
    },

    followUpQuestions: {
      type: [String],
      default: undefined,
    },

    disclaimer: {
      type: String,
    },

    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Efficiently retrieve messages in conversation order
messageSchema.index({
  conversation: 1,
  createdAt: 1,
  _id: 1,
});

const Message = mongoose.model("Message", messageSchema);

module.exports = Message;
