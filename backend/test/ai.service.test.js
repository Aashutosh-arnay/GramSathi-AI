const assert = require("node:assert/strict");
const http = require("node:http");
const { Readable } = require("node:stream");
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
    const rawBody = Buffer.concat(chunks);
    const isJson = req.headers["content-type"]?.startsWith("application/json");
    receivedRequests.push({
      url: req.url,
      headers: req.headers,
      body: isJson ? JSON.parse(rawBody.toString("utf8")) : rawBody,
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

test("media analysis streams the owned file payload as authenticated multipart form data", async () => {
  responseBody = successfulResponse("farmsathi");
  const image = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  const result = await service.analyzeFarmSathiImage({
    requestId: "req-media-test",
    conversationId: "507f1f77bcf86cd799439011",
    message: "What is wrong with this leaf?",
    language: "en",
    context: { crop: "Wheat" },
    stream: Readable.from([image]),
    mimeType: "image/png",
    size: image.length,
  });
  const received = receivedRequests.at(-1);
  const multipartText = received.body.toString("latin1");

  assert.equal(received.url, "/api/v1/farmsathi/diagnose");
  assert.equal(received.headers["ai-service-api-key"], "test-internal-key");
  assert.match(received.headers["content-type"], /^multipart\/form-data; boundary=/);
  assert.match(multipartText, /name="requestId"\r\n\r\nreq-media-test/);
  assert.match(multipartText, /filename="user-upload"/);
  assert.ok(received.body.includes(image));
  assert.equal(result.answer, "A grounded response.");
});

test("AI service readiness reflects the upstream readiness endpoint", async () => {
  responseStatus = 200;
  responseBody = { status: "ready" };
  assert.equal(await service.checkAIServiceReadiness(), true);

  responseStatus = 503;
  assert.equal(await service.checkAIServiceReadiness(), false);
  responseStatus = 200;
  responseBody = successfulResponse("farmsathi");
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
