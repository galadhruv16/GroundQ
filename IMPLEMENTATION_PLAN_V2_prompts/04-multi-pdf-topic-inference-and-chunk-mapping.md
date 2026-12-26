# TASK-04 — Multi-PDF Topic Inference, Scoped `resource_ids` & Vector Chunk-to-Topic Mapping

## 1. Task ID and title

`TASK-04` — Multi-PDF Topic Inference, Scoped `resource_ids` & Vector Chunk-to-Topic Mapping (`REV-105`, `REV-112`, `REV-113`)

## 2. Objective and expected outcome

Fix multi-PDF topic inference so uploading multiple PDFs of different subjects into one project gives every PDF fair representation, preserves document boundaries (`[Document: filename | Page X]`), avoids Ollama `num_ctx`/`num_predict` overflow, respects `resource_ids` without wiping unrelated PDFs' topics, replaces naive substring `.includes()` mapping with `pgvector` + word-boundary token scoring, emits real `confidence_avg`, and filters out archived/superseded/failed chunks everywhere.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-01`, `TASK-03`.
- **Parallel-safe:** Yes (with `TASK-05`, `TASK-08`, `TASK-10`, `TASK-12`).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/api/src/lib/route-helpers.ts` (add `fetchAllRows` pagination helper if not already added in `TASK-02`)
- **Modify:** `apps/api/src/lib/text-constants.ts` (add generic filler academic words to stopword helper for topic-chunk keyword tie-breaking only — do not strip legitimate domain terms)
- **Modify:** `apps/api/src/routes/topics.ts`
- **Modify:** `apps/api/src/services/topic-inferencer.ts`
- **Modify:** `apps/api/src/services/topics/extractive-fallback.ts`
- **Modify:** `apps/api/src/services/topics/persistence.ts`
- **Modify:** `apps/api/src/services/topic-service.ts`
- **Modify:** `apps/api/src/services/pyq-analyzer.ts`
- **Modify:** `apps/api/test/topics-inference.test.ts`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Paginated fetching (`fetchAllRows`):** Fetch in 1,000-row pages (`PAGE_SIZE = 1000`, `.range(offset, offset + PAGE_SIZE - 1)`) until a page returns `< PAGE_SIZE`, eliminating PostgREST's silent 1,000-row truncation.
- **`InferenceChunk` extension:** Add optional `resource_id?: string` and `resource_name?: string` (original filename) so prompts and extractive fallbacks know which PDF each chunk came from.
- **Per-PDF proportional sampling (replaces flat interleaved stride):**
  1. Group `validChunks` by `resource_id`.
  2. Sort each PDF's chunks by `(page_number ?? 0, chunk_index)`.
  3. Allocate `sampleLimit` across PDFs proportionally (min 2 chunks per PDF when budget allows, capped so total prompt context stays **<= ~20,000 chars / ~5,700 tokens** — comfortably inside Ollama `num_ctx: 8192`).
  4. Label every sampled excerpt `[Document: <filename> | Page <n> of <docMaxPage>]`.
- **LLM call settings in `topic-inferencer.ts`:** Pass `system` and `prompt` **separately** (never concatenated), `maxTokens: 2048`, and `timeoutMs: timeoutMs ?? (env.NODE_ENV === 'test' ? 50 : env.OLLAMA_TIMEOUT_MS)`.
- **Scoped archiving when `resource_ids` is passed:**
  - If `resource_ids` is empty/omitted: archive all active `INFERRED` topics in `projectId` (preserving `USER_DEFINED`/`IMPORTED`).
  - If `resource_ids` is non-empty: archive ONLY active `INFERRED` topics whose mapped `chunk_topics` belong **exclusively** to `resource_ids` (keep topics mapped to other PDFs intact!).
- **Chunk-to-topic mapping (`services/topics/persistence.ts`):**
  - Primary: embed each subtopic name+description via `embedText()` (`embedding-service.ts`) and query `match_resource_chunks` RPC scoped to `projectId` (`exclude_pyq: true`, `match_count: 30`), keeping chunks with similarity `>= 0.45` (storing actual cosine similarity as `chunk_topics.confidence`!).
  - Fallback (when embeddings unavailable/offline): **word-boundary** regex matching (`\b<term>\b`) against lowercase chunk text, excluding short/generic words (`system`, `data`, `model`, `method`, `process`, `analysis`, `design`, `using`, `based`), scoped to the PDF(s) matched by the module — never slicing across unrelated PDFs. Store computed overlap ratio (bounded `0.30..0.95`) instead of hardcoded `0.95`.
- **Real `confidence_avg` (`services/topic-service.ts`):** Compute real mean `confidence` from `chunk_topics` rows per subtopic and rolled-up parent module (`null` if 0 mappings), returned in `GET /topics`.

## 6. Step-by-step implementation instructions

1. Add `fetchAllRows` helper in `apps/api/src/lib/route-helpers.ts` (if absent).
2. Update `apps/api/src/routes/topics.ts`:
   - `GET /topics`: use `fetchAllRows` for `chunk_topics`; filter out chunks belonging to archived resources, `PYQ` resources, or superseded runs (`r.active_processing_run_id IS NOT NULL AND rc.processing_run_id <> r.active_processing_run_id`); pass real `confidence` values to `buildTopicTree`.
   - `POST /topics`: compute `sort_order = MAX(sort_order) + 1` (not `count + 1`).
   - `POST /topics/infer`: use `fetchAllRows` ordering by `('resource_id', ascending), ('page_number', ascending), ('chunk_index', ascending)`; join `resources!inner(id, original_filename, archived_at, resource_kind, active_processing_run_id)`; filter out `archived_at IS NOT NULL`, `resource_kind = 'PYQ'`, and superseded runs; attach `resource_name`; pass `resourceIds` into `persistInferredTopics`.
   - `GET /:topicId/evidence`: filter out archived/PYQ/superseded resource chunks; return `confidence: m.confidence != null ? Number(m.confidence) : null` (remove hardcoded `0.95`) and skip rows with missing `resource_id`.
3. Update `apps/api/src/services/topic-inferencer.ts`:
   - Implement proportional per-PDF sampling (`sampleChunksAcrossResources`) guaranteeing zero skipped PDFs on interleaved corpora.
   - Label chunks with `[Document: filename | Page X of Y]`, keep total excerpt chars `<= 18,000`, separate `system` vs `prompt`, pass `maxTokens: 2048` and `env.OLLAMA_TIMEOUT_MS`.
4. Update `apps/api/src/services/topics/extractive-fallback.ts`:
   - Group chunks by `resource_id` so fallback modules reflect each PDF cleanly rather than slicing interleaved arrays.
5. Update `apps/api/src/services/topics/persistence.ts`:
   - Implement scoped archiving when `targetResourceIds?.length > 0`.
   - Implement `pgvector` `match_resource_chunks` primary mapping + word-boundary fallback scoped to valid chunks (raise subtopic cap to `30` chunks, parent roll-up `50`).
   - Persist actual similarity/overlap confidence scores (never hardcoded `0.95`).
6. Update `apps/api/src/services/topic-service.ts`:
   - Extend `buildTopicTree` with `topicConfidences?: Record<string, number[]>` computing real `confidence_avg: number | null` for both subtopics and modules.
7. Update `apps/api/src/services/pyq-analyzer.ts`:
   - Filter `resource_chunks` by `active_processing_run_id` when set and use `fetchAllRows`; verify `resource_kind === 'PYQ'`; separate `system` vs `prompt` in AI call.

## 7. Edge cases, security constraints, and boundaries

- If a project has 20+ tiny PDFs and `sampleLimit` is smaller than `2 * pdfCount`, allocate at least 1 chunk per PDF up to `maxTotalChars` (still never silently skipping PDF #2/#3 on 2–10 PDFs).
- Preserve all `USER_DEFINED` and `IMPORTED` topics on re-inference without `23505` sibling name collisions.
- Do NOT touch frontend files or protected `docs/`.

## 8. Exact tests and verification commands

- Expand `apps/api/test/topics-inference.test.ts` testing:
  - 3 PDFs with identical `chunk_index` ranges (`0..109`) → every PDF appears in sampled prompt context (0% dropped).
  - Prompt length stays `<= 22,000` chars with `maxTokens: 2048` and separate `system` field.
  - `resource_ids: [pdf2]` archives only `pdf2`'s inferred topics and preserves `pdf1`'s inferred topics.
  - Word-boundary fallback prevents `'lock'` matching `'block'` and prevents generic `'system'` cross-PDF contamination.
  - `buildTopicTree` returns accurate `confidence_avg` (and `null` when unmapped).
  - `GET /topics/:topicId/evidence` excludes archived/superseded chunks and does not invent `0.95`.
- Run:
  - `corepack pnpm --filter @groundq/api test`
  - `corepack pnpm --filter @groundq/api typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- Zero skipped PDFs in multi-PDF sampling.
- Total topic-inference prompt fits inside Ollama `num_ctx: 8192` with `maxTokens: 2048`.
- `resource_ids` inference preserves other PDFs' topics.
- Real `confidence_avg` returned by `GET /topics`.
- All API tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files modified, sampling & mapping algorithm details, tests run and exact results.
