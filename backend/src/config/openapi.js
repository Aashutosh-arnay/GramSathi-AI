module.exports = {
  openapi: "3.0.3",
  info: {
    title: "GramSathi AI Backend API",
    version: "1.0.0",
    description: "Authenticated API for GramSathi accounts, conversations, AI chat, and feedback.",
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "System" },
    { name: "Authentication" },
    { name: "Conversations" },
    { name: "FarmSathi" },
    { name: "NyayaSathi" },
    { name: "Feedback" },
    { name: "Files" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    schemas: {
      Error: {
        type: "object",
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string" },
          requestId: { type: "string", format: "uuid" },
        },
      },
      Conversation: {
        type: "object",
        properties: {
          _id: { type: "string" },
          module: { type: "string", enum: ["farmsathi", "nyayasathi"] },
          title: { type: "string" },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      ChatRequest: {
        type: "object",
        required: ["conversationId"],
        properties: {
          conversationId: { type: "string" },
          question: { type: "string", maxLength: 2000 },
          message: { type: "string", maxLength: 2000 },
          language: { type: "string", enum: ["en", "hi"] },
          context: { type: "object", additionalProperties: { type: "string" } },
        },
      },
    },
  },
  paths: {
    "/health": {
      get: {
        tags: ["System"],
        summary: "Check process liveness",
        responses: { "200": { description: "Process is running" } },
      },
    },
    "/ready": {
      get: {
        tags: ["System"],
        summary: "Check MongoDB and AI-service readiness",
        responses: {
          "200": { description: "Database and AI service are ready" },
          "503": { description: "Database or AI service is not ready" },
        },
      },
    },
    "/api/auth/register": {
      post: {
        tags: ["Authentication"],
        summary: "Register an account",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "email", "password"],
                properties: {
                  name: { type: "string", maxLength: 80 },
                  email: { type: "string", format: "email" },
                  password: { type: "string", minLength: 8, maxLength: 72 },
                  preferredLanguage: { type: "string", enum: ["en", "hi"] },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Account created" },
          "400": { description: "Invalid input" },
          "409": { description: "Email already registered" },
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Log in",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "JWT and user profile" },
          "401": { description: "Invalid credentials" },
        },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get the current profile",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Current user" },
          "401": { description: "Authentication required" },
        },
      },
      patch: {
        tags: ["Authentication"],
        summary: "Update profile name or preferred language",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", maxLength: 80 },
                  preferredLanguage: { type: "string", enum: ["en", "hi"] },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Profile updated" },
          "400": { description: "Invalid input" },
        },
      },
    },
    "/api/auth/change-password": {
      patch: {
        tags: ["Authentication"],
        summary: "Change password",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["currentPassword", "newPassword"],
                properties: {
                  currentPassword: { type: "string" },
                  newPassword: { type: "string", minLength: 8, maxLength: 72 },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Password changed" },
          "401": { description: "Current password is incorrect" },
        },
      },
    },
    "/api/conversations": {
      get: {
        tags: ["Conversations"],
        summary: "List conversations",
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: "query", name: "page", schema: { type: "integer", minimum: 1 } },
          { in: "query", name: "limit", schema: { type: "integer", minimum: 1, maximum: 100 } },
          { in: "query", name: "module", schema: { type: "string", enum: ["farmsathi", "nyayasathi"] } },
        ],
        responses: { "200": { description: "Paginated conversation list" } },
      },
      post: {
        tags: ["Conversations"],
        summary: "Create a conversation",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["module"],
                properties: {
                  module: { type: "string", enum: ["farmsathi", "nyayasathi"] },
                  title: { type: "string", maxLength: 120 },
                },
              },
            },
          },
        },
        responses: { "201": { description: "Conversation created" } },
      },
    },
    "/api/conversations/{id}": {
      parameters: [{ in: "path", name: "id", required: true, schema: { type: "string" } }],
      get: {
        tags: ["Conversations"],
        summary: "Get a conversation",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Conversation" },
          "404": { description: "Conversation not found" },
        },
      },
      delete: {
        tags: ["Conversations"],
        summary: "Delete a conversation and its messages and feedback",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "Conversation deleted" } },
      },
    },
    "/api/conversations/{id}/messages": {
      parameters: [{ in: "path", name: "id", required: true, schema: { type: "string" } }],
      get: {
        tags: ["Conversations"],
        summary: "List messages in a conversation",
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: "query", name: "page", schema: { type: "integer", minimum: 1 } },
          { in: "query", name: "limit", schema: { type: "integer", minimum: 1, maximum: 100 } },
        ],
        responses: { "200": { description: "Paginated messages in chronological order" } },
      },
      post: {
        tags: ["Conversations"],
        summary: "Save a user message",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["content"],
                properties: { content: { type: "string", maxLength: 10000 } },
              },
            },
          },
        },
        responses: { "201": { description: "Message saved" } },
      },
    },
    "/api/farmsathi/chat": {
      post: {
        tags: ["FarmSathi"],
        summary: "Ask a FarmSathi question",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/ChatRequest" } } },
        },
        responses: {
          "200": { description: "AI answer and saved message metadata" },
          "502": { description: "AI service unavailable" },
        },
      },
    },
    "/api/farmsathi/diagnose": {
      post: {
        tags: ["FarmSathi"],
        summary: "Analyze an uploaded crop image",
        description: "Send the fileId returned by POST /api/files. The file must belong to the caller and be an image no larger than 10 MB.",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["conversationId", "fileId"],
                properties: {
                  conversationId: { type: "string" },
                  fileId: { type: "string" },
                  message: { type: "string", maxLength: 2000 },
                  language: { type: "string", enum: ["en", "hi"] },
                  context: { type: "object" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Image analysis and saved conversation messages" },
          "404": { description: "Conversation or file not found" },
          "413": { description: "Image exceeds the analysis limit" },
          "415": { description: "File is not a supported image" },
        },
      },
    },
    "/api/nyayasathi/chat": {
      post: {
        tags: ["NyayaSathi"],
        summary: "Ask a NyayaSathi question",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/ChatRequest" } } },
        },
        responses: {
          "200": { description: "AI answer and saved message metadata" },
          "502": { description: "AI service unavailable" },
        },
      },
    },
    "/api/nyayasathi/explain-document": {
      post: {
        tags: ["NyayaSathi"],
        summary: "Explain an uploaded legal PDF",
        description: "Send the fileId returned by POST /api/files. The PDF must belong to the caller and be no larger than 25 MB; scanned PDFs are not supported.",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["conversationId", "fileId"],
                properties: {
                  conversationId: { type: "string" },
                  fileId: { type: "string" },
                  message: { type: "string", maxLength: 2000 },
                  language: { type: "string", enum: ["en", "hi"] },
                  context: { type: "object" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Document explanation, legal disclaimer, and saved messages" },
          "404": { description: "Conversation or file not found" },
          "413": { description: "PDF exceeds the analysis limit" },
          "415": { description: "File is not a PDF" },
          "422": { description: "PDF is encrypted, malformed, scanned, or otherwise unsupported" },
        },
      },
    },
    "/api/feedback": {
      post: {
        tags: ["Feedback"],
        summary: "Rate an assistant answer",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["messageId", "rating"],
                properties: {
                  messageId: { type: "string" },
                  rating: { type: "integer", minimum: 1, maximum: 5 },
                  comment: { type: "string", maxLength: 1000 },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Feedback saved" },
          "409": { description: "Feedback already submitted for this answer" },
        },
      },
    },
    "/api/files": {
      get: {
        tags: ["Files"],
        summary: "List the authenticated user's uploaded files",
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: "query", name: "page", schema: { type: "integer", minimum: 1 } },
          { in: "query", name: "limit", schema: { type: "integer", minimum: 1, maximum: 100 } },
          { in: "query", name: "conversationId", schema: { type: "string" } },
        ],
        responses: { "200": { description: "Paginated file metadata" } },
      },
      post: {
        tags: ["Files"],
        summary: "Upload one image or PDF (maximum 50 MB)",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["file"],
                properties: {
                  file: { type: "string", format: "binary" },
                  conversationId: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "File stored with private metadata" },
          "413": { description: "File exceeds the upload limit" },
          "415": { description: "Unsupported file format or invalid file signature" },
        },
      },
    },
    "/api/files/{id}/download": {
      get: {
        tags: ["Files"],
        summary: "Download an owned file as an attachment",
        security: [{ bearerAuth: [] }],
        parameters: [{ in: "path", name: "id", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "File bytes" },
          "404": { description: "File not found" },
        },
      },
    },
    "/api/files/{id}": {
      delete: {
        tags: ["Files"],
        summary: "Delete an owned file and its stored content",
        security: [{ bearerAuth: [] }],
        parameters: [{ in: "path", name: "id", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "File deleted" },
          "404": { description: "File not found" },
        },
      },
    },
  },
};
