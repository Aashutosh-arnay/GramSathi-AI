const crypto = require("node:crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const swaggerUi = require("swagger-ui-express");
const mongoose = require("mongoose");

const authRoutes = require("./routes/authRoutes");
const conversationRoutes = require("./routes/conversationRoutes");
const farmSathiRoutes = require("./routes/farmsathi.routes");
const nyayaSathiRoutes = require("./routes/nyayasathi.routes");
const feedbackRoutes = require("./routes/feedbackRoutes");
const fileRoutes = require("./routes/fileRoutes");
const openApiDocument = require("./config/openapi");
const { checkAIServiceReadiness } = require("./services/ai.service");

const app = express();
const configuredOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedOrigins = configuredOrigins.length
  ? configuredOrigins
  : process.env.NODE_ENV === "production"
    ? []
    : ["http://localhost:3000", "http://localhost:5173"];
const defaultCspDirectives = helmet.contentSecurityPolicy.getDefaultDirectives();
const securityHeaders = helmet();
const docsSecurityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      ...defaultCspDirectives,
      "script-src": ["'self'", "'unsafe-inline'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "style-src-attr": ["'unsafe-inline'"],
    },
  },
});

app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);

app.use((req, res, next) => {
  req.requestId = crypto.randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  const startedAt = Date.now();
  res.on("finish", () => {
    console.info(JSON.stringify({
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl.split("?")[0],
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
    }));
  });
  next();
});

app.use((req, res, next) => {
  const middleware = req.path.startsWith("/api/docs")
    ? docsSecurityHeaders
    : securityHeaders;
  middleware(req, res, next);
});

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    const error = new Error("Origin is not allowed");
    error.statusCode = 403;
    return callback(error);
  },
  credentials: true,
}));

const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many requests. Try again later." },
});
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many authentication attempts. Try again later." },
});
const aiRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many AI requests. Try again later." },
});

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

app.get("/", (req, res) => {
  res.status(200).json({ success: true, message: "GramSathi AI API running" });
});
app.get("/health", (req, res) => {
  res.status(200).json({ success: true, status: "ok" });
});
app.get("/ready", async (req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  const aiServiceReady = await checkAIServiceReadiness();
  const ready = databaseReady && aiServiceReady;
  return res.status(ready ? 200 : 503).json({
    success: ready,
    status: ready ? "ready" : "not_ready",
    checks: {
      database: databaseReady ? "connected" : "disconnected",
      aiService: aiServiceReady ? "ready" : "unavailable",
    },
  });
});

app.use("/api", apiRateLimit);
app.use("/api/auth/login", authRateLimit);
app.use("/api/auth/register", authRateLimit);
app.use("/api/farmsathi", aiRateLimit);
app.use("/api/nyayasathi", aiRateLimit);

app.use("/api/auth", authRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/farmsathi", farmSathiRoutes);
app.use("/api/nyayasathi", nyayaSathiRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/files", fileRoutes);
app.get("/api/openapi.json", (req, res) => res.json(openApiDocument));
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use((req, res, next) => {
  const error = new Error("Route not found");
  error.statusCode = 404;
  next(error);
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const isMulterError = error.name === "MulterError";
  let statusCode = 500;
  if (isMulterError) {
    statusCode = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
  } else if (Number.isInteger(error.statusCode)) {
    statusCode = error.statusCode;
  } else if (Number.isInteger(error.status)) {
    statusCode = error.status;
  }

  let message = error.message;
  if (statusCode >= 500) {
    message = "Internal server error";
  } else if (isMulterError && error.code === "LIMIT_FILE_SIZE") {
    message = "File exceeds the 50 MB limit";
  } else if (isMulterError) {
    message = "Invalid file upload";
  }

  if (statusCode >= 500) {
    console.error(JSON.stringify({
      requestId: req.requestId,
      message: error.message,
    }));
  }

  return res.status(statusCode).json({
    success: false,
    message,
    requestId: req.requestId,
  });
});

module.exports = app;
