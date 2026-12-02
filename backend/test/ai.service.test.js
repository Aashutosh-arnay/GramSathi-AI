const assert = require("node:assert/strict");
const http = require("node:http");
const { after, before, test } = require("node:test");

let server;
let service;
let responseStatus = 200;
let responseBody;
const receivedRequests = [];

const successfulResponse = (serviceName) => ({
  requestId: "req-ai-test",
  answer: "A grounded response.",
  language: "en",
  answerStatus: "supported",
  sources: [],
  followUpQuestions: [],
  disclaimer: serviceName === "nyayasathi" ? "Legal disclaimer." : null,
  metadata: { service: serviceName },
});

before(async () => {
  responseBody = successfulResponse("farmsathi");
  server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    receivedRequests.push({
      url: req.url,
      headers: req.headers,
      body: JSON.parse(Buffer.concat(chunks).toString("utf8")),
    });
    res.writeHead(responseStatus, { "Content-Type": "application/json" });
    res.end(JSON.stringify(responseBody));
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  process.env.AI_SERVICE_URL = `http://127.0.0.1:${server.address().port}`;
  process.env.AI_SERVICE_API_KEY = "test-internal-key";
  service = require("../src/services/ai.service");
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  delete process.env.AI_SERVICE_URL;
  delete process.env.AI_SERVICE_API_KEY;
});

test("FarmSathi uses the versioned endpoint and internal API key", async () => {
  const payload = {
    requestId: "req-ai-test",
    conversationId: "507f1f77bcf86cd799439011",
    message: "How do I care for wheat?",
    language: "en",
    context: { crop: "Wheat" },
  };

  const result = await service.askFarmSathi(payload);
  const received = receivedRequests.at(-1);

  assert.equal(received.url, "/api/v1/farmsathi/chat");
  assert.equal(received.headers["ai-service-api-key"], "test-internal-key");
  assert.deepEqual(received.body, payload);
  assert.equal(result.answer, "A grounded response.");
});

test("NyayaSathi uses its versioned endpoint", async () => {
  responseBody = successfulResponse("nyayasathi");
  const result = await service.askNyayaSathi({
    requestId: "req-nyaya-test",
    conversationId: "507f1f77bcf86cd799439011",
    message: "How do I file a consumer complaint?",
    language: "en",
    context: { country: "India" },
  });

  assert.equal(receivedRequests.at(-1).url, "/api/v1/nyayasathi/chat");
  assert.equal(result.metadata.service, "nyayasathi");
});

test("AI service rate limits are passed through as retryable 429 errors", async () => {
  responseStatus = 429;
  responseBody = {
    requestId: "req-limited",
    error: {
      code: "LLM_RATE_LIMITED",
      message: "Quota exceeded",
      retryable: true,
    },
  };

  await assert.rejects(
    service.askFarmSathi({ requestId: "req-limited" }),
    (error) =>
      error.statusCode === 429 &&
      error.code === "LLM_RATE_LIMITED" &&
      error.retryable === true
  );

  responseStatus = 200;
  responseBody = successfulResponse("farmsathi");
});

test("AI provider configuration errors remain non-retryable 500 errors", async () => {
  responseStatus = 500;
  responseBody = {
    requestId: "req-config-error",
    error: {
      code: "LLM_CONFIG_ERROR",
      message: "Invalid provider configuration",
      retryable: false,
    },
  };

  await assert.rejects(
    service.askFarmSathi({ requestId: "req-config-error" }),
    (error) =>
      error.statusCode === 500 &&
      error.code === "LLM_CONFIG_ERROR" &&
      error.retryable === false
  );

  responseStatus = 200;
  responseBody = successfulResponse("farmsathi");
});
