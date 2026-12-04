const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { randomUUID } = require("node:crypto");
const { after, before, test } = require("node:test");
const authController = require("../src/controllers/authController");
const { createConversation } = require("../src/controllers/conversationController");
const { createFeedback } = require("../src/controllers/feedbackController");
const { protect } = require("../src/middleware/authMiddleware");
const { parsePagination } = require("../src/utils/pagination");
const Conversation = require("../src/models/conversation");
const Feedback = require("../src/models/Feedback");
const Message = require("../src/models/Message");
const User = require("../src/models/User");

const createResponse = () => ({
  statusCode: null,
  headers: {},
  body: null,
  status(statusCode) {
    this.statusCode = statusCode;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
  setHeader(name, value) {
    this.headers[name] = value;
  },
});

test("registration rejects invalid fields before database access", async () => {
  const res = createResponse();

  await authController.registerUser({
    body: { name: " ", email: "not-an-email", password: "short" },
  }, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
});

test("registration rejects passwords longer than bcrypt's safe byte limit", async () => {
  const res = createResponse();

  await authController.registerUser({
    body: {
      name: "Test User",
      email: "test@example.com",
      password: "a".repeat(73),
    },
  }, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, "Password must be no more than 72 bytes");
});

test("registration returns the documented messages for missing names and short passwords", async () => {
  const missingName = createResponse();
  await authController.registerUser({
    body: { email: "test@example.com", password: "a-secure-password" },
  }, missingName);
  assert.equal(missingName.statusCode, 400);
  assert.equal(missingName.body.message, "Name, email and password are required");

  const shortPassword = createResponse();
  await authController.registerUser({
    body: { name: "Test User", email: "test@example.com", password: "short7!" },
  }, shortPassword);
  assert.equal(shortPassword.statusCode, 400);
  assert.equal(shortPassword.body.message, "Password must be at least 8 characters long");
});

test("conversation title validation distinguishes blank titles from overlong titles", async () => {
  const blank = createResponse();
  await createConversation({ body: { module: "farmsathi", title: " " } }, blank);
  assert.equal(blank.statusCode, 400);
  assert.equal(blank.body.message, "Title must be a non-empty string");

  const overlong = createResponse();
  await createConversation({ body: { module: "farmsathi", title: "x".repeat(121) } }, overlong);
  assert.equal(overlong.statusCode, 400);
  assert.equal(overlong.body.message, "Title cannot exceed 120 characters");
});

test("registration normalizes account fields and returns only safe profile data", async () => {
  const originalFindOne = User.findOne;
  const originalCreate = User.create;
  const res = createResponse();
  let createdUser;

  User.findOne = async () => null;
  User.create = async (data) => {
    createdUser = data;
    return { _id: "user-id", ...data };
  };

  try {
    await authController.registerUser({
      body: {
        name: "  Test User ",
        email: " TEST@example.com ",
        password: "a-secure-password",
        preferredLanguage: "en",
      },
    }, res);
  } finally {
    User.findOne = originalFindOne;
    User.create = originalCreate;
  }

  assert.equal(res.statusCode, 201);
  assert.equal(createdUser.name, "Test User");
  assert.equal(createdUser.email, "test@example.com");
  assert.equal(res.body.user.email, "test@example.com");
  assert.equal(Object.hasOwn(res.body.user, "password"), false);
});

test("login returns a JWT and never includes the stored password", async () => {
  const originalFindOne = User.findOne;
  const user = {
    _id: new mongoose.Types.ObjectId(),
    name: "Test User",
    email: "test@example.com",
    preferredLanguage: "hi",
    async comparePassword(password) {
      return password === "a-secure-password";
    },
  };
  const res = createResponse();

  User.findOne = () => ({ select: async () => user });
  try {
    await authController.loginUser({
      body: { email: " TEST@example.com ", password: "a-secure-password" },
    }, res);
  } finally {
    User.findOne = originalFindOne;
  }

  assert.equal(res.statusCode, 200);
  assert.equal(typeof res.body.token, "string");
  assert.equal(Object.hasOwn(res.body.user, "password"), false);
  assert.equal(jwt.verify(res.body.token, process.env.JWT_SECRET).userId, user._id.toString());
});

test("authentication middleware distinguishes missing configuration and invalid tokens", () => {
  const originalSecret = process.env.JWT_SECRET;
  const req = { headers: {} };
  const res = createResponse();
  let nextCalled = false;

  delete process.env.JWT_SECRET;
  protect(req, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 500);
  assert.equal(nextCalled, false);

  process.env.JWT_SECRET = "unit-test-secret-that-is-long-enough";
  const unauthorizedResponse = createResponse();
  protect(req, unauthorizedResponse, () => { nextCalled = true; });
  assert.equal(unauthorizedResponse.statusCode, 401);

  const userId = new mongoose.Types.ObjectId().toString();
  const authorizedResponse = createResponse();
  protect({
    headers: {
      authorization: `Bearer ${jwt.sign({ userId }, process.env.JWT_SECRET)}`,
    },
  }, authorizedResponse, () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

test("feedback rejects invalid ratings before database access", async () => {
  const res = createResponse();
  await createFeedback({
    userId: new mongoose.Types.ObjectId(),
    body: { messageId: new mongoose.Types.ObjectId().toString(), rating: 6 },
  }, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /rating/i);
});

test("feedback requires an assistant message from the caller's conversation", async () => {
  const originalFindById = Message.findById;
  const originalFindOne = Conversation.findOne;
  const originalCreate = Feedback.create;
  const messageId = new mongoose.Types.ObjectId();
  const conversationId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const res = createResponse();

  Message.findById = async () => ({
    _id: messageId,
    conversation: conversationId,
    role: "assistant",
  });
  Conversation.findOne = async (filter) => {
    assert.equal(filter.user, userId);
    return null;
  };
  Feedback.create = async () => {
    throw new Error("Feedback must not be stored for another user's message");
  };

  try {
    await createFeedback({
      userId,
      body: { messageId: messageId.toString(), rating: 5 },
    }, res);
  } finally {
    Message.findById = originalFindById;
    Conversation.findOne = originalFindOne;
    Feedback.create = originalCreate;
  }

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.message, "Assistant message not found");
});

test("feedback stores a rating only after ownership is verified", async () => {
  const originalFindById = Message.findById;
  const originalFindOne = Conversation.findOne;
  const originalCreate = Feedback.create;
  const messageId = new mongoose.Types.ObjectId();
  const conversationId = new mongoose.Types.ObjectId();
  const userId = new mongoose.Types.ObjectId();
  const savedFeedback = { _id: new mongoose.Types.ObjectId(), rating: 4 };
  const res = createResponse();
  let feedbackInput;

  Message.findById = async () => ({
    _id: messageId,
    conversation: conversationId,
    role: "assistant",
  });
  Conversation.findOne = async () => ({ _id: conversationId });
  Feedback.create = async (input) => {
    feedbackInput = input;
    return savedFeedback;
  };

  try {
    await createFeedback({
      userId,
      body: {
        messageId: messageId.toString(),
        rating: 4,
        comment: "Helpful",
      },
    }, res);
  } finally {
    Message.findById = originalFindById;
    Conversation.findOne = originalFindOne;
    Feedback.create = originalCreate;
  }

  assert.equal(res.statusCode, 201);
  assert.equal(feedbackInput.user, userId);
  assert.equal(feedbackInput.conversation, conversationId);
  assert.equal(feedbackInput.comment, "Helpful");
});

test("pagination validates bounds and returns stable offsets", () => {
  assert.deepEqual(parsePagination({ page: "3", limit: "25" }), {
    page: 3,
    limit: 25,
    skip: 50,
  });
  assert.equal(parsePagination({ page: "0" }).error, "page must be a positive integer");
  assert.equal(parsePagination({ limit: "101" }).error, "limit must be an integer between 1 and 100");
});

let server;
let baseUrl;

before(async () => {
  process.env.JWT_SECRET ||= "unit-test-secret-that-is-long-enough";
  const app = require("../src/app");
  server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

const get = (path) => new Promise((resolve, reject) => {
  http.get(`${baseUrl}${path}`, (res) => {
    const chunks = [];
    res.on("data", (chunk) => chunks.push(chunk));
    res.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      let body = text;
      try {
        body = JSON.parse(text);
      } catch (error) {
        if (!(error instanceof SyntaxError)) return reject(error);
      }
      resolve({ statusCode: res.statusCode, headers: res.headers, body });
    });
  }).on("error", reject);
});

const post = (path, body, headers = {}) => new Promise((resolve, reject) => {
  const request = http.request(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
  }, (res) => {
    const chunks = [];
    res.on("data", (chunk) => chunks.push(chunk));
    res.on("end", () => resolve({
      statusCode: res.statusCode,
      headers: res.headers,
      body: JSON.parse(Buffer.concat(chunks).toString("utf8")),
    }));
  });
  request.on("error", reject);
  request.end(JSON.stringify(body));
});

const postMultipart = (path, fileName, mimeType, content, token) => new Promise((resolve, reject) => {
  const boundary = `----GramSathi-${randomUUID()}`;
  const body = Buffer.from(
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="file"; filename="${fileName}"\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n` +
    `${content}\r\n--${boundary}--\r\n`
  );
  const request = http.request(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": `multipart/form-data; boundary=${boundary}`,
      "Content-Length": body.length,
      Authorization: `Bearer ${token}`,
    },
  }, (res) => {
    const chunks = [];
    res.on("data", (chunk) => chunks.push(chunk));
    res.on("end", () => resolve({
      statusCode: res.statusCode,
      body: JSON.parse(Buffer.concat(chunks).toString("utf8")),
    }));
  });
  request.on("error", reject);
  request.end(body);
});

test("health and readiness endpoints report process and database state", async () => {
  const health = await get("/health");
  const ready = await get("/ready");

  assert.equal(health.statusCode, 200);
  assert.equal(health.body.status, "ok");
  assert.equal(ready.statusCode, 503);
  assert.equal(ready.body.checks.database, "disconnected");
  assert.ok(health.headers["x-request-id"]);
  assert.equal(health.headers["x-content-type-options"], "nosniff");
});

test("roadmap AI chat endpoints require authentication", async () => {
  const farm = await post("/api/farmsathi/chat", {
    conversationId: new mongoose.Types.ObjectId().toString(),
    question: "Test question",
  });
  const nyaya = await post("/api/nyayasathi/chat", {
    conversationId: new mongoose.Types.ObjectId().toString(),
    question: "Test question",
  });

  assert.equal(farm.statusCode, 401);
  assert.equal(nyaya.statusCode, 401);
});

test("file management endpoints require authentication", async () => {
  const uploadResponse = await post("/api/files", {});
  const listResponse = await get("/api/files");

  assert.equal(uploadResponse.statusCode, 401);
  assert.equal(listResponse.statusCode, 401);
});

test("file uploads reject content with a forged image MIME type", async () => {
  const token = jwt.sign(
    { userId: new mongoose.Types.ObjectId().toString() },
    process.env.JWT_SECRET
  );
  const response = await postMultipart(
    "/api/files",
    "spoofed.jpg",
    "image/jpeg",
    "%PDF-1.7",
    token
  );

  assert.equal(response.statusCode, 415);
  assert.match(response.body.message, /content does not match/i);
});

test("media analysis endpoints validate identifiers before upstream processing", async () => {
  const token = jwt.sign(
    { userId: new mongoose.Types.ObjectId().toString() },
    process.env.JWT_SECRET
  );
  const headers = { Authorization: `Bearer ${token}` };
  const diagnose = await post("/api/farmsathi/diagnose", {}, headers);
  const explain = await post("/api/nyayasathi/explain-document", {}, headers);

  assert.equal(diagnose.statusCode, 400);
  assert.equal(explain.statusCode, 400);
  assert.match(diagnose.body.message, /conversationId/i);
});

test("unmatched routes return a request-correlated 404", async () => {
  const response = await get("/api/unknown");

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.requestId, response.headers["x-request-id"]);
});

test("OpenAPI spec is served from the API", async () => {
  const response = await get("/api/openapi.json");

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.openapi, "3.0.3");
  assert.ok(response.body.paths["/api/feedback"]);
  assert.ok(response.body.paths["/api/files"]);
});

test("interactive Swagger UI is served with the OpenAPI definition", async () => {
  const response = await get("/api/docs/");

  assert.equal(response.statusCode, 200);
  assert.match(response.body, /swagger-ui/);
});
