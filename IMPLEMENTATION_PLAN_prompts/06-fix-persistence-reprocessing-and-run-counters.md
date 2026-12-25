# TASK-06 — Fix Persistence Atomicity, Safe Reprocessing & Run Counter Semantics

## 1. Task ID and title

`TASK-06` — Fix Persistence Atomicity, Safe Reprocessing & Run Counter Semantics (`REV-009`, `REV-013`, `REV-014`, `REV-018`)

## 2. Objective and expected outcome

Prevent resource reprocessing from cascading deletes into `question_source_refs` and destroying historical citations, make the `PROCESSING` state transition atomic against concurrent double-clicks, eliminate the temporary optionless-MCQ window when setting `current_version_id`, stop inserting `NOT_DUPLICATE` rows into `duplicate_matches`, order nested `validation_runs` newest-first, and fix `updateRunCounters` semantics so curating questions never clobbers generation completion counts.

## 3. Prerequisites and dependency order

- **Prerequisites:** `TASK-01` (safe Storage keys) and `TASK-05` (updated `chunk-selector.ts` & generator) must be completed first.
- **Parallel-safe:** No (touches `chunk-selector.ts`, `resource-processor.ts`, and `persistence.ts`).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/api/src/services/resource-processor.ts`
- **Modify:** `apps/api/src/services/generation/chunk-selector.ts`
- **Modify:** `apps/api/src/services/generation/persistence.ts`
- **Modify:** `apps/api/src/services/validation/persistence.ts`
- **Modify:** `apps/api/src/routes/resources/processing.ts`
- **Modify:** `apps/api/src/routes/questions/queries.ts`
- **Modify:** `apps/api/src/routes/generation-runs.ts`
- **Modify:** `apps/api/test/ollama-resilience.test.ts` (or create `apps/api/test/persistence-safety.test.ts`)

## 5. Existing symbols, contracts, and final design decisions

- **Safe resource reprocessing (`resource-processor.ts` + `chunk-selector.ts`):**
  - Do NOT blindly run `DELETE FROM resource_chunks WHERE resource_id = $1` before inserting new chunks.
  - Step 1: Insert new chunks under the new `processing_run_id = runId` in 50-row batches.
  - Step 2: Query prior chunks for `resource_id` where `processing_run_id !== runId`. Query `question_source_refs` to find which of those old `chunk_id`s are cited by existing questions.
  - Step 3: Delete ONLY the unreferenced old chunks (in batches of 200 IDs), leaving any chunk cited by `question_source_refs` completely intact!
  - Step 4: Update `fetchStudyChunks` in `chunk-selector.ts` to look up the latest `READY` `processing_run_id` per study resource from `resource_processing_runs`, and filter `resource_chunks` to those active `processing_run_id`s so superseded cited chunks are never used for _new_ generations while historical citations remain valid.
- **Atomic `PROCESSING` guard (`routes/resources/processing.ts`):**
  - Replace the separate `if (resource.status === 'PROCESSING')` check + unconditional update with an atomic conditional update:
    ```ts
    const { data: updatedResource, error: updateError } = await client
      .from('resources')
      .update({ status: 'PROCESSING' })
      .eq('id', resourceId)
      .eq('project_id', projectId)
      .neq('status', 'PROCESSING')
      .is('archived_at', null)
      .select(RESOURCE_FIELDS)
      .maybeSingle();
    ```
  - If `!updatedResource` (and no error), return `409 CONFLICT`.
- **Version pointer ordering (`services/generation/persistence.ts`):**
  - In `persistGeneratedQuestion`, insert `question_options`, `question_source_refs`, and `persistValidationOutcome` **before** updating `questions.current_version_id = versionId`. That way no concurrent reader polling `/questions` ever observes an MCQ with zero options.
- **`duplicate_matches` hygiene (`services/validation/persistence.ts`):**
  - Insert into `duplicate_matches` **only** when `summary.duplicate.decision === 'DUPLICATE' || summary.duplicate.decision === 'REVIEW'` (skip `NOT_DUPLICATE`).
- **Ordered `validation_runs` (`routes/questions/queries.ts`):**
  - In `QUESTION_DETAIL_SELECT` / `QUESTION_VERSION_FIELDS`, order nested `validation_runs` descending by `created_at` (PostgREST `.order('created_at', { foreignTable: 'current_version.validation_runs', ascending: false })` or sort cleanly in memory before returning `data`). Sorting deterministically in a tiny helper before `response.json` guarantees newest-first ordering even across PostgREST version differences.
- **Run counter semantics (`services/generation/persistence.ts` & `routes/generation-runs.ts`):**
  - In `updateRunCounters(client, runId)`:
    - Query total non-archived questions belonging to `runId` (`generatedCount`), plus `requested_count` from `generation_runs`.
    - Do NOT overwrite `accepted_count` with `status === 'ACCEPTED'` (which broke the `5/5` generated badge). Keep `accepted_count = generatedCount` and `review_count = Math.max(0, requested_count - generatedCount)` consistent with `question-generator.ts`.
    - In `GET /generation-runs/:runId` (`routes/generation-runs.ts`), also return `status_counts: { accepted, available, flagged, rejected }` inside the response data object so callers can display curation progress separately from generation progress.

## 6. Step-by-step implementation instructions

1. Update `apps/api/src/services/resource-processor.ts` to insert new chunks first, identify cited old chunks via `question_source_refs`, and delete only unreferenced prior chunks.
2. Update `fetchStudyChunks` in `apps/api/src/services/generation/chunk-selector.ts` to filter chunks to each study resource's latest `READY` `processing_run_id`.
3. Update `handleProcess` in `apps/api/src/routes/resources/processing.ts` to use an atomic `.neq('status', 'PROCESSING')` update returning `409 CONFLICT` if zero rows updated.
4. Update `persistGeneratedQuestion` in `apps/api/src/services/generation/persistence.ts` to move the `questions.current_version_id` update to AFTER options, source ref, and validation inserts.
5. Update `updateRunCounters` in `apps/api/src/services/generation/persistence.ts` and add `status_counts` to `GET /:runId` in `apps/api/src/routes/generation-runs.ts`.
6. Update `persistValidationOutcome` in `apps/api/src/services/validation/persistence.ts` to skip `NOT_DUPLICATE` rows.
7. Sort embedded `validation_runs` descending by `created_at` before returning from `apps/api/src/routes/questions/queries.ts`.
8. Add targeted unit tests in `apps/api/test/persistence-safety.test.ts` verifying:
   - `persistValidationOutcome` skips `duplicate_matches` insert when `decision === 'NOT_DUPLICATE'`, and inserts when `'REVIEW'` or `'DUPLICATE'`.
   - `persistGeneratedQuestion` calls `questions.update({ current_version_id })` strictly AFTER `question_options.insert`.
   - `updateRunCounters` preserves generation completion count (`accepted_count = total non-archived generated`).

## 7. Edge cases, security constraints, and boundaries

- Do not modify existing SQL migrations.
- Keep `project_id` filtering on every query.
- Ensure if chunk insertion fails during reprocess, prior chunks remain completely intact (never deleted!).
- Do not touch `apps/web/` or `docs/`.

## 8. Exact tests and verification commands

Run from `D:\QuestionGeneration`:

- `corepack pnpm --filter @groundq/api test`
- `corepack pnpm --filter @groundq/api typecheck`
- `corepack pnpm lint`

## 9. Acceptance criteria

- Reprocessing inserts new chunks before touching old chunks and never deletes chunks cited by `question_source_refs`.
- `current_version_id` is set only after `question_options` are persisted.
- `NOT_DUPLICATE` validation outcomes produce zero `duplicate_matches` rows.
- Concurrent `POST /process` requests return `409 CONFLICT` atomically.
- `updateRunCounters` keeps `accepted_count` consistent with `question-generator.ts`.
- All API tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Append a `TASK-06` section to `IMPLEMENTATION_REPORT.md` with files created/modified, behavior implemented, commands/results, and any deviations or blockers.
