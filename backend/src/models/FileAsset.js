const mongoose = require("mongoose");

const fileAssetSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    conversation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      default: null,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    storageName: {
      type: String,
      required: true,
      unique: true,
      match: /^[0-9a-f-]{36}$/i,
    },
    storageProvider: {
      type: String,
      enum: ["local", "s3"],
      default: "local",
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
      enum: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
    },
    size: {
      type: Number,
      required: true,
      min: 1,
      max: 50 * 1024 * 1024,
    },
  },
  { timestamps: true }
);

fileAssetSchema.index({ user: 1, createdAt: -1, _id: -1 });
fileAssetSchema.index({ conversation: 1, user: 1 });

module.exports = mongoose.model("FileAsset", fileAssetSchema);
