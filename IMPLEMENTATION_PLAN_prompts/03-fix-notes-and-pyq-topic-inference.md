# TASK-03 — Fix Notes & PYQ Topic Inference Pipeline

## 1. Task ID and title

`TASK-03` — Fix Notes & PYQ Topic Inference Pipeline (`REV-003`, `REV-015`)

## 2. Objective and expected outcome

Prevent Previous Year Question (`PYQ`) chunks from leaking into curriculum topic inference, remove the 1,000-row PostgREST cap, make re-running topic inference idempotent (eliminating Postgres `23505` sibling unique violations), link parent module IDs in `chunk_topics`, and remove `'operating system'` from `DISALLOWED_BRANDS`.

## 3. Prerequisites and dependency order

- **Prerequisites:** None.
- **Parallel-safe:** Yes (independent of `TASK-01`, `TASK-02`, `TASK-07`).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/api/src/lib/text-constants.ts`
- **Modify:** `apps/api/src/routes/topics.ts`
- **Modify:** `apps/api/src/services/topics/persistence.ts`
- **Create:** `apps/api/test/topics-inference.test.ts`

## 5. Existing symbols, contracts, and final design decisions

- **PYQ exclusion & pagination (`apps/api/src/routes/topics.ts`, `POST /infer`):**
  - Add `.neq('resources.resource_kind', 'PYQ')` to the `resource_chunks` query (matching `fetchStudyChunks`).
  - Add `.range(0, 9999)` so large textbooks do not silently truncate at PostgREST's 1,000-row default.
- **Idempotent re-inference (`apps/api/src/services/topics/persistence.ts`):**
  - Before inserting new inferred modules/subtopics, archive existing active `source = 'INFERRED'` topics in `projectId` (`UPDATE topics SET archived_at = now(), is_active = false WHERE project_id = $1 AND source = 'INFERRED' AND archived_at IS NULL`).
  - Preserve active `USER_DEFINED` (and `IMPORTED`) topics untouched. Fetch their lowercase names grouped by parent scope; skip inserting any inferred topic whose lowercase trimmed name collides with an active `USER_DEFINED`/`IMPORTED` sibling (reusing that existing topic's `id` if it's a module so child subtopics attach cleanly).
  - Deduplicate inferred module/subtopic names case-insensitively before inserting so intra-batch duplicates cannot trigger `23505`.
- **Parent module `chunk_topics` mapping:**
  - In addition to linking matched chunks to `subTopic.id`, also emit `chunk_topics` rows linking the union of mapped child chunks (capped at 30 evenly sampled) to `parentTopic.id`.
- **Brand filter fix (`apps/api/src/lib/text-constants.ts`):**
  - Remove `'operating system'` from `DISALLOWED_BRANDS`. Keep genuine desktop software noise (`microsoft word`, `mozilla firefox`, `libreoffice`, `adobe acrobat`, `wps office`, `lotus notes`, `google chrome`, `internet explorer`, `safari browser`).

## 6. Step-by-step implementation instructions

1. Edit `apps/api/src/lib/text-constants.ts` to remove `'operating system'` from `DISALLOWED_BRANDS`.
2. Edit `apps/api/src/routes/topics.ts` (`POST /infer`):
   - Select `'id, chunk_index, page_number, text, resource_id, resources!inner(archived_at, resource_kind)'`.
   - Chain `.neq('resources.resource_kind', 'PYQ')` and `.range(0, 9999)`.
   - Keep the existing `400 RESOURCE_NOT_READY` response if no non-PYQ chunks exist.
3. Edit `apps/api/src/services/topics/persistence.ts`:
   - Archive prior active `source = 'INFERRED'` topics in `projectId` (do NOT delete them; preserve historical question FKs).
   - Load remaining active non-inferred topics to avoid sibling name conflicts (`23505`).
   - Insert/reuse parent modules and subtopics cleanly with case-insensitive deduplication.
   - Link parent modules to sampled chunks from their subtopics inside the same batched 500-row `chunk_topics` upsert.
4. Create `apps/api/test/topics-inference.test.ts` covering:
   - `DISALLOWED_BRANDS` does not contain `'operating system'` but still contains `'microsoft word'`.
   - `persistInferredTopics` archives prior `INFERRED` topics, preserves `USER_DEFINED` topics without throwing `23505`, deduplicates sibling names, and inserts `chunk_topics` rows for both parent modules and subtopics.
   - `extractIntelligentModules` retains `"Operating System"` headings.

## 7. Edge cases, security constraints, and boundaries

- Never hard-delete `topics` rows (archive-first invariant).
- Always scope topic queries and archiving by `project_id = projectId`.
- Do not modify `apps/web/` or `docs/`.

## 8. Exact tests and verification commands

Run from `D:\QuestionGeneration`:

- `corepack pnpm --filter @groundq/api test`
- `corepack pnpm --filter @groundq/api typecheck`
- `corepack pnpm lint`

## 9. Acceptance criteria

- `POST /topics/infer` filters out `PYQ` resources and reads up to 10,000 chunks via `.range(0, 9999)`.
- Re-running `persistInferredTopics` on a project with existing `INFERRED` and `USER_DEFINED` topics succeeds cleanly without `23505`.
- Both parent modules and subtopics receive `chunk_topics` rows.
- `"Operating System"` is not blocked by `DISALLOWED_BRANDS`.
- All API tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Append a `TASK-03` section to `IMPLEMENTATION_REPORT.md` with files created/modified, behavior implemented, commands/results, and any deviations or blockers.
