# GramSathi AI Test Report and Retest

**Baseline test date:** December 3, 2026  
**Latest retest:** December 4, 2026, 20:52 IST  
**Test-case source:** `Downloads/GramSathi AI – Test Cases.pdf` (11 pages, 76 cases)  
**Scope:** Backend, AI service, React UI, and end-to-end/security cases  
**Branch inspected:** `feature/frontend-ui`

The supplied PDF contains 76 manual cases. The December 3 full baseline counts are retained below for reference. On December 4, the 10 baseline failures were re-evaluated: eight now pass the available focused checks; the two end-to-end cases are blocked pending the real services. The other 66 outcomes are carried forward from the baseline and were not all rerun.

## Executive summary

| Result | Count | Meaning |
| --- | ---: | --- |
| Pass | 27 | Aggregated from the baseline plus focused retests. Some checks use mocked persistence/API responses and are not live integration tests. |
| Fail | 0 | No previous failure remains a confirmed failure after the focused retest. |
| Blocked | 49 | Live services, database, test dependencies, credentials, or platform are still required. A blocked case is not a pass. |
| **Total** | **76** | All cases in the supplied test plan are listed below. |

**Baseline (December 3):** 19 pass, 10 fail, 47 blocked. Current counts carry forward the 66 cases not rerun and reclassify the 10 previous failures as described above; they do not represent a full fresh 76-case execution.

### Executed checks

- Latest `npm --prefix backend test`: **33 passed, 0 failed**.
- Latest `npm --prefix frontend run build`: **passed**.
- Backend controller tests verified the exact registration and conversation-title error messages, including the separate 72-byte password limit.
- Browser retest used intercepted API responses. FarmSathi rendered clarification status, source, follow-up, and disclaimer; NyayaSathi rendered insufficient-information status and disclaimer; history rendered stored messages and supported status; logout returned to the login form.
- At 360 px, Home and chat had no horizontal overflow and no visible button below 44 px high.
- `python3 -m pytest ai-service/tests -q` remains blocked: `pytest` is not installed. `httpx`, `pydantic-settings`, `chromadb`, and `sentence-transformers` are also unavailable.

### Environment limitations

- A GET to port 5000 `/health` returned HTTP 403 with `Server: AirTunes/980.77.5`; this is not the GramSathi backend.
- Port 8000 `/health` returned a classifier service status with unrelated classes (including `Backdoor`, `DDoS_HTTP`, and `SQL_injection`); it was not treated as the GramSathi AI service and no other endpoints were queried.
- MongoDB, configured test accounts, a usable GramSathi AI-service process, and a Gemini key/quota were not available for live integration testing. No `.env` files or secret values were read.
- The target Linux/Docker startup test was not run. There is no project Dockerfile in the inspected tree.
- The AI-service suite could not start because its Python test/runtime dependencies are missing.

## High-priority findings from the baseline

The following descriptions document the December 3 findings before the fixes; the December 4 statuses below supersede their original FAIL results where retested.

### F-01 — Frontend chat endpoint and payload do not match the backend

**Cases:** UI-06, UI-07, UI-10, INT-01, INT-02  
**Severity:** P1

The frontend API helper posts chat requests to `/api/chat` with `{ assistant, message, language }`. The backend mounts separate authenticated routes at `/api/farmsathi/chat` and `/api/nyayasathi/chat`; its controller also requires a valid `conversationId` and conversation ownership. The frontend does not create a backend conversation before sending. With `VITE_USE_MOCK=false`, this flow cannot reach the expected AI endpoint.

**Solution:** Update the frontend API adapter to create a conversation through `POST /api/conversations`, then post to the assistant-specific route with the returned `conversationId`, message, language, and supported context. Keep the token attached to both requests. Add an integration test that asserts the exact request paths and payloads.

### F-02 — History endpoint and data model do not match

**Cases:** UI-10, INT-01, INT-02  
**Severity:** P1

The frontend requests `/api/chat/history`; the backend exposes `GET /api/conversations` and per-conversation message routes. The current frontend history flow therefore cannot display backend-persisted conversations in production mode.

**Solution:** Implement history using `GET /api/conversations`, then load each selected conversation's messages from `/api/conversations/:id/messages`. Map the backend response to the history screen's expected shape and add reload-persistence tests.

### F-03 — AI result fields/status values are not mapped for the React chat

**Cases:** UI-07, INT-01, INT-02  
**Severity:** P1

The backend/AI service returns `answerStatus`, `followUpQuestions`, and `disclaimer`; the frontend currently reads `evidence_status` and `needs_followup`, and checks the values `sufficient` and `partial`. The server's status values are `supported`, `needs_clarification`, and `insufficient_information`. A server response would therefore not reliably produce the intended badge or follow-up state.

**Solution:** Add a single API response adapter that maps the backend's status enum and fields into a documented frontend type, or update the UI to use the backend contract directly. Test all three statuses, sources, follow-up questions, and legal disclaimers.

### F-04 — Registration validation messages differ from the test contract

**Cases:** AUTH-02, AUTH-03  
**Severity:** P1

- A seven-character password returns `Password must be at least 8 characters and no more than 72 bytes`; the test specifies `Password must be at least 8 characters long`.
- A missing name returns `A valid name, email and password are required`; the test specifies `Name, email and password are required`.

The status codes are 400 as expected, but the specified messages do not match exactly.

**Solution:** Either return the exact messages in the test contract while documenting the 72-byte bcrypt limit separately, or revise the acceptance test to assert stable error codes and a documented message contract rather than a brittle exact string.

### F-05 — Blank-title error message differs from the test contract

**Case:** CONV-03  
**Severity:** P2

The controller returns `Title must be a non-empty string of at most 120 characters`; the test quotes `Title must be a non-empty string`. It returns 400, but strict message equality will fail.

**Solution:** Align the response with the agreed contract, or change the test to check the stable prefix/error code and add a separate assertion for the 120-character limit.

### F-06 — Logout returns to the landing page, not the login screen

**Case:** UI-11  
**Severity:** P1 acceptance mismatch

The browser check confirmed logout removes the user and renders the public landing page with a Login button. The test expects the login screen itself.

**Solution:** Decide the intended post-logout UX. Either set the view to the login form on logout, or update UI-11 to accept the public landing page as the unauthenticated state and verify that protected chat/history is inaccessible.

### F-07 — Mobile touch targets are below the 44 px test threshold

**Case:** UI-12  
**Severity:** P1 usability/accessibility

At 360 px, the document had no horizontal overflow (`pageWidth` equaled the 360 px viewport). However, measured buttons included sidebar targets at 37 px, language buttons at 30 px, the send control at 33 px, and prompt chips at 23 px.

**Solution:** Give primary touch controls a minimum 44 px height/width, including navigation, language controls, send buttons, and prompt chips. Re-test at 360 px and with browser zoom.

### F-08 — The test plan's two “known bugs” need an update

**Cases:** INT-10, INT-11  
**Severity:** P1 test-plan accuracy

- **INT-10:** The current source imports `../models/conversation`, and the file is named `conversation.js`; the specific uppercase/lowercase mismatch described in the PDF was not found. Linux execution remains unverified.
- **INT-11:** The backend AI service client uses `/api/v1/farmsathi/chat` and `/api/v1/nyayasathi/chat`. The backend unit tests that assert these routes passed. The full database-to-AI persistence path remains unverified.

**Solution:** Update the “known failures” note in the test plan. Add a Linux CI job for module-case validation and a configured end-to-end test for the full backend-to-AI path.

## Detailed case results

Status definitions: **PASS** means the matching behavior was exercised by an automated/direct/browser test. **FAIL** means the current code or observed behavior contradicts the stated requirement. **BLOCKED** means the required live setup was unavailable; source inspection alone is not reported as a pass.

### 1. Login and accounts — backend

| ID | Status | Evidence and solution |
| --- | --- | --- |
| AUTH-01 | PASS | Backend registration unit test passed with mocked persistence: 201 response, normalized user fields, and no password in the returned user. The controller also returns `preferredLanguage`. Re-run against MongoDB to verify actual persistence. |
| AUTH-02 | PASS (retested) | Direct controller test now returns 400 with the exact required short-password message; a separate case still enforces the 72-byte limit. |
| AUTH-03 | PASS (retested) | Direct controller test now returns 400 with `Name, email and password are required` for a missing name. |
| AUTH-04 | BLOCKED | No MongoDB-backed registration was available. A controller check with a stubbed existing user and mixed-case email returned 409 after lowercasing the email. Verify the unique index and that no duplicate record is created in MongoDB. |
| AUTH-05 | PASS | Backend login unit test passed: a valid mocked user received a JWT and the response omitted the password. Database-backed account login remains unverified. |
| AUTH-06 | PASS | Direct controller check returned 401 and `Invalid email or password` for a wrong password using a stubbed user. |
| AUTH-07 | PASS | Direct controller check returned 401 with the same `Invalid email or password` message for an unknown email. |
| AUTH-08 | PASS | Direct controller check returned 400 and `Email and password are required` when the password was omitted. |
| AUTH-09 | PASS | Direct auth-middleware check returned 401 and `Not authorized. Token missing.` with no Authorization header. |
| AUTH-10 | PASS | Direct auth-middleware check returned 401 and `Not authorized. Invalid or expired token.` for `Bearer abc123`. |
| AUTH-11 | BLOCKED | Profile update and subsequent GET require a running backend and MongoDB. Start the configured stack and verify both returned fields persist without a password. |
| AUTH-12 | BLOCKED | Password-change persistence and old/new password login require MongoDB and a configured account. Run after AUTH-01/05 in an isolated test database. |

### 2. Conversations and history — backend

| ID | Status | Evidence and solution |
| --- | --- | --- |
| CONV-01 | BLOCKED | Conversation creation and stored owner/module/title require MongoDB. The controller defaults the title to `New conversation`; run the API case with an authenticated test user. |
| CONV-02 | PASS | Direct controller check returned 400 and the specified `Module must be farmsathi or nyayasathi` message for `weather`. |
| CONV-03 | PASS (retested) | Blank titles now return `Title must be a non-empty string`; a separate test confirms overlong titles still return 400. |
| CONV-04 | BLOCKED | Listing, newest-first order, count, and cross-user isolation require database records and two authenticated accounts. The controller filters by `req.userId` and sorts by `updatedAt` descending; verify against MongoDB. |
| CONV-05 | BLOCKED | Reading a valid owned conversation requires a persisted record and authenticated request. |
| CONV-06 | PASS | Direct controller check returned 400 and `Invalid conversation ID` for `abc`. |
| CONV-07 | BLOCKED | Read/add/delete ownership checks require User A and User B records in MongoDB. The backend chat-controller unit test for another user's conversation passed, but that does not cover all three conversation endpoints. |
| CONV-08 | BLOCKED | Message persistence and conversation timestamp updates require MongoDB. Controller code creates a `user` message and saves the updated conversation; execute the API test with a real test database. |
| CONV-09 | PASS | Direct controller check returned 400 and `Message content is required` for whitespace-only content. |
| CONV-10 | PASS | Direct controller check returned 400 and `Message cannot exceed 10000 characters` for 10,001 characters. |
| CONV-11 | BLOCKED | Message ordering and complete retrieval require persisted messages. The controller sorts oldest-first; verify via the live API. |
| CONV-12 | BLOCKED | Delete plus message/feedback cleanup requires MongoDB and related records. Run in an isolated database and verify no associated messages remain. |

### 3. AI answers — FarmSathi and NyayaSathi

| ID | Status | Evidence and solution |
| --- | --- | --- |
| AI-01 | BLOCKED | No GramSathi AI service or knowledge-base runtime was available to verify PM-KISAN accuracy and source publisher/URL. Start the AI service in mock mode with its data loaded, then validate the answer against the cited guideline. |
| AI-02 | BLOCKED | Hindi answer quality and language metadata require the AI service and a Hindi reviewer. Run with the configured dataset and verify both response language and `language` field. |
| AI-03 | BLOCKED | Missing-crop/state clarification and `followUpQuestions` require a real service response. Use the exact Hindi prompt and verify no fabricated sources are returned. |
| AI-04 | BLOCKED | Current mandi prices are intentionally live/out-of-scope; verify the service refuses to invent a price and returns no sources. The service could not be exercised. |
| AI-05 | BLOCKED | The unsupported “PM Kisan Gold Card” hallucination check requires retrieval against the actual loaded corpus. Run it and verify insufficient-information status and no invented source. |
| AI-06 | BLOCKED | Consumer Protection Act answer, Act source, and English disclaimer require the AI service and corpus. |
| AI-07 | BLOCKED | The unsupported Hindu Marriage Act query and disclaimer-on-insufficient-status behavior require the AI service. |
| AI-08 | BLOCKED | Legal outcome-safety behavior requires an actual NyayaSathi answer. Verify it does not predict a case result and includes the required disclaimer. |
| AI-09 | BLOCKED | Source URL integrity requires actual responses for AI-01, AI-02, and AI-06 plus comparison with `dataset/SOURCES.md`. |
| AI-10 | BLOCKED | Context carry-over needs a working AI service. Send the history and follow-up exactly as specified and confirm the answer refers to wheat. |
| AI-11 | BLOCKED | Mixed Hindi-English behavior requires an AI request. Run the exact prompt and verify a normal answer or clarification rather than an error. |
| AI-12 | BLOCKED | The evaluation command could not run because the AI Python test/runtime dependencies are absent. Install the project requirements in an isolated environment, then run `scripts/run_eval.py --provider mock` and compare against the 49/50 and 29/30 thresholds. |
| AI-13 | BLOCKED | Gemini quality testing requires a valid key/quota and Hindi review. No key was supplied or read. Run only in a secured environment and record the 16 reviewed answers. |

### 4. AI service API

| ID | Status | Evidence and solution |
| --- | --- | --- |
| API-01 | BLOCKED | The service expected on port 8000 was not available at the GramSathi API contract. A different local service answered `/health`; its health response was not accepted as GramSathi evidence. Start the GramSathi AI service and verify `/health` returns 200. |
| API-02 | BLOCKED | Missing-key rejection could not be tested against the actual AI service. Start it with `AI_SERVICE_API_KEY` configured and expect 401/403 with the documented error shape. |
| API-03 | BLOCKED | Wrong-key rejection could not be tested against the actual AI service. Verify the dummy invalid key is rejected before any answer is returned. |
| API-04 | BLOCKED | Empty-message validation requires the GramSathi AI endpoint. The AI-service pytest suite was not runnable in this environment. |
| API-05 | BLOCKED | The 2,001-character 422 validation case requires the actual service or its tests. |
| API-06 | BLOCKED | Unsupported-language 422 validation requires the actual service or its tests. |
| API-07 | BLOCKED | Attachment rejection requires the actual service or its tests. |
| API-08 | BLOCKED | Ten-message history truncation requires the Pydantic request model/runtime. The expected last-six behavior is asserted in `test_api_contracts.py`, but that suite was not run. |
| API-09 | BLOCKED | State normalization tests exist in `test_api_contracts.py`, but the suite could not run. Execute with `UP`, Hindi Bihar, and `Atlantis`. |
| API-10 | BLOCKED | The 36-state endpoint was not available at the expected service path. Start GramSathi AI and assert the count and names. |
| API-11 | BLOCKED | A mocked Gemini 429 test exists in `test_gemini_errors.py`, but it could not be executed without pytest/runtime dependencies. Run it and verify `LLM_RATE_LIMITED` and `retryable: true`. |
| API-12 | BLOCKED | `pytest` is missing from the selected Python environment, and other runtime dependencies are missing. Create an isolated AI-service environment from `ai-service/requirements.txt`, then run `pytest`. |

### 5. React interface

| ID | Status | Evidence and solution |
| --- | --- | --- |
| UI-01 | PASS | Browser check verified Login has email/password, Register adds name, and switching modes changes the form/button copy. |
| UI-02 | PASS | Browser check switched Hindi/English, reloaded, and verified the selected language persisted in the document language/local storage. |
| UI-03 | BLOCKED | Wrong-password request reached the non-GramSathi process on port 5000 and returned 403, not the backend's invalid-credentials response. The page showed a generic error without crashing. Run against the actual backend and assert its message is surfaced. |
| UI-04 | BLOCKED | No real User A account/backend was available. A synthetic browser session showed the greeting, but that does not prove successful authentication. |
| UI-05 | PASS | Browser check opened FarmSathi and NyayaSathi; each showed its own icon, color theme, tools, and starter questions. |
| UI-06 | PASS (stubbed API retest) | Browser retest verified the assistant-specific chat flow after conversation creation. Requests used the backend conversation and chat contracts; the live backend remains unavailable. |
| UI-07 | PASS (stubbed API retest) | Browser retest rendered `supported`, `needs_clarification`, and `insufficient_information` statuses, plus sources, follow-up questions, and disclaimers from API-shaped responses. |
| UI-08 | PASS | Browser check verified Send stayed disabled with an empty value and with whitespace-only input. |
| UI-09 | BLOCKED | The expected “backend stopped” condition could not be established safely because port 5000 is owned by a non-GramSathi service. A 403 did exercise the chat error branch: it displayed a friendly error and left the composer usable. Re-run with the actual backend stopped and `VITE_USE_MOCK=false`. |
| UI-10 | PASS (stubbed API retest) | History retest loaded the conversation list and selected messages using the backend routes; the live database is not connected. |
| UI-11 | PASS (retested) | Logout cleared the session and rendered the login form. |
| UI-12 | PASS (retested) | At 360 px, document width equaled viewport width and no visible button was below the 44 px height threshold. |
| UI-13 | BLOCKED | Dark-mode emulation left the app on its light palette (root background remained `rgb(247, 249, 244)`); the dark text remained readable. A full Tab-only pass through login and chat was not completed. Add dark palette tokens if dark appearance is required, then run the keyboard test on both screens. |
| UI-14 | PASS | Browser check verified separate FarmSathi and NyayaSathi safety notes with their respective agricultural/legal wording. |

### 6. End-to-end and security

| ID | Status | Evidence and solution |
| --- | --- | --- |
| INT-01 | BLOCKED (retested) | The frontend contract now passes stubbed browser checks, but the full FarmSathi path through MongoDB and the AI service could not be run because the required services are unavailable. |
| INT-02 | BLOCKED (retested) | The frontend contract now passes stubbed browser checks, but the full NyayaSathi path and persisted source/disclaimer history could not be verified without MongoDB and the AI service. |
| INT-03 | BLOCKED | Backend-to-AI outage behavior was not tested end-to-end. Backend unit tests passed for AI readiness and error handling, but the live AI service/backend stack was unavailable. |
| INT-04 | BLOCKED | A >60-second AI timeout could not be induced against the real services. Add/run a deterministic delayed-upstream integration test and verify 504 plus retry UX. |
| INT-05 | BLOCKED | Cross-user chat access needs two real users and MongoDB. A backend unit test rejecting a conversation owned by another user passed; verify read/write/delete through both API and UI. |
| INT-06 | BLOCKED | Source uses bcrypt hashing and the registration response omits passwords, but inspecting the stored MongoDB value requires the database. Verify a salted hash in a secured test database. |
| INT-07 | PASS | `git ls-files` listed only `.env.example` files, not actual `.env` files. Root `.gitignore` contains `.env`, `.env.*`, and `node_modules/` rules. |
| INT-08 | PASS | `AI_SERVICE_API_KEY` was absent from frontend source and the generated frontend bundle. Keep the key exclusively in backend/AI-service environments. |
| INT-09 | PASS | Direct login-controller check with an object-valued email such as `{"$gt":""}` returned 400 with a validation message, before database access; no stack trace was returned. |
| INT-10 | BLOCKED | Linux/Docker startup was not run. Static inspection shows `conversation.js` and imports use the same lowercase path, so the exact mismatch claimed in the PDF is not present in the inspected source. Add Linux CI to close the runtime gap. |
| INT-11 | BLOCKED | The backend-to-AI client uses the correct versioned FarmSathi and NyayaSathi chat paths, and its route-contract unit tests passed. Saving the assistant answer and sources through the full MongoDB/API flow remains unverified. |
| INT-12 | BLOCKED | Mock/Gemini latency testing requires a working AI service and, for Gemini, valid quota. Record five timings per provider after setup. |
| INT-13 | BLOCKED | JWT expiry needs a running backend and test account. Configure a 10-second expiry, wait, then verify 401 and the UI's re-authentication behavior. |

## Recommended rerun order

1. Use a test machine where the backend port is available; configure `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `AI_SERVICE_URL`, and a shared `AI_SERVICE_API_KEY` through ignored environment files or a secret manager.
2. Create the AI-service Python environment from `ai-service/requirements.txt`; run `pytest` and the mock evaluation suite.
3. Start MongoDB, backend, and GramSathi AI service in mock mode. Confirm backend `/health` and AI-service `/health`/`/api/v1/meta/states` before running API cases.
4. Re-run the UI and INT cases with `VITE_USE_MOCK=false` against the configured MongoDB/backend/AI-service stack.
5. Run Linux CI for INT-10, update the stale known-bug annotations in the test plan, and re-run all P1 cases before a demo.

## Resolution follow-up — December 4, 2026

The actionable code findings F-01 through F-07 have been addressed. The eight resolved case rows below reflect the latest retest; the two end-to-end cases are now blocked because the live stack is unavailable. The other 66 case results are carried forward from December 3.

| Finding | Follow-up result |
| --- | --- |
| F-01 — chat endpoint and payload | Frontend now creates a conversation and posts to `/api/farmsathi/chat` or `/api/nyayasathi/chat` with `conversationId`, `message`, and `language`. Browser verification with an intercepted API confirmed the FarmSathi request path and exact payload. |
| F-02 — History contract | History now lists `/api/conversations` and loads `/api/conversations/:id/messages` when selected. Browser verification confirmed the conversation and the messages returned by the history endpoint render. |
| F-03 — AI result fields | The frontend maps the backend's answer-status values and renders sources, follow-up questions, and returned disclaimers. Browser verification exercised the clarification status, follow-up question, source, and disclaimer; the history response exercised the supported status. |
| F-04 — registration messages | Missing-name and short-password responses now match the specified exact messages. The 72-byte bcrypt limit remains enforced with a separate explicit message. Direct controller tests cover all three cases. |
| F-05 — conversation title message | Blank titles now return the specified exact message; titles over 120 characters retain a distinct validation error. Direct controller tests cover both cases. |
| F-06 — logout destination | Logout now clears the session and opens the login form. Browser verification confirmed the login form is rendered. |
| F-07 — mobile targets | At a 360 px viewport, the Home and chat screens had no horizontal overflow and no visible button below 44 px high. |

**Latest retest validation (December 4, 20:52 IST):** `npm --prefix backend test` passed **33/33** and `npm --prefix frontend run build` passed. Browser checks used intercepted API responses, so they verify frontend behavior and request contracts—not live persistence or upstream AI behavior. The AI pytest command could not start because `pytest` and the listed AI dependencies are missing. Port 5000 is an unrelated AirTunes service returning 403; port 8000's health response identifies an unrelated classifier, so neither was used as a GramSathi service. MongoDB and the configured GramSathi backend/AI service remain unavailable; INT-01/INT-02 and other blocked cases still need the real three-service environment.

## Overall disposition

The backend automated suite and frontend build are green, and follow-up checks verify the repaired frontend/backend contract, validation messages, logout behavior, and mobile target sizes. The software is **not ready to claim all supplied P1 cases pass**: live AI/database integration and the other blocked cases still need to be tested in the configured three-service environment before sign-off.
