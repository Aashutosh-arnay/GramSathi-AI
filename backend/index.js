require("dotenv").config();

const mongoose = require("mongoose");
const app = require("./src/app");
const connectDB = require("./src/config/database");
const { validateStorageConfig } = require("./src/services/fileStorage.service");

const startServer = async () => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters");
  }
  validateStorageConfig();
  if (process.env.NODE_ENV === "production") {
    const requiredProductionSettings = [
      "AI_SERVICE_URL",
      "AI_SERVICE_API_KEY",
      "CORS_ORIGINS",
      "FILE_STORAGE_PROVIDER",
      "S3_BUCKET",
      "AWS_REGION",
    ];
    const missingSettings = requiredProductionSettings.filter(
      (key) => !process.env[key]
    );
    if (missingSettings.length) {
      throw new Error(
        `Production settings must be configured: ${missingSettings.join(", ")}`
      );
    }
    if (process.env.AI_SERVICE_API_KEY.length < 32) {
      throw new Error("AI_SERVICE_API_KEY must contain at least 32 characters in production");
    }
  }

  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port");
  }

  await connectDB();
  const server = app.listen(port, process.env.HOST || "0.0.0.0", () => {
    console.info(`GramSathi AI server listening on port ${port}`);
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(`${signal} received; shutting down gracefully`);

    const forceClose = setTimeout(() => {
      console.error("Graceful shutdown timed out; closing active connections");
      server.closeAllConnections();
    }, 10000);
    forceClose.unref();

    server.close(async (error) => {
      clearTimeout(forceClose);
      if (error) {
        console.error("HTTP server shutdown failed:", error.message);
        process.exitCode = 1;
      }

      try {
        await mongoose.disconnect();
      } catch (disconnectError) {
        console.error("MongoDB shutdown failed:", disconnectError.message);
        process.exitCode = 1;
      }
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  return server;
};

if (require.main === module) {
  startServer().catch(async (error) => {
    console.error("Server startup failed:", error.message);
    try {
      await mongoose.disconnect();
    } catch (disconnectError) {
      console.error("MongoDB cleanup after startup failure failed:", disconnectError.message);
    }
    process.exitCode = 1;
  });
}

module.exports = { startServer };
