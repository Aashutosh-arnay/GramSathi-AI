require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { pipeline } = require("node:stream/promises");
const mongoose = require("mongoose");
const connectDB = require("../src/config/database");
const FileAsset = require("../src/models/FileAsset");
const {
  storageProvider,
  stagingDirectory,
  validateStorageConfig,
  cleanupTemporaryFile,
  persistUploadedFile,
  getStoredFileStream,
  removeStoredFile,
} = require("../src/services/fileStorage.service");

const migrateLegacyUploads = async () => {
  if (storageProvider !== "s3") {
    throw new Error("Set FILE_STORAGE_PROVIDER=s3 before migrating local uploads");
  }
  validateStorageConfig();
  await connectDB();

  let migrated = 0;
  let localCleanupFailures = 0;
  const cursor = FileAsset.find({
    $or: [
      { storageProvider: "local" },
      { storageProvider: { $exists: false } },
    ],
  }).cursor();

  try {
    for await (const asset of cursor) {
      const stagedPath = path.join(stagingDirectory, randomUUID());
      let s3ObjectPersisted = false;
      try {
        const source = await getStoredFileStream("local", asset.storageName);
        await pipeline(source, fs.createWriteStream(stagedPath, {
          flags: "wx",
          mode: 0o600,
        }));
        await persistUploadedFile({
          storageName: asset.storageName,
          sourcePath: stagedPath,
          mimeType: asset.mimeType,
        });
        s3ObjectPersisted = true;

        const update = await FileAsset.updateOne(
          {
            _id: asset._id,
            $or: [
              { storageProvider: "local" },
              { storageProvider: { $exists: false } },
            ],
          },
          { $set: { storageProvider: "s3" } }
        );
        if (update.modifiedCount !== 1) {
          throw new Error(`Storage provider changed while migrating asset ${asset._id}`);
        }
      } catch (error) {
        await cleanupTemporaryFile(stagedPath);
        if (s3ObjectPersisted) {
          try {
            await removeStoredFile("s3", asset.storageName);
          } catch (rollbackError) {
            console.error(
              `S3 rollback failed for asset ${asset._id}:`,
              rollbackError.message
            );
          }
        }
        throw error;
      }

      try {
        await removeStoredFile("local", asset.storageName);
      } catch (error) {
        localCleanupFailures += 1;
        console.error(
          `Legacy local copy cleanup failed for asset ${asset._id}:`,
          error.message
        );
      }
      migrated += 1;
    }
  } finally {
    await cursor.close();
  }

  console.info(`Migrated ${migrated} local file assets to S3.`);
  if (localCleanupFailures) {
    console.warn(`${localCleanupFailures} legacy local copies could not be removed.`);
  }
};

migrateLegacyUploads()
  .catch((error) => {
    console.error("Local upload migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
