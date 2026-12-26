# TASK-03 — Job Resilience, Startup Stale-Job Reaper & Pluggable 768-d Embedding Service

## 1. Task ID and title

`TASK-03` — Job Resilience, Startup Stale-Job Reaper & Pluggable 768-d Embedding Service (`REV-106`, `REV-110`, `REV-113`)

## 2. Objective and expected outcome

Eliminate permanent `PROCESSING`/`GENERATING` zombie lockups after crashes/restarts without introducing Redis or external queues, protect local CPU RAM with bounded ingestion concurrency, skip wasteful PYQ embeddings, verify SHA-256 checksums when supplied, publish `resources.active_processing_run_id`, and introduce a unified 768-d embedding service keeping local Ollama `nomic-embed-text:latest` as default while allowing opt-in `EMBEDDING_PROVIDER=gemini` (`gemini-embedding-001`, 768-d) for cloud deployments.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-01`, `TASK-02`.
- **Parallel-safe:** Yes (with `TASK-07`).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/api/src/config/env.ts`
- **Create:** `apps/api/src/services/embedding-service.ts`
- **Create:** `apps/api/src/services/job-runtime.ts`
- **Modify:** `apps/api/src/ai/providers/ollama-provider.ts`
- **Modify:** `apps/api/src/services/resource-processor.ts`
- **Modify:** `apps/api/src/routes/resources/processing.ts`
- **Modify:** `apps/api/src/server.ts`
- **Create:** `apps/api/test/embedding-and-jobs.test.ts`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Env hardening (`apps/api/src/config/env.ts`):**
  - Preprocess empty string `""` → `undefined` for `OLLAMA_BASE_URL` and `API_PORT` so blank Render dashboard variables never crash startup with `ZodError`.
  - Add:
    - `EMBEDDING_PROVIDER: z.enum(['ollama', 'gemini']).default('ollama')`
    - `GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001')`
    - `OLLAMA_AUTH_TOKEN: optionalString`
    - `STALE_JOB_TIMEOUT_MINUTES: z.coerce.number().int().positive().default(45)`
- **Embedding service contract (`apps/api/src/services/embedding-service.ts`):**
  - `export const EXPECTED_EMBEDDING_DIMENSION = 768;`
  - `export async function embedText(text: string, options?: { signal?: AbortSignal }): Promise<number[] | null>;`
  - `export async function runEmbeddingPreflight(): Promise<{ dimension: number; model: string; provider: 'ollama' | 'gemini'; success: boolean }>;`
  - When `env.EMBEDDING_PROVIDER === 'gemini'`, call `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_EMBEDDING_MODEL}:embedContent` with header `x-goog-api-key: env.GEMINI_API_KEY` and body `{ content: { parts: [{ text }] }, outputDimensionality: 768 }`; verify returned vector length === `768`.
  - When `env.EMBEDDING_PROVIDER === 'ollama'` (default), use `OllamaProvider.embed()` with optional `Authorization: Bearer ${env.OLLAMA_AUTH_TOKEN}` header if configured.
- **Job runtime (`apps/api/src/services/job-runtime.ts`):**
  - `AsyncSemaphore` enforcing max 1 concurrent ingestion per `projectId` and max 2 concurrent ingestions globally when `env.EMBEDDING_PROVIDER === 'ollama'` (max 4 when `'gemini'`).
  - `shutdownController`: `AbortController` aborted on `SIGTERM`/`SIGINT` so running jobs mark themselves `FAILED` (`error_message: 'Server restarted during execution.'`) instead of hanging forever.
  - `recoverStaleJobs(adminClient)`: marks `resource_processing_runs` in `('PENDING','RUNNING')` older than `STALE_JOB_TIMEOUT_MINUTES` as `'FAILED'` and resets matching `resources.status = 'FAILED'` (if `archived_at IS NULL`); marks `generation_runs` in `('QUEUED','PLANNING','RETRIEVING','GENERATING','VALIDATING','REGENERATING')` older than `STALE_JOB_TIMEOUT_MINUTES` as `'NEEDS_REVIEW'` if `accepted_count > 0` else `'FAILED'`.

## 6. Step-by-step implementation instructions

1. Update `apps/api/src/config/env.ts` with blank-string preprocessing and the 4 new env vars.
2. Update `apps/api/src/ai/providers/ollama-provider.ts`: attach `Authorization: Bearer ${env.OLLAMA_AUTH_TOKEN}` when `env.OLLAMA_AUTH_TOKEN` is set, and accept `signal?: AbortSignal` on `embed()`.
3. Create `apps/api/src/services/embedding-service.ts` implementing `embedText` and `runEmbeddingPreflight` (Ollama default + opt-in Gemini 768-d; zero fallback across providers unless explicitly configured).
4. Create `apps/api/src/services/job-runtime.ts` implementing `AsyncSemaphore`, `registerShutdownHandlers`, `getShutdownSignal`, and `recoverStaleJobs`.
5. Update `apps/api/src/services/resource-processor.ts`:
   - Fetch `resource_kind` and `checksum_sha256` alongside file metadata.
   - If `checksum_sha256` is present on the resource row, compute SHA-256 of downloaded `buffer` via `node:crypto` and throw explicit integrity mismatch error if different.
   - Skip `runEmbeddingPreflight()` and chunk embedding when `resource_kind === 'PYQ'` (store `embedding: null`, `metadata.embeddings_skipped = 'pyq'`).
   - For non-PYQ resources, call `runEmbeddingPreflight()` and `embedText()` with up to **2 retries** (500ms / 1500ms backoff) on transient timeout/null per chunk.
   - After persisting all new chunks, update `resources.active_processing_run_id = runId` and `status = 'READY'` **only** with `.eq('project_id', projectId).is('archived_at', null)` so archiving mid-run is never overwritten!
   - Guard stale-run `FAILED` update in `catch` with `.eq('project_id', projectId).is('archived_at', null)`.
6. Update `apps/api/src/routes/resources/processing.ts`:
   - `GET /:resourceId/status`: paginate `resource_chunks` query (`.range(0, 9999)` or loop) filtered to `active_processing_run_id` when set.
   - `POST /:resourceId/process` & `/reprocess`: block `'UPLOADING'` resources with `409 CONFLICT`; if `resource_processing_runs.insert()` fails after locking `resources.status = 'PROCESSING'`, roll `resources.status` back to its prior status; dispatch via `job-runtime.ts` semaphore; return **`202 Accepted`**.
   - `POST /:resourceId/archive`: return `409 CONFLICT` if `resource.status === 'PROCESSING'` (prompting user to wait for active processing to finish).
   - `POST /:resourceId/analyze-pyq`: verify `resource.resource_kind === 'PYQ'` (return `400 VALIDATION_ERROR` otherwise).
   - Remove env var name `SUPABASE_SERVICE_ROLE_KEY` from client-facing 500 response.
7. Update `apps/api/src/server.ts`: invoke `recoverStaleJobs()` safely on boot (only when service-role key is configured, logging errors without crashing dev boot) and register `SIGTERM`/`SIGINT` handlers to abort `shutdownController` and drain gracefully.

## 7. Edge cases, security constraints, and boundaries

- Do NOT introduce Redis, BullMQ, Kafka, or any external queue/worker process.
- Keep `EMBEDDING_PROVIDER` default `'ollama'` and `nomic-embed-text:latest`.
- Never log `OLLAMA_AUTH_TOKEN`, `GEMINI_API_KEY`, or `SUPABASE_SERVICE_ROLE_KEY`.
- Preserve `question_source_refs` historical chunks during reprocessing (do NOT delete cited prior chunks).

## 8. Exact tests and verification commands

- Create `apps/api/test/embedding-and-jobs.test.ts` testing:
  - Blank `OLLAMA_BASE_URL=""` and `API_PORT=""` fall back to defaults cleanly.
  - `embedText` with `EMBEDDING_PROVIDER=gemini` posts `outputDimensionality: 768` with `x-goog-api-key` header and rejects wrong-dimension vectors.
  - `AsyncSemaphore` serializes same-project jobs and respects global concurrency cap.
  - `recoverStaleJobs` marks stale `RUNNING`/`GENERATING` rows appropriately (`NEEDS_REVIEW` when `accepted_count > 0`, `FAILED` when `0`).
  - `processResourcePipeline` skips embedding on `PYQ` resources and rejects mismatched `checksum_sha256`.
- Run:
  - `corepack pnpm --filter @groundq/api test`
  - `corepack pnpm --filter @groundq/api typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- Blank dashboard env vars do not crash API boot.
- PYQ resources finish processing without touching Ollama/Gemini embeddings.
- Stale `PROCESSING` / `GENERATING` jobs are recovered cleanly by `recoverStaleJobs`.
- Archived resources are never flipped back to `READY` by finishing background workers.
- All API tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files created/modified, new env vars added, semaphore/reaper behavior, tests run and exact results.
