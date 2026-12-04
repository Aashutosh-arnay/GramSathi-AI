const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { after, before, test } = require("node:test");

const decodeAwsChunked = (body) => {
  const chunks = [];
  let offset = 0;
  while (offset < body.length) {
    const headerEnd = body.indexOf("\r\n", offset);
    if (headerEnd < 0) throw new Error("Malformed aws-chunked request");
    const chunkSize = Number.parseInt(body.toString("ascii", offset, headerEnd), 16);
    offset = headerEnd + 2;
    if (chunkSize === 0) break;
    chunks.push(body.subarray(offset, offset + chunkSize));
    offset += chunkSize + 2;
  }
  return Buffer.concat(chunks);
};

let server;
let storage;
const requests = [];
const storedObjects = new Map();

before(async () => {
  server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const key = new URL(req.url, "http://localhost").pathname;
    requests.push({ method: req.method, key });

    if (req.method === "PUT") {
      storedObjects.set(key, decodeAwsChunked(Buffer.concat(chunks)));
      res.writeHead(200).end();
    } else if (req.method === "GET" && storedObjects.has(key)) {
      const body = storedObjects.get(key);
      res.writeHead(200, { "Content-Length": body.length }).end(body);
    } else if (req.method === "DELETE") {
      storedObjects.delete(key);
      res.writeHead(204).end();
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  process.env.FILE_STORAGE_PROVIDER = "s3";
  process.env.S3_BUCKET = "test-bucket";
  process.env.AWS_REGION = "us-east-1";
  process.env.S3_ENDPOINT = `http://127.0.0.1:${server.address().port}`;
  process.env.S3_FORCE_PATH_STYLE = "true";
  process.env.S3_ACCESS_KEY_ID = "test-access-key";
  process.env.S3_SECRET_ACCESS_KEY = "test-secret-key";
  storage = require("../src/services/fileStorage.service");
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  for (const key of [
    "FILE_STORAGE_PROVIDER",
    "S3_BUCKET",
    "AWS_REGION",
    "S3_ENDPOINT",
    "S3_FORCE_PATH_STYLE",
    "S3_ACCESS_KEY_ID",
    "S3_SECRET_ACCESS_KEY",
  ]) {
    delete process.env[key];
  }
});

test("S3 storage persists, streams, and deletes private objects", async () => {
  const storageName = randomUUID();
  const sourcePath = path.join(storage.stagingDirectory, storageName);
  const content = Buffer.from("%PDF-1.7 private document");
  await fs.writeFile(sourcePath, content);

  assert.equal(storage.storageProvider, "s3");
  storage.validateStorageConfig();
  assert.equal(await storage.persistUploadedFile({
    storageName,
    sourcePath,
    mimeType: "application/pdf",
  }), "s3");

  const stream = await storage.getStoredFileStream("s3", storageName);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  assert.deepEqual(Buffer.concat(chunks), content);

  assert.equal(await storage.removeStoredFile("s3", storageName), true);
  assert.deepEqual(
    requests.map(({ method }) => method),
    ["PUT", "GET", "DELETE"]
  );
  assert.ok(requests.every(({ key }) => key.startsWith("/test-bucket/files/")));
  await assert.rejects(fs.access(sourcePath), { code: "ENOENT" });
});
