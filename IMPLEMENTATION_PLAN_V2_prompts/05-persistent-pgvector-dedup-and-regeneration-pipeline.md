# TASK-05 — Persistent 100% `pgvector` Question Deduplication & Hardened Regeneration Pipeline

## 1. Task ID and title

`TASK-05` — Persistent 100% `pgvector` Question Deduplication & Hardened Regeneration Pipeline (`REV-104`, `REV-111`, `REV-114`)

## 2. Objective and expected outcome

Replace the broken uncommitted 12-item embedding cap (`slice(-6) + top 6` in `duplicate-detector.ts`) with persistent 768-d `question_versions.embedding` vectors queried across 100% of the active project question bank via `match_project_questions`, include the regenerated question's own prior version (`curVer`) in both the LLM prompt and duplicate check, enable alternate-chunk retrieval on `instructorGuidance`/failure, propagate server-side `AbortSignal` from `response.on('close')`, use atomic `FOR UPDATE` RPCs, and pass `priorStems` to cloud batch generation.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-01`, `TASK-02`, `TASK-03`.
- **Parallel-safe:** Yes (with `TASK-04`, `TASK-08`, `TASK-10`, `TASK-12`).

## 4. Exact files to inspect and modify

- **Modify:** `apps/api/src/services/validation/duplicate-detector.ts`
- **Modify:** `apps/api/src/services/validation/persistence.ts`
- **Modify:** `apps/api/src/services/validation/types.ts`
- **Modify:** `apps/api/src/services/generation/synthesizer.ts`
- **Modify:** `apps/api/src/services/generation/regenerator.ts`
- **Modify:** `apps/api/src/services/generation/persistence.ts`
- **Modify:** `apps/api/src/services/question-generator.ts`
- **Modify:** `apps/api/src/routes/questions/mutations.ts`
- **Modify:** `apps/api/src/routes/questions/versions.ts`
- **Modify:** `apps/api/test/generation.test.ts`, `apps/api/test/question-validator.test.ts`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Keep from uncommitted working tree:** `regenSeed` rotation (`42 + nextVersionNumber * 997`) and Ollama preflight check in `regenerator.ts`.
- **Supersede uncommitted regression:** `duplicate-detector.ts:71-75` (`slice(-6) + top 6`) MUST be replaced so 100% of active project questions are compared via `match_project_questions` RPC when DB `client` + `projectId` + candidate embedding exist (with full in-memory comparison across all `priorItems` using cached embeddings when RPC is unavailable/in tests — never dropping older items to 6!).
- **Regeneration `curVer` invariant:**
  - In `regenerator.ts`, place `curVer.question_text` at the **END** of `priorStemsForPrompt` (since `synthesizer.ts` slices from the tail `.slice(-5)`).
  - Include `{ stem: curVer.question_text, versionId: curVer.id }` in `existingPriorItems` passed to `validateQuestionCandidate` so `v2` cannot be a near-copy of `v1` (`>= 0.82` rejected/retried).
  - Call `match_project_questions` with `exclude_question_id: null` during regeneration!
- **Alternate chunk retrieval on regeneration:** When `instructorGuidance?.trim()` is provided (and `chunkContent` may not cover the requested nuance), OR on a `GROUNDING`/`DUPLICATE` retry, query `match_resource_chunks` (`exclude_pyq: true`, `filter_topic_id: activeTopicId`, fallback `null`) using `embedText(instructorGuidance || activeTopicName)` to pick the best-matching non-archived, non-PYQ chunk (preferring a different chunk on retry). Raise local regen excerpt limit from `750` to `1000` chars (so guidance has adequate grounding context).
- **Server-side `AbortSignal`:** In `mutations.ts` (`POST /:questionId/regenerate` and `POST /bulk-regenerate`), create an `AbortController` aborted on `response.on('close', () => { if (!response.writableEnded) controller.abort(); })`, pass `signal` through `regenerateQuestionInPlace` → `synthesizeQuestionItem` → `AIProvider.generate`, and check `if (signal?.aborted) throw new HttpError(499, 'CLIENT_CLOSED', 'Request cancelled by client.');` strictly **before** any DB insert!
- **Atomic versioning & sort order RPCs:**
  - `next_question_version_number(p_question_id)` in `regenerator.ts` and `versions.ts` (falling back to `MAX(version_number)+1` query if RPC missing in mock).
  - `allocate_next_question_sort_order(p_project_id, p_count)` in `question-generator.ts` (replacing racy `SELECT MAX(sort_order)`).
- **`system` / `prompt` separation:** Pass `system: promptSystem` and `prompt: promptUser` separately in both `synthesizeQuestionItem` and `synthesizeQuestionBatch` (never concatenate untrusted PDF chunks or `instructorGuidance` inside the system instruction block). Move `instructorGuidance` into `promptUser` wrapped in clear `<instructor_guidance>...</instructor_guidance>` tags as subordinate direction (cannot override JSON schema or grounding rules).

## 6. Step-by-step implementation instructions

1. `validation/types.ts`: add optional `candidateEmbedding?: number[] | null` on `QuestionValidationSummary` and `client?: SupabaseClient; projectId?: string; excludeQuestionId?: string | null;` options on `DuplicateEvaluationResult`/validator params.
2. `validation/duplicate-detector.ts`:
   - Use `embedText()` from `embedding-service.ts` (overridable via `embedFn` in tests).
   - If `candidateEmbedding && client && projectId`, call `client.rpc('match_project_questions', { match_project_id: projectId, query_embedding: JSON.stringify(candidateEmbedding), match_count: 5, exclude_question_id: excludeQuestionId ?? null })` and merge RPC hits with in-run `priorItems` (checking 100% of the DB bank in <5ms + all in-run candidates).
   - Otherwise (no RPC / test mode), compare against **ALL** `priorItems` using cached embeddings + lexical Jaccard (do NOT truncate to `slice(-6)`!).
   - Persist `candidateEmbedding` onto `questionValidationSummary`.
3. `validation/persistence.ts`:
   - Use `.upsert(..., { onConflict: 'question_version_id,matched_question_version_id' })` for `duplicate_matches` (no duplicate audit rows on revalidate).
   - If `summary.candidateEmbedding` is present, update `question_versions.embedding` on `questionVersionId`.
4. `services/generation/synthesizer.ts`:
   - Accept `signal?: AbortSignal` on `SynthesizeParams` and batch params, forwarding to `aiProvider.generate`.
   - Separate `system: promptSystem` and `prompt: promptUser` in both `synthesizeQuestionItem` and `synthesizeQuestionBatch`.
   - Add `priorStems?: string[]` to `synthesizeQuestionBatch` so cloud `BATCH_SIZE = 3` generation sees existing stems.
   - Move `instructorGuidance` to `promptUser` fenced in `<instructor_guidance>...</instructor_guidance>`.
   - Increase `priorStems` tail window to `.slice(-5)` on local and `.slice(-10)` on cloud (concise 100-char snippets).
5. `services/generation/regenerator.ts`:
   - Pre-check `GEMINI_API_KEY` / `GROQ_API_KEY` up front and throw `HttpError(400, 'CONFIGURATION_ERROR', ...)` with clean message (no env leak).
   - Verify previously cited chunk's resource is non-archived and non-PYQ; otherwise resolve a fresh active non-PYQ chunk.
   - Put `curVer.question_text` **last** in `priorStemsForPrompt`, include `{ stem: curVer.question_text, versionId: curVer.id }` in `existingPriorItems`.
   - Support `instructorGuidance` semantic chunk lookup + alternate-chunk switching on retry; raise local excerpt to `1000` chars.
   - Forward `signal?: AbortSignal` and abort before DB writes if `signal.aborted`.
   - Obtain `nextVersionNumber` via `next_question_version_number` RPC (fallback `MAX` query).
   - Catch Postgres `23505` on `question_versions` insert as retry/clean `HttpError(409, 'CONFLICT', ...)`.
6. `services/generation/persistence.ts` & `question-generator.ts`:
   - Persist `question_versions.embedding` when saving generated questions.
   - Use `allocate_next_question_sort_order` RPC in `executeGenerationRun`.
   - Paginate prior project questions via `fetchAllRows` and batch `.in('id', chunkOf200)` (fixing `414 URI Too Long` at >250 questions).
   - Pass `priorStems` into `synthesizeQuestionBatch`.
7. `routes/questions/mutations.ts` & `versions.ts`:
   - Wire `response.on('close')` `AbortController` into `/regenerate` and `/bulk-regenerate`.
   - In `POST /bulk-regenerate`, convert non-`HttpError` failures (provider errors, timeouts) into structured `HttpError` (502/503/504) instead of leaking to generic `"Internal server error"`; include `completed_ids` in error `details` if some items succeeded before a failure.
   - In `POST /:questionId/versions`, use `next_question_version_number` RPC and wrap option/ref errors cleanly (log/cleanup orphaned version row on child insert failure if RPC isn't transactional).

## 7. Edge cases, security constraints, and boundaries

- Keep `question_versions` immutable (always insert `version_number + 1`, never overwrite prior version text).
- Keep `ACCEPTED` lock returning `400 QUESTION_LOCKED`.
- Ensure `evaluateSemanticDuplicate` still works cleanly in offline unit tests without Postgres RPC or Ollama running.
- Do NOT touch frontend files or protected `docs/`.

## 8. Exact tests and verification commands

- Update/add tests in `apps/api/test/generation.test.ts` and `apps/api/test/question-validator.test.ts`:
  - Duplicate detector catches paraphrase of item #0 in a 30-item bank (both RPC path and in-memory fallback).
  - `regenerateQuestionInPlace` places `curVer.question_text` inside the prompt sent to LLM even with 10 other questions, includes `curVer` in dedup validation (rejecting near-identical `v2`), retrieves alternate chunk when `instructorGuidance` is set, aborts cleanly without writing to DB when `signal` fires, and throws `400 CONFIGURATION_ERROR` on missing cloud API key.
  - `synthesizeQuestionBatch` receives `priorStems` and passes `system` separately from `prompt`.
- Run:
  - `corepack pnpm --filter @groundq/api test`
  - `corepack pnpm --filter @groundq/api typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- Zero 12-item dedup cap anywhere in codebase.
- Regenerated questions are checked against their own prior version AND the entire active project bank.
- Cancelled regeneration aborts provider fetch and writes zero DB rows.
- All API tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files modified, RPC/embedding persistence details, abort behavior, tests run and exact results.
