const axios = require("axios");
const FormData = require("form-data");

const AI_SERVICE_URL =
  process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";
const AI_SERVICE_API_KEY = process.env.AI_SERVICE_API_KEY;

const aiClient = axios.create({
  baseURL: AI_SERVICE_URL,
  timeout: 120000,
  headers: AI_SERVICE_API_KEY
    ? { "AI-Service-Api-Key": AI_SERVICE_API_KEY }
    : {},
});

const createAIServiceError = (
  statusCode,
  message,
  code,
  retryable = false,
  requestId
) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  error.retryable = retryable;
  if (requestId) error.requestId = requestId;
  return error;
};

const mapAIServiceError = (error) => {
  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
    return createAIServiceError(
      504,
      "AI service request timed out",
      "AI_SERVICE_TIMEOUT",
      true
    );
  }

  if (!error.response) {
    return createAIServiceError(
      503,
      "AI service is unavailable",
      "AI_SERVICE_UNAVAILABLE",
      true
    );
  }

  const upstreamError = error.response.data?.error || {};
  const requestId = error.response.data?.requestId;
  const status = error.response.status;

  if (status === 429) {
    return createAIServiceError(
      429,
      "AI service rate limit exceeded. Please try again shortly.",
      upstreamError.code || "LLM_RATE_LIMITED",
      true,
      requestId
    );
  }
  if (upstreamError.code === "LLM_CONFIG_ERROR") {
    return createAIServiceError(
      500,
      "AI service configuration error; check its LLM provider settings",
      "LLM_CONFIG_ERROR",
      false,
      requestId
    );
  }
  if (status === 401) {
    return createAIServiceError(
      502,
      "AI service authentication failed; check AI_SERVICE_API_KEY",
      "AI_SERVICE_AUTH_ERROR",
      false,
      requestId
    );
  }
  if (status === 413) {
    return createAIServiceError(
      413,
      "File exceeds the AI analysis size limit",
      upstreamError.code || "MEDIA_TOO_LARGE",
      false,
      requestId
    );
  }
  if ([400, 415, 422].includes(status)) {
    return createAIServiceError(
      422,
      "AI service could not process this file",
      upstreamError.code || "INVALID_MEDIA",
      false,
      requestId
    );
  }
  if (status >= 500) {
    return createAIServiceError(
      503,
      "AI service is currently unavailable",
      upstreamError.code || "AI_SERVICE_UNAVAILABLE",
      upstreamError.retryable !== false,
      requestId
    );
  }
  return createAIServiceError(
    502,
    "AI service rejected the request",
    "AI_SERVICE_REQUEST_ERROR",
    false,
    requestId
  );
};

const validateAIResponse = (response) => {
  const result = response.data;
  const validStatuses = new Set([
    "supported",
    "needs_clarification",
    "insufficient_information",
  ]);
  if (
    !result ||
    typeof result.requestId !== "string" ||
    typeof result.answer !== "string" ||
    !validStatuses.has(result.answerStatus)
  ) {
    throw createAIServiceError(
      502,
      "AI service returned an invalid response",
      "AI_SERVICE_INVALID_RESPONSE",
      false
    );
  }

  return result;
};

const sendAIRequest = async (endpoint, payload) => {
  try {
    return validateAIResponse(await aiClient.post(endpoint, payload));
  } catch (error) {
    if (error.statusCode) throw error;
    throw mapAIServiceError(error);
  }
};

const sendMediaRequest = async (endpoint, { stream, mimeType, size, ...fields }) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null) {
      form.append(key, typeof value === "object" ? JSON.stringify(value) : String(value));
    }
  }
  form.append("file", stream, {
    filename: "user-upload",
    contentType: mimeType,
    knownLength: size,
  });

  try {
    const response = await aiClient.post(endpoint, form, {
      headers: form.getHeaders(),
      maxBodyLength: size + 1024 * 1024,
    });
    return validateAIResponse(response);
  } catch (error) {
    if (error.statusCode) throw error;
    throw mapAIServiceError(error);
  }
};

const askFarmSathi = (payload) =>
  sendAIRequest("/api/v1/farmsathi/chat", payload);

const askNyayaSathi = (payload) =>
  sendAIRequest("/api/v1/nyayasathi/chat", payload);

const analyzeFarmSathiImage = (payload) =>
  sendMediaRequest("/api/v1/farmsathi/diagnose", payload);

const explainNyayaSathiDocument = (payload) =>
  sendMediaRequest("/api/v1/nyayasathi/explain-document", payload);

const checkAIServiceReadiness = async () => {
  try {
    const response = await aiClient.get("/ready", { timeout: 2000 });
    return response.status === 200 && response.data?.status === "ready";
  } catch (error) {
    if (axios.isAxiosError(error)) return false;
    throw error;
  }
};

module.exports = {
  askFarmSathi,
  askNyayaSathi,
  analyzeFarmSathiImage,
  explainNyayaSathiDocument,
  checkAIServiceReadiness,
};
