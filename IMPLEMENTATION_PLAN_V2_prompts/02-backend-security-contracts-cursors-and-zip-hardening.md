# TASK-02 — Backend Security, Model Allowlists, ZIP-Bomb Protection, Rate Limiting & Contract Reconciliation

## 1. Task ID and title

`TASK-02` — Backend Security, Model Allowlists, ZIP-Bomb Protection, Rate Limiting & Contract Reconciliation (`REV-106`, `REV-107`, `REV-108`, `REV-110`, `REV-112`, `REV-114`, `REV-115`)

## 2. Objective and expected outcome

Harden backend HTTP/input security (per-provider model allowlists closing Gemini URL injection, ZIP-bomb total/entry/async limits, magic-byte file verification, upload finalize state-machine lock, sliding-window rate limiting, security headers, `2mb` JSON limit), fix Page 2 cursor pagination (`offset: true` for Postgres `+00:00` timestamps), add `signal?: AbortSignal` to `GenerateOptions`, fix `server.keepAliveTimeout`, and reconcile drifted Zod schemas in `packages/contracts`.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** None.
- **Parallel-safe:** Yes (with `TASK-01`).

## 4. Exact files to inspect and create/modify

- **Modify:** `packages/contracts/src/common/index.ts`, `packages/contracts/src/resources/index.ts`, `packages/contracts/src/generation/index.ts`, `packages/contracts/src/topics/index.ts`, `packages/contracts/src/questions/index.ts`, `packages/contracts/src/validation/index.ts`, `packages/contracts/src/api/index.ts`
- **Create:** `apps/api/src/middleware/rate-limit.ts`
- **Modify:** `apps/api/src/lib/route-helpers.ts`, `apps/api/src/middleware/error-handler.ts`, `apps/api/src/middleware/require-auth.ts`, `apps/api/src/app.ts`, `apps/api/src/server.ts`
- **Modify:** `apps/api/src/ai/providers/ai-provider.ts`, `apps/api/src/ai/providers/gemini-provider.ts`, `apps/api/src/ai/providers/groq-provider.ts`, `apps/api/src/ai/providers/ollama-provider.ts`
- **Modify:** `apps/api/src/services/office-extractor.ts`, `apps/api/src/services/ingestion/extractors.ts`
- **Modify:** `apps/api/src/routes/resources/upload.ts`, `apps/api/src/routes/projects.ts`, `apps/api/src/routes/generation-runs.ts`, `apps/api/src/routes/questions/validation.ts`, `apps/api/src/routes/questions/queries.ts`
- **Modify / Add Tests:** `packages/contracts/test/contracts.test.ts`, `apps/api/test/security-hardening.test.ts`, `apps/api/test/office-extractor.test.ts`, `apps/api/test/hardening.test.ts`, `apps/api/test/projects.test.ts`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Datetime schema:** Export `isoDatetimeSchema = z.string().datetime({ offset: true })` from `packages/contracts/src/common/index.ts` and use it everywhere a Postgres `timestamptz` string is parsed (`decodeCursor`, `resourceSchema`, `blueprintSchema`, `presetSchema`, `topicSchema`, `generationRunSchema`, `pyqAnalysisPatternSchema`).
- **Model allowlists (`packages/contracts/src/common/index.ts`):**
  - `MODEL_PROVIDER_VALUES = ['ollama', 'gemini', 'groq'] as const`
  - `OLLAMA_MODEL_TAG_REGEX = /^[a-z0-9._-]+(?::[a-z0-9._-]+)?$/i`
  - `ALLOWED_GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash-lite', 'gemini-2.0-flash'] as const`
  - `ALLOWED_GROQ_MODELS = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen-2.5-32b'] as const`
  - `isAllowedModelForProvider(provider, model): boolean` (never permits `/`, `?`, `#`, `..`, whitespace).
- **`GenerateOptions` (`apps/api/src/ai/providers/ai-provider.ts`):** add `signal?: AbortSignal;`.
- **Upload MIME ↔ extension map:** `pdf` → `application/pdf`, `docx` → `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `pptx` → `application/vnd.openxmlformats-officedocument.presentationml.presentation`.
- **Keep existing uncommitted change** in `apps/api/src/server.ts` (`server.requestTimeout = 10 * 60 * 1000; server.headersTimeout = 65 * 1000;`) and add `server.keepAliveTimeout = 61 * 1000;`.

## 6. Step-by-step implementation instructions

1. **Contracts (`packages/contracts/src/**`):**
   - Add `isoDatetimeSchema`, `MODEL_PROVIDER_VALUES`, `OLLAMA_MODEL_TAG_REGEX`, `ALLOWED_GEMINI_MODELS`, `ALLOWED_GROQ_MODELS`, `isAllowedModelForProvider` to `common/index.ts` and re-export from `index.ts`.
   - Replace `.datetime()` with `isoDatetimeSchema` across all contract files.
   - `resources/index.ts`: tighten `uploadInitRequestSchema.mime_type` to `z.enum(supportedMimeTypes)`; add `.regex(/\.(pdf|pptx|docx)$/i)` to `finalizeResourceRequestSchema.original_filename`; add optional `avg_token_length`, `chunk_count`, `processing_runs` to `resourceStatusResponseSchema`.
   - `generation/index.ts`: change `model_provider` to `z.enum(MODEL_PROVIDER_VALUES)` in `regenerateQuestionSchema` and `bulkRegenerateQuestionsSchema`; add `superRefine` validating `model_name` via `isAllowedModelForProvider`; add bounds `.max(200)` on `bulkUpdateQuestionsStatusSchema.question_ids`, `.max(5000)` on `createQuestionVersionSchema.question_text`, `.max(8)` on `options`, `.max(20)` on `rubric_criteria`. Add optional `progress` and `status_counts` to `generationRunSchema`.
   - `topics/index.ts`: add `.max(500)` on `reorderTopicsRequestSchema.items`, validate `model_name` via `isAllowedModelForProvider`, allow `confidence_avg: z.number().min(0).max(1).nullable().optional()`.
   - `questions/index.ts` & `validation/index.ts`: reconcile `questionVersionSchema` (`version_number`, `question_text`, `model_answer`, `explanation`, `rubric_criteria`, `origin`, nested lookup objects) and `validationCheckSchema` (`result: z.enum(['PASS','WARNING','FAIL','NOT_APPLICABLE'])`, `reason`, `evidence`, `check_type`, `score`) with actual API/DB shapes.
2. **Route helpers, middleware & server:**
   - `route-helpers.ts`: update `decodeCursor` to `z.string().datetime({ offset: true })`.
   - Create `apps/api/src/middleware/rate-limit.ts`: zero-dependency in-memory sliding-window limiter (`createRateLimiter({ windowMs, max, keyFn })`) returning `429 TOO_MANY_REQUESTS` with `Retry-After` header and bounded `Map` cleanup (skip when `env.NODE_ENV === 'test'` unless explicitly enabled via option).
   - `app.ts`: call `app.disable('x-powered-by')`; add security headers middleware (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`); change `express.json({ limit: '2mb' })`; mount rate limiters on heavy route groups (generation/regen/topics-infer/analyze-pyq: e.g. 30 req/min; upload/process: 20 req/min; general API: 180 req/min); avoid logging full stack trace on expected CORS rejection.
   - `error-handler.ts`: clamp fallback `typedError.status` to `400..599` (else `500`); suppress raw stack logging for `403` CORS errors.
   - `require-auth.ts`: include `details: {}` in `401` and `503` envelopes.
   - `server.ts`: add `server.keepAliveTimeout = 61 * 1000;` (keep existing `requestTimeout` and `headersTimeout`).
3. **AI Providers (`apps/api/src/ai/providers/*`):**
   - `ai-provider.ts`: add `signal?: AbortSignal` on `GenerateOptions`.
   - `gemini-provider.ts`: reject any `model` not in `ALLOWED_GEMINI_MODELS` (prevents URL injection) before `fetch()`; combine `options.signal` with timeout controller; retry fallback models on transient network/5xx/timeout errors (never on 400/401/403 or caller abort); never log API key.
   - `groq-provider.ts`: reject any `model` not in `ALLOWED_GROQ_MODELS`; combine `options.signal` with timeout controller; retry fallback models on transient errors (never on 400/401/403 or caller abort).
   - `ollama-provider.ts`: reject any `model` failing `OLLAMA_MODEL_TAG_REGEX`; combine `options.signal` with stall & overall timeout controllers; only pass `num_thread: OPTIMAL_THREADS` when `this.baseUrl` hostname is `localhost` or `127.0.0.1` (avoid sending container CPU count to remote Ollama hosts).
4. **ZIP-bomb & magic-byte extraction hardening:**
   - `office-extractor.ts`: enforce `MAX_ZIP_ENTRIES = 1000` and `MAX_TOTAL_EXTRACTED_BYTES = 50 * 1024 * 1024` across the entire archive; only decompress XML entries needed for extraction (`word/document.xml`, `ppt/slides/slide*.xml`, `ppt/notesSlides/notesSlide*.xml`); provide async `inflateRaw` helper (or keep sync helper strictly capped if callers expect sync, checking `extractors.ts` first — update callers to `await` if converting to async).
   - `extractors.ts`: verify file magic bytes (`%PDF-` prefix in first 1024 bytes for `.pdf`; `PK\x03\x04` at offset 0 for `.docx`/`.pptx`), throwing clear validation error on spoofed files.
5. **Routes (`upload.ts`, `projects.ts`, `generation-runs.ts`, `validation.ts`, `queries.ts`):**
   - `upload.ts`: verify `mime_type` matches file extension on `/upload-init`; return `method: 'PUT'` for Supabase signed upload URLs; on finalize (`POST /`), require `.eq('status', 'UPLOADING')` (return `409 CONFLICT` if already `READY_TO_PROCESS`/`PROCESSING`/`READY`), reject mismatched extension/filename, verify real object `metadata?.size` from `.list()` matches within limit (<= 100 MB, > 0).
   - `projects.ts`: add explicit `.eq('owner_id', authUser.id)` on `GET /projects`; compute real `resource_count`, `topic_count`, `question_count` per returned project (single batched query per table, zero N+1); call `invalidatePyqCache(projectId)` inside `archiveProjectHandler`.
   - `generation-runs.ts`: in `GET /:runId/questions`, verify `runId` belongs to `projectId` (`404 NOT_FOUND` if missing); remove env var name `SUPABASE_SERVICE_ROLE_KEY` from client-facing 500 JSON message; support optional `request_id` idempotency lookup in `metadata.request_id` if provided.
   - `questions/validation.ts`: change synchronous `POST /:questionId/revalidate` status code from `202` to `200`.
   - `questions/queries.ts`: implement real `cursor` pagination (opaque base64url `{ sort_order, id }`) returning `meta: { has_more, next_cursor }` alongside `data` (backward-compatible).

## 7. Edge cases, security constraints, and boundaries

- Do NOT break existing `createApp()` callers or tests expecting `limit`/`cursor` defaults.
- Do NOT introduce `helmet`, `express-rate-limit`, Redis, or ORMs (stay zero-new-dependency).
- Do NOT change default AI provider away from `ollama` (`mistral:latest`).
- Do NOT touch `docs/` files or frontend files.

## 8. Exact tests and verification commands

- Add tests covering:
  - `decodeCursor` accepting `2026-12-26T13:49:41.123456+00:00` and rejecting garbage.
  - `GeminiProvider`/`GroqProvider`/`OllamaProvider` rejecting `../evil?key=x` model strings before calling `fetch`.
  - `office-extractor.ts` rejecting >1,000 entries and >50 MB cumulative XML while ignoring bloated non-XML media entries.
  - `extractors.ts` rejecting non-PDF bytes renamed `.pdf` and non-ZIP bytes renamed `.docx`.
  - `rate-limit.ts` returning `429` + `Retry-After` after threshold.
  - Contract schemas accepting Postgres `+00:00` timestamps and rejecting invalid `model_provider`.
- Run:
  - `corepack pnpm --filter @groundq/contracts test`
  - `corepack pnpm --filter @groundq/api test`
  - `corepack pnpm typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- All contract and API tests pass with exit code `0`.
- Page 2 cursor pagination accepts Postgres `+00:00` timestamps.
- Invalid/injected `model_name` returns `400 VALIDATION_ERROR` and never reaches external provider HTTP endpoints.
- ZIP-bomb archives and spoofed-extension binaries are rejected safely without freezing the event loop.
- `GET /projects` returns real `resource_count`, `topic_count`, and `question_count`.

## 10. Required completion note

Report: files created/modified, contract/security invariants enforced, exact commands and test counts, and any caller adjustments noted.
