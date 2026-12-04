const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const mongoose = require("mongoose");
const { test } = require("node:test");
const {
  createMediaAnalysisController,
} = require("../src/controllers/mediaAnalysis.controller");

const createResponse = () => ({
  statusCode: null,
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const createFixture = () => {
  const userId = new mongoose.Types.ObjectId();
  const conversationId = new mongoose.Types.ObjectId();
  const fileId = new mongoose.Types.ObjectId();
  const conversation = {
    _id: conversationId,
    updatedAt: null,
    async save() {},
  };
  const file = {
    _id: fileId,
    conversation: null,
    mimeType: "image/png",
    storageProvider: "local",
    storageName: "123e4567-e89b-12d3-a456-426614174000",
    size: 4,
    async save() {},
  };
  const messages = [];
  const controller = createMediaAnalysisController({
    module: "farmsathi",
    allowedMimeTypes: new Set(["image/png"]),
    maximumFileSize: 1024,
    defaultMessage: "Analyze this crop",
    contextFields: ["crop"],
    createRequestId: () => "req-media-test",
    ConversationModel: {
      async findOne(filter) {
        assert.equal(filter.user, userId);
        assert.equal(filter.module, "farmsathi");
        return conversation;
      },
    },
    FileAssetModel: {
      async findOne(filter) {
        assert.equal(filter.user, userId);
        assert.equal(filter._id, fileId.toString());
        return file;
      },
    },
    MessageModel: {
      async create(input) {
        messages.push(...input);
      },
    },
    openFileStream: async () => Readable.from([Buffer.from("image")]),
    analyze: async (input) => {
      assert.equal(input.requestId, "req-media-test");
      assert.equal(input.mimeType, "image/png");
      assert.equal(input.context.crop, "Wheat");
      return {
        requestId: input.requestId,
        answer: "Visible leaf damage detected.",
        language: "en",
        answerStatus: "supported",
        metadata: { service: "farmsathi" },
      };
    },
  });

  return { controller, userId, conversationId, fileId, file, messages };
};

test("media analysis verifies ownership and persists the answer with file metadata", async () => {
  const fixture = createFixture();
  const res = createResponse();

  await fixture.controller({
    userId: fixture.userId,
    requestId: "req-http",
    body: {
      conversationId: fixture.conversationId.toString(),
      fileId: fixture.fileId.toString(),
      message: "What is wrong with this wheat leaf?",
      language: "en",
      context: { crop: "Wheat" },
    },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.fileId, fixture.fileId.toString());
  assert.equal(fixture.file.conversation, fixture.conversationId);
  assert.equal(fixture.messages.length, 2);
  assert.equal(fixture.messages[0].metadata.fileId, fixture.fileId.toString());
  assert.equal(fixture.messages[1].content, "Visible leaf damage detected.");
});

test("media analysis does not call the AI service for a file the user does not own", async () => {
  const fixture = createFixture();
  fixture.controller = createMediaAnalysisController({
    module: "farmsathi",
    allowedMimeTypes: new Set(["image/png"]),
    maximumFileSize: 1024,
    defaultMessage: "Analyze this crop",
    contextFields: [],
    ConversationModel: { findOne: async () => ({ _id: fixture.conversationId }) },
    FileAssetModel: { findOne: async () => null },
    analyze: async () => {
      throw new Error("AI service must not be called");
    },
  });
  const res = createResponse();

  await fixture.controller({
    userId: fixture.userId,
    body: {
      conversationId: fixture.conversationId.toString(),
      fileId: fixture.fileId.toString(),
    },
  }, res);

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "File not found");
});
