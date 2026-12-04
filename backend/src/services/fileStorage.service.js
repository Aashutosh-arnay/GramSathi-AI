const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");

const storageProvider =
  process.env.FILE_STORAGE_PROVIDER ||
  (process.env.NODE_ENV === "production" ? "s3" : "local");
const localDirectory = path.resolve(
  process.env.UPLOAD_DIR || path.join(__dirname, "../../uploads")
);
const stagingDirectory = path.resolve(
  process.env.UPLOAD_TEMP_DIR || path.join(os.tmpdir(), "gramsathi-upload-staging")
);
const bucket = process.env.S3_BUCKET;
const objectPrefix = "files";
const storageNamePattern = /^[0-9a-f-]{36}$/i;

const hasAccessKey = Boolean(process.env.S3_ACCESS_KEY_ID);
const hasSecretKey = Boolean(process.env.S3_SECRET_ACCESS_KEY);
if (hasAccessKey !== hasSecretKey) {
  throw new Error("S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be configured together");
}

const s3Client = storageProvider === "s3"
  ? new S3Client({
      region: process.env.AWS_REGION,
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      ...(hasAccessKey
        ? {
            credentials: {
              accessKeyId: process.env.S3_ACCESS_KEY_ID,
              secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
            },
          }
        : {}),
    })
  : null;

fs.mkdirSync(stagingDirectory, { recursive: true, mode: 0o700 });
if (storageProvider === "local") {
  fs.mkdirSync(localDirectory, { recursive: true, mode: 0o700 });
}

const getObjectKey = (storageName) => {
  if (typeof storageName !== "string" || !storageNamePattern.test(storageName)) {
    throw new Error("Invalid stored file identifier");
  }
  return `${objectPrefix}/${storageName}`;
};

const validateStorageConfig = () => {
  if (!["local", "s3"].includes(storageProvider)) {
    throw new Error(`Unsupported FILE_STORAGE_PROVIDER: ${storageProvider}`);
  }
  if (process.env.NODE_ENV === "production" && storageProvider !== "s3") {
    throw new Error("FILE_STORAGE_PROVIDER=s3 is required in production");
  }
  if (storageProvider === "s3") {
    if (!bucket) throw new Error("S3_BUCKET must be configured");
    if (!process.env.AWS_REGION) throw new Error("AWS_REGION must be configured");
    if (process.env.S3_ENDPOINT && !hasAccessKey) {
      throw new Error("S3-compatible endpoints require S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY");
    }
  }
};

const cleanupTemporaryFile = async (filePath) => {
  try {
    await fs.promises.unlink(filePath);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
};

const persistUploadedFile = async ({ storageName, sourcePath, mimeType }) => {
  const key = getObjectKey(storageName);

  if (storageProvider === "local") {
    const destination = path.join(localDirectory, storageName);
    let copied = false;
    try {
      await fs.promises.copyFile(sourcePath, destination, fs.constants.COPYFILE_EXCL);
      copied = true;
      await fs.promises.chmod(destination, 0o600);
      await cleanupTemporaryFile(sourcePath);
    } catch (error) {
      if (copied) {
        try {
          await fs.promises.unlink(destination);
        } catch (cleanupError) {
          if (cleanupError.code !== "ENOENT") {
            console.error("Local upload rollback failed:", cleanupError.message);
          }
        }
      }
      throw error;
    }
    return storageProvider;
  }

  const { size } = await fs.promises.stat(sourcePath);
  await s3Client.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: fs.createReadStream(sourcePath),
    ContentLength: size,
    ContentType: mimeType,
    CacheControl: "private, no-store",
  }));
  try {
    await cleanupTemporaryFile(sourcePath);
  } catch (error) {
    try {
      await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    } catch (rollbackError) {
      console.error("S3 upload rollback failed:", rollbackError.message);
    }
    throw error;
  }
  return storageProvider;
};

const getStoredFileStream = async (provider, storageName) => {
  const key = getObjectKey(storageName);
  if (provider === "local") {
    return fs.createReadStream(path.join(localDirectory, storageName));
  }
  if (provider !== "s3") {
    throw new Error(`Unsupported stored file provider: ${provider}`);
  }

  try {
    const result = await s3Client.send(new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }));
    return result.Body;
  } catch (error) {
    if (error.name === "NoSuchKey" || error.name === "NotFound") {
      const missing = new Error("Stored file content not found");
      missing.statusCode = 404;
      throw missing;
    }
    throw error;
  }
};

const removeStoredFile = async (provider, storageName) => {
  const key = getObjectKey(storageName);
  if (provider === "local") {
    try {
      await fs.promises.unlink(path.join(localDirectory, storageName));
      return true;
    } catch (error) {
      if (error.code === "ENOENT") return false;
      throw error;
    }
  }
  if (provider !== "s3") {
    throw new Error(`Unsupported stored file provider: ${provider}`);
  }

  await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  return true;
};

module.exports = {
  storageProvider,
  stagingDirectory,
  validateStorageConfig,
  cleanupTemporaryFile,
  persistUploadedFile,
  getStoredFileStream,
  removeStoredFile,
};
