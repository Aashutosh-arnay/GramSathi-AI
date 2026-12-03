const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { hasAllowedSignature } = require("../src/middleware/uploadMiddleware");
const {
  storageProvider,
  stagingDirectory,
  persistUploadedFile,
  getStoredFileStream,
  removeStoredFile,
} = require("../src/services/fileStorage.service");

let testDirectory;

before(async () => {
  testDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "gramsathi-upload-test-"));
});

after(async () => {
  await fs.rm(testDirectory, { recursive: true, force: true });
});

test("upload validation accepts supported image and PDF signatures", async () => {
  const files = [
    ["photo.jpg", Buffer.from([0xff, 0xd8, 0xff, 0x00]), "image/jpeg"],
    ["photo.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png"],
    ["photo.webp", Buffer.from("RIFF0000WEBP"), "image/webp"],
    ["document.pdf", Buffer.from("%PDF-1.7"), "application/pdf"],
  ];

  for (const [name, content, mimeType] of files) {
    const filePath = path.join(testDirectory, name);
    await fs.writeFile(filePath, content);
    assert.equal(await hasAllowedSignature(filePath, mimeType), true, name);
  }
});

test("upload validation rejects a mismatched or unsupported signature", async () => {
  const filePath = path.join(testDirectory, "spoofed.jpg");
  await fs.writeFile(filePath, Buffer.from("%PDF-1.7"));

  assert.equal(await hasAllowedSignature(filePath, "image/jpeg"), false);
  assert.equal(await hasAllowedSignature(filePath, "image/svg+xml"), false);
});

test("local storage persists privately, streams, and removes the staged upload", {
  skip: storageProvider !== "local",
}, async () => {
  const storageName = require("node:crypto").randomUUID();
  const sourcePath = path.join(stagingDirectory, storageName);
  const content = Buffer.from("%PDF-1.7 test");
  await fs.writeFile(sourcePath, content);

  const provider = await persistUploadedFile({
    storageName,
    sourcePath,
    mimeType: "application/pdf",
  });
  const storedStream = await getStoredFileStream(provider, storageName);
  const chunks = [];
  for await (const chunk of storedStream) chunks.push(chunk);

  assert.equal(provider, "local");
  assert.deepEqual(Buffer.concat(chunks), content);
  await assert.rejects(fs.access(sourcePath), { code: "ENOENT" });
  assert.equal(await removeStoredFile(provider, storageName), true);
  assert.equal(await removeStoredFile(provider, storageName), false);
});
