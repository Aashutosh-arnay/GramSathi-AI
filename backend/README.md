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

The API listens on `http://localhost:5000` by default. `GET /health` checks process liveness; `GET /ready` returns 200 only when MongoDB and the AI service's knowledge bases are ready. Interactive API documentation is at `/api/docs`, with the OpenAPI JSON at `/api/openapi.json`.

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
| `POST` | `/api/farmsathi/diagnose` | Analyze an owned image uploaded through `/api/files` |
| `POST` | `/api/nyayasathi/chat` | Ask NyayaSathi; backend persists user and AI messages (`/ask` remains a compatibility alias) |
| `POST` | `/api/nyayasathi/explain-document` | Explain an owned legal PDF uploaded through `/api/files` |
| `POST` | `/api/feedback` | Rate an assistant message |
| `POST` | `/api/files` | Upload one private JPEG/PNG/WebP image or PDF (maximum 50 MB) |
| `GET` | `/api/files` | List the caller's files; supports pagination and optional `conversationId` |
| `GET` | `/api/files/:id/download` | Download an owned file |
| `DELETE` | `/api/files/:id` | Delete an owned file |

All application routes other than registration, login, and the health/readiness endpoints require `Authorization: Bearer <JWT>`. Conversation and message list endpoints accept `page` (default `1`) and `limit` (default `20` for conversations, `50` for messages; maximum `100`). Conversation lists may be filtered by `module=farmsathi` or `module=nyayasathi`.

AI chat requests require an existing conversation owned by the caller and matching the requested module. Send `conversationId` and either `question` or `message`; optional language and supported context fields are forwarded. The backend builds recent history from MongoDB, calls the configured AI service, and saves the user/assistant messages and response metadata. Never expose `AI_SERVICE_API_KEY` in browser code.

Do not also call `POST /api/conversations/:id/messages` for a question being sent to an AI chat route: the chat route saves that user message and the assistant response itself. Use the message endpoint only for standalone user messages.

For image diagnosis or document explanation, first upload the file with `POST /api/files` and retain the returned `file.id`. Then send `conversationId` and `fileId` to the corresponding analysis route. A file must belong to the authenticated user and cannot be reused across conversations after it has been linked. Image analysis accepts JPEG/PNG/WebP up to 10 MB. Legal-document analysis accepts text-based PDFs up to 25 MB and 50 pages; scanned/OCR-only PDFs are rejected explicitly. Analysis sends the image or extracted PDF text to the configured Gemini provider; disclose this processing to users and obtain their consent in the product UX.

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
| `FILE_STORAGE_PROVIDER` | Production | `s3` in production; defaults to local disk in development |
| `S3_BUCKET`, `AWS_REGION` | Production | Private S3 bucket and region; IAM roles are supported |
| `S3_ENDPOINT` | S3-compatible only | Endpoint for R2, MinIO, or another compatible service |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | S3-compatible only | Configure both together; AWS deployments can use IAM roles |
| `UPLOAD_TEMP_DIR` | No | Private temporary staging directory |
| `UPLOAD_DIR` | No | Local development storage or legacy local files during migration |

Production startup requires `AI_SERVICE_URL`, `AI_SERVICE_API_KEY`, `CORS_ORIGINS`, `FILE_STORAGE_PROVIDER=s3`, `S3_BUCKET`, and `AWS_REGION`, in addition to MongoDB and JWT configuration. The bucket must remain private, block public access, and have server-side encryption enabled. AWS deployments should prefer an IAM role; S3-compatible deployments can use a private endpoint and a key/secret pair.

The API applies Helmet security headers, JSON/form body limits, request IDs, structured request logs, and per-IP rate limits. Configure `TRUST_PROXY` only when the deployment proxy is trusted so client IP-based limits remain meaningful. The process handles `SIGINT`/`SIGTERM` by closing HTTP and MongoDB connections.

Upload with `multipart/form-data` field `file` and optional `conversationId`. Uploaded file bytes use local private storage in development and S3/S3-compatible storage in production. Temporary upload staging uses a private local directory and is removed after persistence. Uploads require authentication, have their MIME type and file signature checked, are limited to 50 MB, and are served only through an ownership-checked download route as attachments. Conversation deletion detaches its files rather than deleting the user's stored files.

For an existing deployment with local uploads, keep its persistent `UPLOAD_DIR` volume mounted while moving to S3. Configure the S3 and MongoDB environment variables, then run `npm run migrate:uploads:s3` once before removing the old volume. The migration copies bytes first, changes each MongoDB asset provider only after a successful S3 write, and leaves the old copy in place if a transfer fails. Run one migration process at a time and verify the resulting file records before unmounting local storage. Add malware scanning and configure bucket lifecycle/backup policies before production use.

## Validation

Run the backend's focused unit tests with:

```powershell
npm test
```

Tests do not require a live MongoDB or AI service. End-to-end chat validation requires both services and matching internal API keys.

Production readiness still depends on configuring and live-testing MongoDB, the private S3 bucket/IAM permissions, and the Gemini key/model. In production the AI service refuses to start with the mock provider.
