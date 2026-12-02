const axios = require("axios");

const AI_SERVICE_URL =
  process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";
const AI_SERVICE_API_KEY = process.env.AI_SERVICE_API_KEY;

const aiClient = axios.create({
  baseURL: AI_SERVICE_URL,
  timeout: 60000,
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

const sendAIRequest = async (endpoint, payload) => {
  let response;
  try {
    response = await aiClient.post(endpoint, payload);
  } catch (error) {
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
      throw createAIServiceError(
        504,
        "AI service request timed out",
        "AI_SERVICE_TIMEOUT",
        true
      );
    }

    if (error.response) {
      const upstreamError = error.response.data?.error || {};
      const requestId = error.response.data?.requestId;

      if (error.response.status === 429) {
        throw createAIServiceError(
          429,
          "AI service rate limit exceeded. Please try again shortly.",
          upstreamError.code || "LLM_RATE_LIMITED",
          true,
          requestId
        );
      }

      if (upstreamError.code === "LLM_CONFIG_ERROR") {
        throw createAIServiceError(
          500,
          "AI service configuration error; check its LLM provider settings",
          "LLM_CONFIG_ERROR",
          false,
          requestId
        );
      }

      if (error.response.status >= 500) {
        throw createAIServiceError(
          503,
          "AI service is currently unavailable",
          upstreamError.code || "AI_SERVICE_UNAVAILABLE",
          upstreamError.retryable !== false,
          requestId
        );
      }

      if (error.response.status === 401) {
        throw createAIServiceError(
          502,
          "AI service authentication failed; check AI_SERVICE_API_KEY",
          "AI_SERVICE_AUTH_ERROR",
          false,
          requestId
        );
      }

      throw createAIServiceError(
        502,
        "AI service rejected the request",
        "AI_SERVICE_REQUEST_ERROR",
        false,
        requestId
      );
    }

    throw createAIServiceError(
      503,
      "AI service is unavailable",
      "AI_SERVICE_UNAVAILABLE",
      true
    );
  }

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

const askFarmSathi = (payload) =>
  sendAIRequest("/api/v1/farmsathi/chat", payload);

const askNyayaSathi = (payload) =>
  sendAIRequest("/api/v1/nyayasathi/chat", payload);

module.exports = {
  askFarmSathi,
  askNyayaSathi,
};
