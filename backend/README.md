# GramSathi Backend

The backend is an Express API backed by MongoDB. It provides JWT authentication, user-owned conversations and messages, FarmSathi/NyayaSathi AI proxy routes, and answer feedback.

## Run locally

1. Use Node.js 20.19 or newer and install MongoDB locally or provide a MongoDB URI.
2. Copy `.env.example` to `.env` and set `MONGO_URI`, a random `JWT_SECRET` of at least 32 characters, and the AI-service URL/key.
3. Install and start:

   ```powershell
   npm install
   npm run dev
   ```

The API listens on `http://localhost:5000` by default. `GET /health` checks process liveness; `GET /ready` returns 200 only when MongoDB is connected. Interactive API documentation is at `/api/docs`, with the OpenAPI JSON at `/api/openapi.json`.

## API overview

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Register an account |
| `POST` | `/api/auth/login` | Log in and receive a JWT |
| `GET`, `PATCH` | `/api/auth/me` | Read or update the authenticated profile |
| `PATCH` | `/api/auth/change-password` | Change the authenticated user's password |
| `GET`, `POST` | `/api/conversations` | List or create conversations |
| `GET`, `DELETE` | `/api/conversations/:id` | Read or delete a conversation |
| `GET`, `POST` | `/api/conversations/:id/messages` | Read history or save a user message |
| `POST` | `/api/farmsathi/chat` | Ask FarmSathi; backend persists user and AI messages (`/ask` remains a compatibility alias) |
| `POST` | `/api/farmsathi/diagnose` | Returns `501 AI_ATTACHMENTS_UNSUPPORTED` until the AI service supports image input |
| `POST` | `/api/nyayasathi/chat` | Ask NyayaSathi; backend persists user and AI messages (`/ask` remains a compatibility alias) |
| `POST` | `/api/nyayasathi/explain-document` | Returns `501 AI_ATTACHMENTS_UNSUPPORTED` until the AI service supports documents |
| `POST` | `/api/feedback` | Rate an assistant message |
| `POST` | `/api/files` | Upload one private JPEG/PNG/WebP image or PDF (maximum 50 MB) |
| `GET` | `/api/files` | List the caller's files; supports pagination and optional `conversationId` |
| `GET` | `/api/files/:id/download` | Download an owned file |
| `DELETE` | `/api/files/:id` | Delete an owned file |

All application routes other than registration, login, and the health/readiness endpoints require `Authorization: Bearer <JWT>`. Conversation and message list endpoints accept `page` (default `1`) and `limit` (default `20` for conversations, `50` for messages; maximum `100`). Conversation lists may be filtered by `module=farmsathi` or `module=nyayasathi`.

AI chat requests require an existing conversation owned by the caller and matching the requested module. Send `conversationId` and either `question` or `message`; optional language and supported context fields are forwarded. The backend builds recent history from MongoDB, calls the configured AI service, and saves the user/assistant messages and response metadata. Never expose `AI_SERVICE_API_KEY` in browser code.

Do not also call `POST /api/conversations/:id/messages` for a question being sent to an AI chat route: the chat route saves that user message and the assistant response itself. Use the message endpoint only for standalone user messages.

## Configuration

| Variable | Required | Notes |
| --- | --- | --- |
| `PORT` | No | HTTP port; defaults to `5000` |
| `HOST` | No | Bind address; defaults to `0.0.0.0` |
| `NODE_ENV` | No | Set `production` for deployment |
| `MONGO_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | At least 32 characters |
| `JWT_EXPIRES_IN` | No | Token lifetime; defaults to `7d` |
| `CORS_ORIGINS` | Production | Comma-separated exact browser origins |
| `TRUST_PROXY` | No | Set `true` only behind one trusted proxy |
| `AI_SERVICE_URL` | Production | FastAPI URL; defaults to `http://127.0.0.1:8000` in development |
| `AI_SERVICE_API_KEY` | Production | Must match the AI service's internal key |
| `UPLOAD_DIR` | Production | Absolute private/persistent directory; defaults to `backend/uploads` in development |

Production startup requires `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `CORS_ORIGINS`, and an absolute `UPLOAD_DIR`, in addition to MongoDB and JWT configuration. This prevents accidental deployment with a loopback AI URL or ephemeral default upload directory.

The API applies Helmet security headers, JSON/form body limits, request IDs, structured request logs, and per-IP rate limits. Configure `TRUST_PROXY` only when the deployment proxy is trusted so client IP-based limits remain meaningful. The process handles `SIGINT`/`SIGTERM` by closing HTTP and MongoDB connections.

Upload with `multipart/form-data` field `file` and optional `conversationId`. Uploaded file bytes are stored outside the public web root in `backend/uploads` by default; set `UPLOAD_DIR` to choose another local directory. Uploads require authentication, have their MIME type and file signature checked, are limited to 50 MB, and are served only through an ownership-checked download route as attachments. Conversation deletion detaches its files rather than deleting the user's stored files. The selected local filesystem storage is suitable for development or a single server with a persistent protected volume; it is not shared across replicas and must be backed up. Add malware scanning and persistent-volume configuration before production use.

## Validation

Run the backend's focused unit tests with:

```powershell
npm test
```

Tests do not require a live MongoDB or AI service. End-to-end chat validation requires both services and matching internal API keys.

## Current limitation

The AI service currently rejects non-empty attachments. The backend therefore does not claim image diagnosis or document explanation support; uploaded files are stored and managed only until the AI service implements an attachment contract.
