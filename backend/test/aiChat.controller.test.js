const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { test } = require("node:test");
const { createAIChatController } = require("../src/controllers/aiChat.controller");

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

test("chat controller verifies ownership, forwards history, and stores both messages", async () => {
  const conversationId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  let conversationFilter;
  let savedMessages;
  let savedConversation = false;
  let aiRequest;
  const conversation = {
    _id: conversationId,
    async save() {
      savedConversation = true;
    },
  };
  const ConversationModel = {
    async findOne(filter) {
      conversationFilter = filter;
      return conversation;
    },
  };
  const MessageModel = {
    find() {
      return {
        sort() {
          return this;
        },
        limit() {
          return this;
        },
        async lean() {
          return [
            { role: "assistant", content: "Previous answer" },
            { role: "user", content: "Previous question" },
          ];
        },
      };
    },
    async create(messages) {
      savedMessages = messages;
      return messages;
    },
  };
  const handler = createAIChatController({
    module: "farmsathi",
    contextFields: ["state", "district", "crop", "cropStage"],
    ConversationModel,
    MessageModel,
    createRequestId: () => "req-controller-test",
    async ask(request) {
      aiRequest = request;
      return {
        requestId: request.requestId,
        answer: "Use the official crop guide.",
        language: request.language,
        answerStatus: "supported",
        sources: [{ title: "Crop guide", url: "https://example.org/guide" }],
        followUpQuestions: [],
        disclaimer: null,
        metadata: { service: "farmsathi" },
      };
    },
  });
  const req = {
    userId,
    body: {
      conversationId: conversationId.toString(),
      question: "  How do I care for wheat?  ",
      language: "en",
      context: { crop: "Wheat", ignoredField: "ignored" },
    },
  };
  const res = createResponse();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.conversationId, conversationId.toString());
  assert.equal(conversationFilter.user, userId);
  assert.equal(conversationFilter.module, "farmsathi");
  assert.deepEqual(aiRequest.history, [
    { role: "user", content: "Previous question" },
    { role: "assistant", content: "Previous answer" },
  ]);
  assert.equal(aiRequest.message, "How do I care for wheat?");
  assert.deepEqual(aiRequest.context, { crop: "Wheat" });
  assert.deepEqual(
    savedMessages.map(({ role, content }) => ({ role, content })),
    [
      { role: "user", content: "How do I care for wheat?" },
      { role: "assistant", content: "Use the official crop guide." },
    ]
  );
  assert.equal(
    savedMessages[1].sources[0].url,
    "https://example.org/guide"
  );
  assert.equal(savedConversation, true);
});

test("chat controller rejects conversations owned by another user", async () => {
  let aiCalled = false;
  const handler = createAIChatController({
    module: "nyayasathi",
    contextFields: ["country", "state", "category"],
    ConversationModel: { findOne: async () => null },
    MessageModel: {
      find() {
        throw new Error("Messages must not be loaded for an unowned conversation");
      },
    },
    async ask() {
      aiCalled = true;
    },
  });
  const res = createResponse();

  await handler(
    {
      userId: new mongoose.Types.ObjectId(),
      body: {
        conversationId: new mongoose.Types.ObjectId().toString(),
        question: "How can I get legal aid?",
      },
    },
    res
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Conversation not found");
  assert.equal(aiCalled, false);
});
