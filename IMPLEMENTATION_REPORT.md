# Implementation Report

- **Plan file:** `D:\QuestionGeneration\IMPLEMENTATION_PLAN.md`
- **Repository / baseline:** `D:\QuestionGeneration` (branch `main`, baseline commit `8b1d625`, clean tracked tree; untracked plan/review inputs `CODE_REVIEW.md`, `IMPLEMENTATION_PLAN.md`, `IMPLEMENTATION_PLAN_prompts/`)
- **Execution date:** 2026-12-25
- **Overall status:** COMPLETE (`TASK-01`–`TASK-09` implemented and verified; approved `docs/*` reconciled; live Supabase migration apply and live `benchmark-ablation.ts --live` refresh noted as operational follow-ups)

## 1. Executive summary

Completed all 9 tasks (`TASK-01`–`TASK-09`) of `IMPLEMENTATION_PLAN.md` addressing `REV-001`–`REV-018`: Storage owner-prefix RLS & strict CORS (`TASK-01`), PYQ cache isolation & heuristic parser fixes (`TASK-02`), idempotent PYQ-free topic inference (`TASK-03`), PDF/DOCX/PPTX contracts & Ollama defaults (`TASK-04`), local LLM accuracy/distractor cosine-band/validation gating (`TASK-05`), safe reprocessing/persistence ordering/run counters (`TASK-06`), Export Studio numbering/Variant B shuffling/Practice subjective scoring (`TASK-07`), PRD UI flows & dead control cleanup (`TASK-08`), and the reproducible `A0`–`A4` CLI ablation harness, `GeminiProvider.embed` & `seed.sql` cleanup, plus explicitly approved `docs/*` alignment (`TASK-09`). Full verification passed: `lint` (0), `typecheck` (0), `test` (`226/226`: `5` contracts + `128` API + `93` web), `build` (0, `6.62s`), `test:e2e` (`4/4`, `16.1s`), `benchmark:ablation` (both live-embedding and `--no-embeddings --out` modes, exit `0`), and Prettier on `apps packages supabase scripts tests` (exit `0`). Root `corepack pnpm format:check` exited `1` solely due to 12 untracked review/plan/report `.md` files.

## 2. Task-by-task execution

| Task ID   | Prompt file                                                                            | Status | Files changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Acceptance evidence                                                                                                                                                                                                                                                                                                 |
| --------- | -------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TASK-01` | `IMPLEMENTATION_PLAN_prompts/01-harden-storage-rls-and-cors.md`                        | PASS   | `supabase/migrations/202612250001_storage_owner_rls.sql`, `apps/api/src/routes/resources/upload.ts`, `apps/api/src/app.ts`, `apps/api/test/security-hardening.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                         | Migration enforces `split_part(name, '/', 1) = auth.uid()::text` on `INSERT`/`SELECT`/`UPDATE`/`DELETE`; `upload-init` prefixes keys with `${authUser.id}/`; `isAllowedOrigin` rejects `https://attacker.vercel.app` & `*` in production; `111/111` API tests, typecheck, lint pass                                 |
| `TASK-02` | `IMPLEMENTATION_PLAN_prompts/02-fix-pyq-analysis-and-heuristic-parser.md`              | PASS   | `packages/contracts/src/generation/index.ts`, `apps/api/src/services/pyq/cache.ts`, `apps/api/src/services/pyq/heuristic-parser.ts`, `apps/api/src/services/pyq-analyzer.ts`, `apps/api/src/routes/resources/processing.ts`, `apps/api/test/pyq-analyzer.test.ts`                                                                                                                                                                                                                                                                                                                              | `bypass_cache`, `is_fallback`, `fallback_reason`, `model_used` added; heuristic cache entries skipped when `requireAi: true`; provider/model cache isolation verified; descriptive-only paper reports `mcq: 0`; contracts build, `116/116` API tests, typecheck, lint pass                                          |
| `TASK-03` | `IMPLEMENTATION_PLAN_prompts/03-fix-notes-and-pyq-topic-inference.md`                  | PASS   | `apps/api/src/lib/text-constants.ts`, `apps/api/src/routes/topics.ts`, `apps/api/src/services/topics/persistence.ts`, `apps/api/test/topics-inference.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                 | `PYQ` excluded + `.range(0, 9999)` verified; `persistInferredTopics` archives prior `INFERRED` topics, preserves `USER_DEFINED` topics, avoids `23505`, links parent `chunk_topics`; `'operating system'` retained; `120/120` API tests, typecheck, lint pass                                                       |
| `TASK-04` | `IMPLEMENTATION_PLAN_prompts/04-fix-pyq-frontend-wiring-and-upload-contracts.md`       | PASS   | `packages/contracts/src/resources/index.ts`, `packages/contracts/test/contracts.test.ts`, `apps/web/src/types/domain.ts`, `apps/web/src/features/resources/{UploadResourceModal,ResourcesTable,useProjectResources}.ts(x)`, `apps/web/src/features/topics/useProjectTopics.ts`, `apps/web/src/features/generation/useGenerationStudio.ts`, `apps/web/test/{resources,topics,generation}.test.tsx`                                                                                                                                                                                              | PDF/DOCX/PPTX-only contracts & UI; zero `VISION OCR`/`isVisionOcr`/`qwen2.5:7b` refs in `apps/web/src/`; `ollama` (`mistral:latest`) default; `is_fallback` warnings surfaced; `computeActiveTopicMap` splits module weights evenly; `207/207` tests, typecheck, build, lint pass                                   |
| `TASK-05` | `IMPLEMENTATION_PLAN_prompts/05-fix-local-llm-accuracy-and-validation-gating.md`       | PASS   | `apps/api/src/ai/providers/ollama-provider.ts`, `apps/api/src/services/generation/{synthesizer,chunk-selector,regenerator}.ts`, `apps/api/src/services/validation/checks.ts`, `apps/api/src/services/{question-validator,question-generator}.ts`, `apps/api/test/{question-validator,generation}.test.ts`                                                                                                                                                                                                                                                                                      | Dynamic `num_ctx` (`4096`/`8192`); Bloom L1–L6 rubrics + `validationFeedback`; distractor cosine-band `[0.35, 0.80]`; `MAX_VALIDATION_RETRIES=2` gate rejecting unrecoverable `FAIL`; `unusedMapped` priority & non-null `target.topicId` preserved; `124/124` API tests, typecheck, lint pass                      |
| `TASK-06` | `IMPLEMENTATION_PLAN_prompts/06-fix-persistence-reprocessing-and-run-counters.md`      | PASS   | `apps/api/src/services/resource-processor.ts`, `apps/api/src/services/generation/{chunk-selector,persistence}.ts`, `apps/api/src/services/validation/persistence.ts`, `apps/api/src/routes/resources/processing.ts`, `apps/api/src/routes/questions/queries.ts`, `apps/api/src/routes/generation-runs.ts`, `apps/api/test/persistence-safety.test.ts`                                                                                                                                                                                                                                          | Cited chunks preserved on reprocess; `fetchStudyChunks` scoped to latest `READY` run; atomic `PROCESSING` transition (`409`); `current_version_id` set last; `NOT_DUPLICATE` skipped; `validation_runs` sorted newest-first; `updateRunCounters` + `status_counts` fixed; `128/128` API tests, typecheck, lint pass |
| `TASK-07` | `IMPLEMENTATION_PLAN_prompts/07-fix-export-and-practice-studio-defects.md`             | PASS   | `apps/web/src/features/export/{export-serializers,useExportStudio,AnswerKeyPreview,ExamPaperPreview}.ts(x)`, `apps/web/src/app/pages/ProjectExportStudioPage.tsx`, `apps/web/src/features/practice/{practice-utils,usePracticeSession,PracticeScorecardView}.ts(x)`, `apps/web/test/{export-serializers,practice-utils}.test.ts`, `apps/web/test/{export,practice}.test.tsx`                                                                                                                                                                                                                   | Unified `orderedQuestions` across Paper/Answer Key/Word/QTI/JSON; deterministic LCG Variant B MCQ option shuffle; hardcoded `ABET ACCREDITED`/`SEMESTER I`/`Page 1 of 1` removed; Practice Studio counts written answers & excludes subjective items from MCQ score; `88/88` web tests, typecheck, build, lint pass |
| `TASK-08` | `IMPLEMENTATION_PLAN_prompts/08-complete-prd-ui-flows-and-remove-dead-controls.md`     | PASS   | `apps/web/src/features/topics/{AddTopicDrawer,TopicHierarchyTree,useProjectTopics}.ts(x)`, `apps/web/src/features/generation/{QualityInvariantsSection,TopicTargetsSection,PresetArchetypeGrid,useGenerationStudio}.ts(x)`, `apps/web/src/features/resources/{ResourcesTable,useProjectResources}.ts(x)`, `apps/web/src/features/questions/{QuestionVersionHistoryModal,QuestionInspectorPane,useQuestionsBank}.ts(x)`, `apps/web/src/app/pages/{ProjectTopics,ProjectGeneration,ProjectResources,ProjectQuestions}Page.tsx`, `apps/web/test/{topics,generation,questions,resources}.test.tsx` | Dead controls removed; Version History modal, Question Archive, Topic Rename/Edit modal, and Custom Preset Archive wired; `93/93` web tests, typecheck, build, lint, and code Prettier check pass                                                                                                                   |
| `TASK-09` | `IMPLEMENTATION_PLAN_prompts/09-build-reproducible-ablation-harness-and-align-docs.md` | PASS   | `apps/api/src/scripts/ablation-dataset.sample.json`, `apps/api/src/scripts/benchmark-ablation.ts`, `apps/api/src/ai/providers/gemini-provider.ts`, `apps/api/test/ollama-resilience.test.ts`, `supabase/seed.sql`, approved `docs/*` files (see §3 & §8)                                                                                                                                                                                                                                                                                                                                       | Reproducible `A0`–`A4` harness detects `A0` duplicates (`50%`, `maxSim=1`) with and without embeddings; `--out` JSON verified; `GeminiProvider.embed` throws cleanly without calling `text-embedding-004`; `seed.sql` accurate; `226/226` unit, `4/4` E2E, lint, typecheck, build, code Prettier pass               |

## 3. Changes made

### TASK-01 — Harden Supabase Storage RLS and CORS Allowlist

- **Files created:**
  - `supabase/migrations/202612250001_storage_owner_rls.sql`
  - `apps/api/test/security-hardening.test.ts`
- **Files modified:**
  - `apps/api/src/routes/resources/upload.ts`
  - `apps/api/src/app.ts`
- **Actual behavior implemented:**
  - Added additive migration `202612250001_storage_owner_rls.sql` that drops the three broad authenticated policies from `202610120001_storage_bucket_setup.sql` (`"Allow authenticated uploads to resources"`, `"Allow authenticated selects to resources"`, `"Allow authenticated updates to resources"`), adds idempotent `drop policy if exists` guards for the new policy names, and creates user-scoped `INSERT`, `SELECT`, `UPDATE`, and `DELETE` policies on `storage.objects` enforcing `bucket_id = 'resources' and split_part(name, '/', 1) = auth.uid()::text`.
  - Updated `POST /upload-init` in `apps/api/src/routes/resources/upload.ts` so `bucketObjectKey = \`${authUser.id}/${projectId}/${resourceId}/${safeFilename}\``and`storagePath = \`resources/${bucketObjectKey}\``. Finalize (`POST /`) and frontend upload (`useProjectResources.ts`) already strip the `'resources/'` prefix dynamically, preserving compatibility with both new prefixed keys and legacy unprefixed paths.
  - Refactored and exported `isAllowedOrigin(origin, allowedOriginConfig, nodeEnv = env.NODE_ENV)` in `apps/api/src/app.ts`: parses comma-separated exact origins (trimmed, trailing slashes stripped), removes the arbitrary `https://*.vercel.app` wildcard trust, permits `localhost`/`127.0.0.1` only when `nodeEnv !== 'production'` (and only for `http:`/`https:` protocols) unless explicitly listed in `WEB_ORIGIN`, and rejects `WEB_ORIGIN='*'` in `production` (bypass removed from `createApp()`). Unauthorized origins invoke `callback(new Error('CORS request rejected: unauthorized origin'))`, mapped to `403 FORBIDDEN` by `errorHandler`.
  - Added `apps/api/test/security-hardening.test.ts` covering `isAllowedOrigin` (arbitrary `*.vercel.app`, wildcard `*` in production, exact & comma-separated origins, trailing slashes, localhost in prod vs dev/test, malformed/non-http origins), `createApp()` CORS middleware (`403 FORBIDDEN` on unauthorized origin, `200` + credential headers on localhost in test), and `POST /upload-init` verifying `${authUser.id}/${projectId}/${resourceId}/...` prefixing on response `storage_path`, DB insert row, and signed upload URL key.
- **Design followed:** Exact Storage prefix (`${authUser.id}/${projectId}/${resourceId}/${safeFilename}`), `split_part(name, '/', 1) = auth.uid()::text` RLS policy, and exact comma-separated `WEB_ORIGIN` allowlist per `IMPLEMENTATION_PLAN.md` §4 and prompt `01`.
- **Acceptance criteria evidence:**
  - Migration file `supabase/migrations/202612250001_storage_owner_rls.sql` created with `SELECT`, `INSERT`, `UPDATE`, `DELETE` owner-prefix policies (existing `202610120001_storage_bucket_setup.sql` untouched).
  - `apps/api/src/routes/resources/upload.ts` line 54 prefixes `bucketObjectKey` with `${authUser.id}/` (verified by `upload-init` unit test).
  - `isAllowedOrigin` rejects `https://attacker.vercel.app` and `*` in production; `createApp()` returns `403 FORBIDDEN` for `Origin: https://attacker.vercel.app`.
  - All API tests (`12` files, `111/111` tests), API typecheck, and root ESLint exited `0`.
- **Deviations / deployment note:**
  - Added an extra `protocol === 'http:' || protocol === 'https:'` guard on the non-production localhost check and an extra `upload-init` route unit test in `security-hardening.test.ts` (beyond the prompt's minimal list) for tighter verification.
  - **Deployment note:** `supabase/migrations/202612250001_storage_owner_rls.sql` was created on disk only; it **must be applied to the hosted Supabase project** during deployment. Existing objects uploaded prior to this change lack the `${authUser.id}/` prefix and remain readable only by the backend service-role admin client unless migrated.
  - Note: First test run failed (`110/111`) because the new `upload-init` test used invalid enum `resource_kind: 'NOTES'` instead of `'STUDY_MATERIAL'`; fixed immediately and re-ran (`111/111` passed).

### TASK-02 — Fix PYQ Analysis Cache Poisoning, Heuristic Parser & Fallback Contract

- **Files modified:**
  - `packages/contracts/src/generation/index.ts`
  - `apps/api/src/services/pyq/cache.ts`
  - `apps/api/src/services/pyq/heuristic-parser.ts`
  - `apps/api/src/services/pyq-analyzer.ts`
  - `apps/api/src/routes/resources/processing.ts` (`POST /:resourceId/analyze-pyq` handler only; `handleProcess` untouched)
  - `apps/api/test/pyq-analyzer.test.ts`
- **Actual behavior implemented:**
  - Added `bypass_cache?: boolean` to `analyzePyqRequestSchema` and `is_fallback?: boolean`, `fallback_reason?: string`, and `model_used?: string` to `pyqAnalysisPatternSchema`.
  - Updated `apps/api/src/services/pyq/cache.ts` to key entries by `${projectId}:${resourceId}:${provider}:${model}` (preserving backward-compatible lookup when `provider`/`model` are omitted, preferring `'ai'` entries over `'heuristic'`), store `source: 'ai' | 'heuristic'` on every `CacheEntry`, support `requireAi?: boolean` on `getCachedPyqPattern`, and invalidate all provider/model-scoped keys on `invalidatePyqCache`.
  - Removed artificial non-zero floors (`Math.max(..., 2|4)` on `rawFormat` and `Math.max(..., 1|2|3)` on `rawBloom`) in `apps/api/src/services/pyq/heuristic-parser.ts` so detected counts determine proportions directly and defaults apply only when total counts equal `0`. Marked heuristic parser outputs with `is_fallback: true`.
  - Updated `analyzePyqPattern` in `apps/api/src/services/pyq-analyzer.ts` to accept `bypassCache?: boolean`, resolve `chosenProvider` (`'ollama'` default) and `chosenModel` via `resolveDefaultModel`, read cache with `requireAi: true` (skipped when `bypassCache === true`), set `timeoutMs` to `env.OLLAMA_TIMEOUT_MS` for Ollama and `45000` for cloud providers, emit `is_fallback: false` + `model_used` on valid AI results (cached with `source: 'ai'`, persisted to `resource_processing_runs.metadata.pyq_pattern`), and emit `is_fallback: true` + `fallback_reason` + `model_used: "${chosenModel}-heuristic-fallback"` on AI failure or schema failure (cached with `source: 'heuristic'` without overwriting previously persisted AI metadata).
  - Updated `listProjectPyqPatterns` to cache persisted non-fallback patterns as `source: 'ai'` and heuristic patterns strictly as `source: 'heuristic'`.
  - Passed `bypassCache: parsedBody.data.bypass_cache` from `POST /:resourceId/analyze-pyq` in `apps/api/src/routes/resources/processing.ts`.
  - Expanded `apps/api/test/pyq-analyzer.test.ts` with 5 new tests verifying `requireAi: true` skips heuristic entries, provider/model cache key isolation, `mcq: 0` on descriptive-only exam papers, contract validation + AI invocation over heuristic cache + `bypassCache`, and explicit `is_fallback` metadata on provider errors.
- **Design followed:** Exact contract additions, provider/model cache key isolation with `source: 'ai' | 'heuristic'`, zero floors in heuristic parser, and timeout separation per `IMPLEMENTATION_PLAN.md` §4 and prompt `02`.
- **Acceptance criteria evidence:**
  - `analyzePyqRequestSchema` accepts `bypass_cache`; `pyqAnalysisPatternSchema` accepts `is_fallback`, `fallback_reason`, `model_used`.
  - `getCachedPyqPattern(..., { requireAi: true })` returns `undefined` for heuristic entries and provider failure fallbacks.
  - Descriptive-only exam paper yields `format_distribution.mcq === 0` and format percentages summing to `100`.
  - Contracts build, API tests (`12/12` files, `116/116` tests), full monorepo typecheck, and root ESLint all exited `0`.
- **Deviations / blockers:** None blocking. See §6 for minor backward-compatible options-object shape on `getCachedPyqPattern`/`setCachedPyqPattern`.

### TASK-03 — Fix Notes & PYQ Topic Inference Pipeline

- **Files created:**
  - `apps/api/test/topics-inference.test.ts`
- **Files modified:**
  - `apps/api/src/lib/text-constants.ts`
  - `apps/api/src/routes/topics.ts` (`POST /infer`)
  - `apps/api/src/services/topics/persistence.ts`
- **Actual behavior implemented:**
  - Removed `'operating system'` from `DISALLOWED_BRANDS` in `apps/api/src/lib/text-constants.ts` while retaining all desktop software noise entries (`microsoft word`, `mozilla firefox`, `libreoffice`, `adobe acrobat`, `wps office`, etc.).
  - Updated `POST /infer` in `apps/api/src/routes/topics.ts` to select `'id, chunk_index, page_number, text, resource_id, resources!inner(archived_at, resource_kind)'`, exclude PYQs via `.neq('resources.resource_kind', 'PYQ')`, and read up to 10,000 chunks via `.range(0, 9999)`, keeping the `400 RESOURCE_NOT_READY` response when no non-PYQ chunks remain.
  - Updated `persistInferredTopics` in `apps/api/src/services/topics/persistence.ts` to:
    1. Archive prior active `source = 'INFERRED'` topics for `projectId` (`archived_at`, `is_active: false`, `updated_at`) without hard-deleting rows.
    2. Fetch remaining active non-inferred (`USER_DEFINED` / `IMPORTED`) topics, reusing colliding root module IDs and skipping colliding sibling subtopics so `23505` unique sibling errors cannot occur, while positioning new inferred topics after existing `sort_order` maxima.
    3. Deduplicate inferred module and subtopic names case-insensitively within the batch.
    4. Emit `chunk_topics` rows linking each parent module to the union of its newly mapped child chunks (capped at 30 evenly sampled via `sampleUpTo`) in the same deduplicated 500-row batched upsert.
  - Added `apps/api/test/topics-inference.test.ts` (`4` tests) covering `POST /topics/infer` PYQ exclusion + `.range(0, 9999)` + `400 RESOURCE_NOT_READY`, `DISALLOWED_BRANDS` check, `extractIntelligentModules` retaining `"Operating System"`, and full idempotent re-run of `persistInferredTopics` with cross-project isolation, `USER_DEFINED` preservation, case-insensitive deduplication, and parent `chunk_topics` linkage (<= 30 rows).
- **Design followed:** Archive-first re-inference, `USER_DEFINED` preservation with root module reuse, parent `chunk_topics` roll-up, `.neq('resources.resource_kind', 'PYQ')` + `.range(0, 9999)`, and brand list fix per `IMPLEMENTATION_PLAN.md` §4 and prompt `03`.
- **Acceptance criteria evidence:**
  - `POST /topics/infer` excludes `PYQ` resources and paginates `.range(0, 9999)` (unit test verified).
  - Second `persistInferredTopics` run succeeds cleanly without `23505`, preserves `USER_DEFINED` topics, and archives prior `INFERRED` topics.
  - Both parent modules and subtopics receive `chunk_topics` rows (parent capped at 30).
  - `DISALLOWED_BRANDS.has('operating system') === false` and `extractIntelligentModules` retains `"Operating System"`.
  - API tests (`13/13` files, `120/120` tests), API typecheck, and root ESLint all exited `0`.
- **Deviations / blockers:** Initial `tsc` run flagged `string | undefined` narrowing on `parentTopicId` in `persistence.ts`; fixed with explicit `resolvedParentId: string` local binding and re-ran all checks to green.

### TASK-04 — Fix PYQ Frontend Wiring, Ollama Defaults & Upload Contracts

- **Files modified:**
  - `packages/contracts/src/resources/index.ts`
  - `packages/contracts/test/contracts.test.ts`
  - `apps/web/src/types/domain.ts`
  - `apps/web/src/features/resources/UploadResourceModal.tsx`
  - `apps/web/src/features/resources/ResourcesTable.tsx`
  - `apps/web/src/features/resources/useProjectResources.ts`
  - `apps/web/src/features/topics/useProjectTopics.ts`
  - `apps/web/src/features/generation/useGenerationStudio.ts`
  - `apps/web/test/resources.test.tsx`, `apps/web/test/topics.test.tsx`, `apps/web/test/generation.test.tsx`
- **Actual behavior implemented:**
  - Restricted `supportedFileExtensions`, `supportedMimeTypes`, and `uploadInitRequestSchema` regex/message in `packages/contracts/src/resources/index.ts` strictly to `pdf`, `docx`, and `pptx`. Updated `packages/contracts/test/contracts.test.ts` to reject `.doc`, `.ppt`, `.png`, `.jpg`, `.jpeg`, `.webp`, and `.exe`.
  - Updated `INFERENCE_ENGINE_OPTIONS` in `apps/web/src/types/domain.ts` to list `ollama` first (`mistral:latest`, `"Local Ollama (Mistral 7B)"`), followed by `gemini` (`gemini-flash-lite-latest`) and `groq` (`llama-3.3-70b-versatile`), removing `qwen2.5:7b`.
  - Restricted `UploadResourceModal.tsx` (`accept=".pdf,.docx,.pptx"`) and `useProjectResources.ts` (`ACCEPTED_EXTENSIONS`, `getFileMimeType`, `validateAndStageFile`, error copy) strictly to PDF, DOCX, and PPTX.
  - Removed dead `isImage`/`isVisionOcr`/`IMAGE`/`✦ VISION OCR`/`1 image`/`Vision Multimodal OCR` branches from `ResourcesTable.tsx` and narrowed `isPptx`/`isDocx` checks to `.pptx`/`.docx`.
  - Defaulted `inferProvider` to `'ollama'` in both `useProjectResources.ts` and `useProjectTopics.ts`.
  - Updated `handleAnalyzePyq` in `useProjectResources.ts` to POST `{ bypass_cache: true, model: engine.model, provider: engine.id }` and emit a visible fallback warning toast when `resPayload.data.is_fallback` is true.
  - Updated `handleStartTopicInference` in `useProjectResources.ts` and `useProjectTopics.ts` to inspect `data.is_fallback`/`data.fallback_reason` and display a warning toast on fallback (in `useProjectResources.ts`, staying on the Resources page instead of navigating silently so the user sees the notice).
  - Exported and wired `matchPyqTopicDistribution` and `computeActiveTopicMap` in `apps/web/src/features/generation/useGenerationStudio.ts`:
    - `applyPyqPattern` matches PYQ `topic_distribution` keys case-insensitively (exact, substring, and token overlap) against loaded project topics/subtopics, normalizing matched weights to `100` via `largestRemainderAllocate`; when zero topics match, preserves existing selection and notifies the user. Used a `topicsRef` so `applyPyqPattern` remains referentially stable inside the initial fetch `useEffect`.
    - `computeActiveTopicMap` eliminates the phantom `?? 25` fallback on subtopics: when subtopics lack explicit positive weights, the parent module's weight is split evenly across selected subtopics via `largestRemainderAllocate`; explicit subtopic weights are preserved verbatim.
  - Updated `resources.test.tsx`, `topics.test.tsx`, and `generation.test.tsx` to cover removed image/OCR badges, Ollama `mistral:latest` default, `computeActiveTopicMap`, and `matchPyqTopicDistribution`.
- **Design followed:** PDF/DOCX/PPTX-only upload contract, local-first Ollama default, fallback transparency, PYQ topic mapping, and phantom-weight removal per `IMPLEMENTATION_PLAN.md` §4 and prompt `04`.
- **Acceptance criteria evidence:**
  - `uploadInitRequestSchema` rejects `.doc`, `.ppt`, `.png`, `.jpg`, `.jpeg`, `.webp` and accepts `.pdf`, `.docx`, `.pptx` (`contracts.test.ts` `5/5`).
  - `Select-String -Path "apps\web\src\**\*.ts*" -Pattern "qwen2\.5|VISION OCR|isVisionOcr"` returned zero matches.
  - `inferProvider` defaults to `'ollama'` (`mistral:latest`); verified by `resources.test.tsx` and `topics.test.tsx`.
  - Topic inference and PYQ analysis surface `is_fallback` warnings cleanly.
  - `computeActiveTopicMap` verified with `{ 'mod-a': 70, 'mod-b': 30 }` → `{ 'sub-a1': 35, 'sub-a2': 35, 'sub-b1': 30 }`.
  - Full workspace contracts build, tests (`5` contracts + `120` API + `82` web = `207/207`), typecheck, production build, and lint all exited `0`.
- **Deviations / blockers:** None. No `apps/api/` or `docs/` files modified. (`TopicTargetsSection.tsx` `chunk_count ?? 12` was intentionally left for `TASK-08` per the plan.)

### TASK-05 — Fix Local LLM Accuracy, Validation Gating & Topic-Weighted Chunk Selection

- **Files modified:**
  - `apps/api/src/ai/providers/ollama-provider.ts`
  - `apps/api/src/services/generation/synthesizer.ts`
  - `apps/api/src/services/generation/chunk-selector.ts`
  - `apps/api/src/services/validation/checks.ts`
  - `apps/api/src/services/question-validator.ts`
  - `apps/api/src/services/question-generator.ts`
  - `apps/api/src/services/generation/regenerator.ts`
  - `apps/api/test/question-validator.test.ts`
  - `apps/api/test/generation.test.ts`
- **Actual behavior implemented:**
  - Exported `computeOllamaNumCtx(system, prompt)` in `ollama-provider.ts` (`estimatedTokens = Math.ceil(((system?.length ?? 0) + prompt.length) / 3.5)`, returning `8192` when `> 2600` else `4096`), replacing hardcoded `num_ctx: 2048` and lowering fallback default temperature to `0.2`.
  - Added exported `BLOOM_GUIDANCE` (L1–L6 operational verbs & reasoning demand) and optional `validationFeedback?: string[]` to `synthesizer.ts` (appending `"PREVIOUS ATTEMPT FAILED VALIDATION — FIX THESE ISSUES:"` when retrying), raised default local excerpt limit to `1000`, and lowered local default temperature to `0.2` in both batch and single-item synthesis.
  - Updated `selectChunkForTarget` in `chunk-selector.ts` to prioritize `unusedMapped` (ranked by `pgvector` similarity when available, else closest to `windowStart`) directly after `unusedStratumTopic` and before unrelated `stratumTopicLinked`/`unusedStratum`, and to populate `target.topicId` only when it was originally `null`.
  - Added `evaluateDistractorQuality` (`DISTRACTOR_SIMILARITY_MIN = 0.35`, `DISTRACTOR_SIMILARITY_MAX = 0.80`) in `apps/api/src/services/validation/checks.ts` and wired it into `validateQuestionCandidate` (`question-validator.ts`) when `questionType === 'MCQ'` and `useEmbeddings === true`. Records `distractor_cosine_scores` inside `MCQ_VALIDITY.evidence` (zero DB migration required) and downgrades `PASS` to `WARNING` (`score <= 0.72`) when any distractor is out-of-band.
  - Enforced `MAX_VALIDATION_RETRIES = 2` on ANY `validationSummary.overallResult === 'FAIL'` across `question-generator.ts` (both main loop and replenishment pass) and `regenerator.ts`: passes failing check reasons as `validationFeedback`, switches to an alternate chunk when `GROUNDING` or `DUPLICATE` failed, rejects unrecoverable `FAIL` items (`item = null` in generator; `HttpError(409, 'DUPLICATE_DETECTED')` or `HttpError(422, 'VALIDATION_FAILED')` in regenerator so existing versions stay protected), and keeps `REVIEW` (`WARNING`) items persistable. Raised local excerpt limits in `question-generator.ts` to `1000` (attempt 1) / `800` (attempt 2 & retries) and local temperature to `0.2`.
  - Added 4 regression tests: `evaluateDistractorQuality` in-band vs out-of-band (`question-validator.test.ts`), `computeOllamaNumCtx`, `selectChunkForTarget` `unusedMapped` priority + preserved explicit `topicId`, and `synthesizer` Bloom rubric + `validationFeedback` prompt injection (`generation.test.ts`).
- **Design followed:** Dynamic `num_ctx`, Bloom rubrics, `validationFeedback` retry loop (`R_max = 2`), distractor cosine-band inside `MCQ_VALIDITY.evidence`, and topic-weighted chunk selection per `IMPLEMENTATION_PLAN.md` §4 and prompt `05`.
- **Acceptance criteria evidence:**
  - `ollama-provider.ts` uses `computeOllamaNumCtx` (`4096`/`8192`); hardcoded `2048` removed.
  - `question-generator.ts` (main + replenishment) and `regenerator.ts` retry up to `2` times on any `overallResult === 'FAIL'` and never persist/overwrite unrecoverable `FAIL` candidates.
  - `chunk-selector.ts` honors `unusedMapped` before unrelated strata and never overwrites non-null `target.topicId`.
  - API tests (`13/13` files, `124/124` tests), API typecheck, and root ESLint all exited `0`.
- **Deviations / blockers:** None. No `docs/` or `apps/web/` files modified.

### TASK-06 — Fix Persistence Atomicity, Safe Reprocessing & Run Counter Semantics

- **Files created:**
  - `apps/api/test/persistence-safety.test.ts`
- **Files modified:**
  - `apps/api/src/services/resource-processor.ts`
  - `apps/api/src/services/generation/chunk-selector.ts`
  - `apps/api/src/services/generation/persistence.ts`
  - `apps/api/src/services/validation/persistence.ts`
  - `apps/api/src/routes/resources/processing.ts`
  - `apps/api/src/routes/questions/queries.ts`
  - `apps/api/src/routes/generation-runs.ts`
- **Actual behavior implemented:**
  - Updated `processResourcePipeline` in `resource-processor.ts` to insert new chunks under `processing_run_id = runId` FIRST (so prior chunks survive any insertion failure), then look up prior chunks (`processing_run_id !== runId`), query `question_source_refs` in 200-ID batches to identify cited chunks, and delete ONLY unreferenced prior chunks in 200-ID batches (warning cleanly without failing the already-committed new run if cleanup encounters an error).
  - Updated `fetchStudyChunks` in `chunk-selector.ts` to resolve each study resource's latest `READY` `processing_run_id` from `resource_processing_runs` and filter `resource_chunks` to those active runs (`.in('processing_run_id', activeRunIds)` plus in-memory guard for mixed states) so superseded cited chunks remain valid for history without entering new generations.
  - Replaced the separate `status === 'PROCESSING'` check + unconditional update in `routes/resources/processing.ts` with an atomic conditional update (`.neq('status', 'PROCESSING').is('archived_at', null).maybeSingle()`), returning `409 CONFLICT` when zero rows are updated.
  - Reordered `persistGeneratedQuestion` in `services/generation/persistence.ts` so `questions.update({ current_version_id: versionId })` executes strictly AFTER `question_options`, `question_source_refs`, and `persistValidationOutcome`.
  - Updated `persistValidationOutcome` in `services/validation/persistence.ts` to insert `duplicate_matches` ONLY when `summary.duplicate.decision === 'DUPLICATE' || summary.duplicate.decision === 'REVIEW'`.
  - Added `created_at` to `validation_runs` in `routes/questions/queries.ts` and sorted nested `validation_runs` descending by `created_at` via `sortValidationRunsDesc` on both list (`GET /`) and detail (`GET /:questionId`).
  - Updated `updateRunCounters` in `services/generation/persistence.ts` to keep `accepted_count = generatedCount` (all non-archived questions belonging to the run) and `review_count = Math.max(0, requestedCount - generatedCount)`, and added `status_counts: { accepted, available, flagged, rejected }` to `GET /:runId` in `routes/generation-runs.ts`.
  - Added `apps/api/test/persistence-safety.test.ts` (`4` tests) covering `duplicate_matches` filtering, `current_version_id` ordering, `updateRunCounters` semantics, and atomic `409 CONFLICT` on `POST /process`.
- **Design followed:** Safe reprocess preserving cited chunks, active-run filtering in `fetchStudyChunks`, atomic `PROCESSING` update, late `current_version_id` publish, `duplicate_matches` hygiene, sorted `validation_runs`, and coherent run counters per `IMPLEMENTATION_PLAN.md` §4 and prompt `06`.
- **Acceptance criteria evidence:**
  - `resource-processor.ts` inserts new chunks before touching old chunks and skips any chunk cited by `question_source_refs`.
  - `persistGeneratedQuestion` updates `current_version_id` strictly after `question_options`, `question_source_refs`, and `validation_runs`/`validation_checks` (unit test verified).
  - `persistValidationOutcome` inserts `0` `duplicate_matches` rows on `NOT_DUPLICATE`, and `1` each on `REVIEW` and `DUPLICATE` (unit test verified).
  - `POST /process` returns `409 CONFLICT` atomically when `.neq('status', 'PROCESSING')` affects zero rows (unit test verified).
  - `updateRunCounters` sets `{ accepted_count: 3, review_count: 2 }` for `requested_count: 5` and `3` non-archived generated questions (unit test verified).
  - API tests (`14/14` files, `128/128` tests), API typecheck, and root ESLint all exited `0`.
- **Deviations / blockers:** None. No SQL migrations, `apps/web/`, or `docs/` files modified.

### TASK-07 — Fix Export Studio Numbering, Variant B Shuffle & Practice Subjective Scoring

- **Files modified:**
  - `apps/web/src/features/export/export-serializers.ts`
  - `apps/web/src/features/export/useExportStudio.ts`
  - `apps/web/src/app/pages/ProjectExportStudioPage.tsx` (1-line prop wire: `studio.orderedQuestions` → `AnswerKeyPreview`)
  - `apps/web/src/features/export/AnswerKeyPreview.tsx` (removed hardcoded `[Page 1 of 1]` footer)
  - `apps/web/src/features/export/ExamPaperPreview.tsx`
  - `apps/web/src/features/practice/practice-utils.ts`
  - `apps/web/src/features/practice/usePracticeSession.ts`
  - `apps/web/src/features/practice/PracticeScorecardView.tsx`
  - `apps/web/test/export-serializers.test.ts`, `apps/web/test/export.test.tsx`, `apps/web/test/practice-utils.test.ts`, `apps/web/test/practice.test.tsx`
- **Actual behavior implemented:**
  - Added deterministic seeded LCG Fisher-Yates helper `shuffleVariantBOptions(options, seedString)` in `export-serializers.ts` and enforced Section A + Section B ordering inside `buildWordHtml` answer-key mode.
  - Updated `useExportStudio.ts` to shuffle MCQ options deterministically per `q.id` when `shuffleVariantB === true` (alongside reversing question order), derive `orderedQuestions = [...sections.sectionA, ...sections.sectionB]`, pass `orderedQuestions` into Word/QTI/JSON exports, and expose `orderedQuestions` for `AnswerKeyPreview` (`ProjectExportStudioPage.tsx`).
  - Removed hardcoded `ABET ACCREDITED • `, `SEMESTER I `, and ` • Page 1 of 1` strings in `ExamPaperPreview.tsx`, and replaced `[Page 1 of 1]` in `AnswerKeyPreview.tsx` footer with `{courseCode}`.
  - Updated `usePracticeSession.ts` so `answeredCount`, `completionPercentage`, and `flaggedUnansweredCount` treat non-empty `freeResponseAnswers[q.id]?.trim()` as answered.
  - Updated `evaluatePracticeAttempt` in `practice-utils.ts` to auto-grade only items with `normalizeQuestionOptions(q).length > 0`, returning `autoGradableCount` and `pendingSelfReviewCount`, and setting `gradeLabel = 'Pending Self-Review'` when `autoGradableCount === 0`.
  - Updated `PracticeScorecardView.tsx` to display a self-review notice banner when `pendingSelfReviewCount > 0`, show `${correctCount} of ${autoGradableCount}` auto-graded count, label header `'Total Score (Auto-Graded)'` when mixed, and render subjective review cards with an amber `"Pending Self-Review"` badge + `model_answer` instead of `"Incorrect (0 Marks)"`.
  - Added 6 regression tests across `export-serializers.test.ts` (`+2`), `export.test.tsx` (`+2`), `practice-utils.test.ts` (`+1`), and `practice.test.tsx` (`+1`).
- **Design followed:** Shared `orderedQuestions`, deterministic LCG Variant B MCQ shuffle, clean header/footer labels, and separated subjective self-review per `IMPLEMENTATION_PLAN.md` §4 and prompt `07`.
- **Acceptance criteria evidence:**
  - Interleaved `[SA, MCQ, SA, MCQ]` yields identical `Q1..Q4` order in both Preview Answer Key and Word HTML export (unit tests verified).
  - `shuffleVariantBOptions` deterministically shuffles without mutating input and preserves `is_correct` text (unit test verified).
  - `ExamPaperPreview` contains zero `ABET ACCREDITED`, `SEMESTER I`, or `Page 1 of 1` text (component test verified).
  - Mixed MCQ + Short Answer practice session reaches `100% Complete` after typing text, keeps `percent: 100` for the MCQ, and displays `"1 written response"` + `"1 of 1 Auto-Graded Correct"` + model answer (unit + component tests verified).
  - Web tests (`12/12` files, `88/88` tests), web typecheck, web production build, and root ESLint all exited `0`.
- **Deviations / blockers:** Initial test run failed 2 assertions in `practice.test.tsx` (existing test expected `/Total Score/i` and new test checked `'100%'` instead of `'100% Complete'`); kept `'Total Score (Auto-Graded)'` label for clarity + backward compatibility, updated new assertion to `/100% Complete/i`, and re-ran to green. Also removed `[Page 1 of 1]` from `AnswerKeyPreview.tsx` footer for consistency. No `apps/api/` or `docs/` files modified.

### TASK-08 — Complete Missing PRD UI Flows & Remove Dead UI Controls

- **Files created:**
  - `apps/web/src/features/questions/QuestionVersionHistoryModal.tsx`
- **Files modified:**
  - `apps/web/src/features/topics/AddTopicDrawer.tsx`
  - `apps/web/src/features/topics/TopicHierarchyTree.tsx`
  - `apps/web/src/features/topics/useProjectTopics.ts`
  - `apps/web/src/features/generation/QualityInvariantsSection.tsx`
  - `apps/web/src/features/generation/TopicTargetsSection.tsx`
  - `apps/web/src/features/generation/PresetArchetypeGrid.tsx`
  - `apps/web/src/features/generation/useGenerationStudio.ts`
  - `apps/web/src/features/resources/ResourcesTable.tsx`
  - `apps/web/src/features/resources/useProjectResources.ts`
  - `apps/web/src/features/questions/QuestionInspectorPane.tsx`
  - `apps/web/src/features/questions/useQuestionsBank.ts`
  - `apps/web/src/app/pages/{ProjectTopicsPage,ProjectGenerationPage,ProjectResourcesPage,ProjectQuestionsPage}.tsx`
  - `apps/web/test/{topics,generation,questions,resources}.test.tsx`
  - Prettier formatted 14 previously modified files under `apps/api/` and `apps/web/` (see §4).
- **Actual behavior implemented:**
  - Removed unwired `Pedagogical Depth (Bloom's Taxonomy)` and `Primary Corroborating Source` `<select>` controls and unused props/state from `AddTopicDrawer.tsx`, `useProjectTopics.ts`, and `ProjectTopicsPage.tsx`.
  - Removed unwired `requireCitationAnchors` checkbox/state from `QualityInvariantsSection.tsx`, `useGenerationStudio.ts`, and `ProjectGenerationPage.tsx` (also updated determinism label to `Temp: 0.20, Seed: 42`).
  - Replaced `module.chunk_count ?? 12` with `module.chunk_count ?? 0` in `TopicTargetsSection.tsx`.
  - Replaced the misleading local-only `"Cancel"` processing button with a non-mutating `"Running..."` status indicator in `ResourcesTable.tsx` and removed `handleCancelProcessingLocally` from `useProjectResources.ts` / `ProjectResourcesPage.tsx`.
  - Fixed stale `"Grounding Subordination Invariant (PRD §11 & §25):"` text to `"Grounding Subordination Rule:"` in `PresetArchetypeGrid.tsx`.
  - Created `QuestionVersionHistoryModal.tsx` using shared `Modal` + `Icon`, handling loading/error/empty states and sorting versions newest-first (`version_number`, `origin`, `created_at`, `question_text`, options with `KEY` badge, `model_answer`). Wired `"History"` button (`Icon name="replay"`) in `QuestionInspectorPane.tsx` and `handleOpenVersionHistory` (`GET /questions/:questionId/versions`) in `useQuestionsBank.ts` + mounted modal in `ProjectQuestionsPage.tsx`.
  - Wired `"Archive"` button in `QuestionInspectorPane.tsx` calling `handleArchiveQuestion` (`PATCH /questions/:questionId` with `{ archived_at }`) with optimistic removal, cache sync, toast feedback, and rollback on failure.
  - Added inline `Modal`-backed Topic Rename / Edit (`edit` icon) on both module and subtopic rows in `TopicHierarchyTree.tsx` wired to `handleRenameTopic` (`PATCH /topics/:topicId`) in `useProjectTopics.ts` with optimistic update, rollback on failure, and toast feedback.
  - Added sibling `"Archive"` (`archive` icon) button on non-system preset cards in `PresetArchetypeGrid.tsx` (avoiding nested `<button>` tags) wired to `handleArchivePreset` (`POST /presets/:presetId/archive`) in `useGenerationStudio.ts` with rollback and toast feedback.
  - Added 5 new component tests across `topics.test.tsx`, `generation.test.tsx` (`+2`), and `questions.test.tsx` (`+2`), plus updated `topics.test.tsx`, `generation.test.tsx`, and `resources.test.tsx` assertions for removed dead controls.
- **Design followed:** Dead control removal and archive-first PRD UI flows backed by existing REST endpoints using custom `Icon` + shared `Modal` per `IMPLEMENTATION_PLAN.md` §4 and prompt `08`.
- **Acceptance criteria evidence:**
  - Unwired Bloom/Source dropdowns, `requireCitationAnchors`, fake `?? 12`, and misleading processing `"Cancel"` are all removed (verified via tests).
  - `QuestionVersionHistoryModal` renders versions newest-first; `History` & `Archive` buttons work in `QuestionInspectorPane`.
  - Topic Rename modal updates tree headings via `handleRenameTopic`.
  - Custom Preset Archive calls `onArchivePreset` without loading the preset.
  - Web tests (`12/12` files, `93/93` tests), web typecheck, production build (`6.41s`), ESLint, and Prettier on `apps packages supabase scripts tests` all exited `0`.
- **Deviations / blockers:**
  - Used existing `Icon name="replay"` instead of `"clock"` (not in `IconName` union).
  - Initial `format:check` passed ESLint/typecheck/build and flagged 14 code/test files we edited plus 12 untracked Markdown files (`CODE_REVIEW.md`, `IMPLEMENTATION_PLAN.md`, `IMPLEMENTATION_PLAN_prompts/*.md`, `IMPLEMENTATION_REPORT.md`). Formatted all 14 code/test files and verified `prettier --check apps packages supabase scripts tests` exits `0`. Left the reviewer's untracked plan/review `.md` files untouched.
  - No `apps/api/` behavior or `docs/` files modified.

### TASK-09 — Reproducible A0–A4 Ablation Harness, Cleanup & Approved Docs Alignment

- **Files created:**
  - `apps/api/src/scripts/ablation-dataset.sample.json`
- **Files modified:**
  - `apps/api/src/scripts/benchmark-ablation.ts`
  - `apps/api/src/ai/providers/gemini-provider.ts`
  - `apps/api/test/ollama-resilience.test.ts`
  - `supabase/seed.sql`
  - Approved `docs/*`: `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, `docs/API_SPEC.md`, `docs/HANDOVER_GUIDE.md`, `docs/DEPLOYMENT_GUIDE.md`, `docs/ABLATION_RESULTS_DEFENSE_README.md`, `docs/decisions/ADR-001-dual-engine-inference-and-fallback-abolition.md`, `docs/decisions/ADR-002-validation-pipeline-and-pgvector-rag.md`, `docs/research_paper.tex`, `docs/LOG.md`
- **Actual behavior implemented:**
  - Created `apps/api/src/scripts/ablation-dataset.sample.json` with 3 CS curriculum chunks (Operating Systems / Banker's Algorithm, Distributed Consensus / Raft, Virtual Memory / Thrashing) and labeled `A0`–`A4` evaluation samples including near-duplicate `A0` and `A3` pairs.
  - Refactored `apps/api/src/scripts/benchmark-ablation.ts` (removed stale `PRD §28` comment; added `--stage A0|A1|A2|A3|A4|ALL`, `--dataset`, `--live`, `--provider`, `--model`, `--count`, `--no-embeddings`, `--out`; defaulted `useEmbeddings` on when Ollama probe succeeds with graceful lexical + normalized-stem trigram fallback; resolved relative `--dataset` / `--out` paths from `INIT_CWD` with `mkdir(..., { recursive: true })`; kept production `DUPLICATE_THRESHOLD = 0.82` unchanged; logged `cpu_info`, `ram_gb`, `node_version`, `provider`, `model`, `timestamp`, `avgGrounding`, `avgLatencyMs`, `bloomCompliancePct`, `structuralPassPct`, `duplicateRatePct`, `embeddingDuplicateRatePct`, `maxPairwiseSimilarity`, `yieldPct`, and `itemDiagnostics`).
  - Replaced deprecated `text-embedding-004` HTTP request inside `GeminiProvider.embed()` with an immediate error matching `GroqProvider.embed()`; updated `apps/api/test/ollama-resilience.test.ts` to assert no `fetch` occurs and match the explicit error message.
  - Updated `supabase/seed.sql` comment to document idempotent migration-based seeding in `supabase/migrations/202610120002_generation_and_questions.sql`.
  - With explicit user approval (`"You are approved to update docs/*"`), reconciled all approved docs (`PRD.md`, `SYSTEM_DESIGN.md`, `DATABASE_DESIGN.md`, `API_SPEC.md`, `HANDOVER_GUIDE.md`, `DEPLOYMENT_GUIDE.md`, `ABLATION_RESULTS_DEFENSE_README.md`, `ADR-001`, `ADR-002`) with exact implemented paths, 9 migrations, `202612250001_storage_owner_rls.sql`, `WEB_ORIGIN` allowlist, `VITE_API_URL`, PYQ `bypass_cache`/`is_fallback`, `status_counts`, `MAX_VALIDATION_RETRIES = 2`, distractor cosine-band `[0.35, 0.80]`, and new UI flows. Added transparent codebase alignment comments in `docs/research_paper.tex` **without fabricating or modifying any measured empirical metrics**. Prepended `[2026-12-25]` entry to `docs/LOG.md`.
- **Design followed:** Exact CLI flags, offline sample corpus, graceful embedding fallback, `GeminiProvider.embed` cleanup, `seed.sql` pointer, and non-fabricated `research_paper.tex` governance per `IMPLEMENTATION_PLAN.md` §4 and prompt `09`.
- **Acceptance criteria evidence:**
  - `corepack pnpm benchmark:ablation` ran across `A0`–`A4` with live local Ollama embeddings: `A0 dupPct=50% embDupPct=50% maxSim=1 yieldPct=50%`; `A3 dupPct=50% embDupPct=50% maxSim=0.949`; `A4 dupPct=0% embDupPct=0% maxSim=0.588 bloomPct=100% structPct=100% yieldPct=100%`.
  - `corepack pnpm benchmark:ablation -- --no-embeddings --out .tmp-ablation-check.json` ran cleanly in fallback mode (`A0 dupPct=50% maxSim=1`), wrote structured JSON report to repo root, and exited `0`.
  - `GeminiProvider.embed()` verified via unit test not to call `fetch` or `text-embedding-004`.
  - `supabase/seed.sql` accurately documents migration-based seeding.
  - Full repo verification (`lint`, `typecheck`, `test`, `build`, `test:e2e`, and Prettier on `apps packages supabase scripts tests`) all exited `0`.
- **Deviations / blockers:**
  - First `--out` run exposed that `pnpm --filter @groundq/api exec` changes `cwd` to `apps/api`; fixed using `process.env.INIT_CWD || process.cwd()` and `mkdir(..., { recursive: true })`, then re-ran cleanly (exit `0`).
  - Root `corepack pnpm format:check` exited `1` solely due to 12 untracked Markdown review/plan/report files (`CODE_REVIEW.md`, `IMPLEMENTATION_PLAN.md`, `IMPLEMENTATION_PLAN_prompts/*.md`, `IMPLEMENTATION_REPORT.md`); all project files under `apps packages supabase scripts tests` pass Prettier (exit `0`).

## 4. Tests and verification performed

| Command / test                                                                                                           | Task(s)   | Result                                                   | Notes                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------ | --------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `corepack pnpm --filter @groundq/api test; ... typecheck; ... lint` (initial run)                                        | `TASK-01` | PARTIAL (test=1, typecheck=0, lint=0)                    | New `upload-init` test sent `resource_kind: 'NOTES'` (400 validation error); typecheck & lint passed                                                                  |
| `corepack pnpm --filter @groundq/api test` (after fixing test payload to `'STUDY_MATERIAL'`)                             | `TASK-01` | PASS (exit 0)                                            | `Test Files 12 passed (12)`, `Tests 111 passed (111)` including `test/security-hardening.test.ts` (`9/9`)                                                             |
| `corepack pnpm --filter @groundq/api typecheck`                                                                          | `TASK-01` | PASS (exit 0)                                            | 0 TypeScript errors                                                                                                                                                   |
| `corepack pnpm lint`                                                                                                     | `TASK-01` | PASS (exit 0)                                            | 0 ESLint errors or warnings (note: test file later updated `'NOTES'` → `'STUDY_MATERIAL'` only)                                                                       |
| `corepack pnpm --filter @groundq/contracts build`                                                                        | `TASK-02` | PASS (exit 0)                                            | Rebuilt `@groundq/contracts` cleanly                                                                                                                                  |
| `corepack pnpm --filter @groundq/api test`                                                                               | `TASK-02` | PASS (exit 0)                                            | `Test Files 12 passed (12)`, `Tests 116 passed (116)` including `test/pyq-analyzer.test.ts` (`7/7`)                                                                   |
| `corepack pnpm typecheck`                                                                                                | `TASK-02` | PASS (exit 0)                                            | 0 errors across `@groundq/contracts`, `@groundq/api`, `@groundq/web`                                                                                                  |
| `corepack pnpm lint`                                                                                                     | `TASK-02` | PASS (exit 0)                                            | 0 ESLint errors or warnings                                                                                                                                           |
| `corepack pnpm --filter @groundq/api test; ... typecheck; ... lint` (initial run)                                        | `TASK-03` | PARTIAL (test=0, typecheck=2, lint=0)                    | Narrowing error on `parentTopicId` in `services/topics/persistence.ts`                                                                                                |
| `corepack pnpm --filter @groundq/api test`                                                                               | `TASK-03` | PASS (exit 0)                                            | `Test Files 13 passed (13)`, `Tests 120 passed (120)` including `test/topics-inference.test.ts` (`4/4`)                                                               |
| `corepack pnpm --filter @groundq/api typecheck`                                                                          | `TASK-03` | PASS (exit 0)                                            | 0 TypeScript errors after `resolvedParentId` narrowing fix                                                                                                            |
| `corepack pnpm lint`                                                                                                     | `TASK-03` | PASS (exit 0)                                            | 0 ESLint errors or warnings                                                                                                                                           |
| `corepack pnpm --filter @groundq/contracts build`                                                                        | `TASK-04` | PASS (exit 0)                                            | Rebuilt `@groundq/contracts` with PDF/DOCX/PPTX-only schemas                                                                                                          |
| `corepack pnpm test`                                                                                                     | `TASK-04` | PASS (exit 0)                                            | `207/207` passed (`@groundq/contracts`: `5/5`, `@groundq/api`: `120/120`, `@groundq/web`: `82/82`)                                                                    |
| `corepack pnpm typecheck`                                                                                                | `TASK-04` | PASS (exit 0)                                            | 0 TypeScript errors across all 3 packages                                                                                                                             |
| `corepack pnpm build`                                                                                                    | `TASK-04` | PASS (exit 0)                                            | All 3 packages built cleanly; Vite bundle built in `6.63s`                                                                                                            |
| `corepack pnpm lint`                                                                                                     | `TASK-04` | PASS (exit 0)                                            | 0 ESLint errors or warnings                                                                                                                                           |
| `corepack pnpm --filter @groundq/api test`                                                                               | `TASK-05` | PASS (exit 0)                                            | `Test Files 13 passed (13)`, `Tests 124 passed (124)` (+1 validator test, +3 generation tests)                                                                        |
| `corepack pnpm --filter @groundq/api typecheck`                                                                          | `TASK-05` | PASS (exit 0)                                            | 0 TypeScript errors                                                                                                                                                   |
| `corepack pnpm lint`                                                                                                     | `TASK-05` | PASS (exit 0)                                            | 0 ESLint errors or warnings                                                                                                                                           |
| `corepack pnpm --filter @groundq/api test`                                                                               | `TASK-06` | PASS (exit 0)                                            | `Test Files 14 passed (14)`, `Tests 128 passed (128)` including `test/persistence-safety.test.ts` (`4/4`)                                                             |
| `corepack pnpm --filter @groundq/api typecheck`                                                                          | `TASK-06` | PASS (exit 0)                                            | 0 TypeScript errors                                                                                                                                                   |
| `corepack pnpm lint`                                                                                                     | `TASK-06` | PASS (exit 0)                                            | 0 ESLint errors or warnings                                                                                                                                           |
| `corepack pnpm --filter @groundq/web test; ... typecheck; ... build; ... lint` (initial run)                             | `TASK-07` | PARTIAL (test=1, typecheck=0, build=0, lint=0)           | 2 assertions in `practice.test.tsx` (`Total Score` label & `100% Complete` text)                                                                                      |
| `corepack pnpm --filter @groundq/web test`                                                                               | `TASK-07` | PASS (exit 0)                                            | `Test Files 12 passed (12)`, `Tests 88 passed (88)`                                                                                                                   |
| `corepack pnpm --filter @groundq/web typecheck`                                                                          | `TASK-07` | PASS (exit 0)                                            | 0 TypeScript errors                                                                                                                                                   |
| `corepack pnpm --filter @groundq/web build`                                                                              | `TASK-07` | PASS (exit 0)                                            | Vite production bundle built in `6.95s`                                                                                                                               |
| `corepack pnpm lint`                                                                                                     | `TASK-07` | PASS (exit 0)                                            | 0 ESLint errors or warnings                                                                                                                                           |
| `corepack pnpm --filter @groundq/web test; ... typecheck; ... build; ... lint; corepack pnpm format:check` (initial run) | `TASK-08` | PARTIAL (test=1, typecheck=2, build=2, lint=0, format=1) | `IconName` `"clock"` → `"replay"`; `topics.test.tsx` `findByRole('heading')`; Prettier formatted 14 code/test files                                                   |
| `corepack pnpm --filter @groundq/web test`                                                                               | `TASK-08` | PASS (exit 0)                                            | `Test Files 12 passed (12)`, `Tests 93 passed (93)`                                                                                                                   |
| `corepack pnpm --filter @groundq/web typecheck`                                                                          | `TASK-08` | PASS (exit 0)                                            | 0 TypeScript errors                                                                                                                                                   |
| `corepack pnpm --filter @groundq/web build`                                                                              | `TASK-08` | PASS (exit 0)                                            | Vite production bundle built in `6.41s`                                                                                                                               |
| `corepack pnpm lint`                                                                                                     | `TASK-08` | PASS (exit 0)                                            | 0 ESLint errors or warnings                                                                                                                                           |
| `corepack pnpm exec prettier --check apps packages supabase scripts tests`                                               | `TASK-08` | PASS (exit 0)                                            | All code/config/test files conform to Prettier style (untracked `.md` plan/review files left untouched)                                                               |
| `corepack pnpm benchmark:ablation`                                                                                       | `TASK-09` | PASS (exit 0)                                            | Ollama embeddings reachable: `A0 dupPct=50% embDupPct=50% maxSim=1`, `A1 bloomPct=100%`, `A3 dupPct=50% maxSim=0.949`, `A4 dupPct=0% maxSim=0.588 yieldPct=100%`      |
| `corepack pnpm benchmark:ablation -- --no-embeddings --out .tmp-ablation-check.json` (initial run)                       | `TASK-09` | FAIL (exit 1)                                            | Relative `--out` resolved under `apps/api/apps/api/...` (`ENOENT`); fixed with `INIT_CWD` + `mkdir(..., { recursive: true })`                                         |
| `corepack pnpm benchmark:ablation -- --no-embeddings --out .tmp-ablation-check.json`                                     | `TASK-09` | PASS (exit 0)                                            | Fallback mode: `A0 dupPct=50% maxSim=1`; structured JSON report written cleanly and temp file deleted                                                                 |
| `corepack pnpm exec prettier --check apps packages supabase scripts tests`                                               | `TASK-09` | PASS (exit 0)                                            | All project code/config/test files conform to Prettier style                                                                                                          |
| `corepack pnpm format:check`                                                                                             | `TASK-09` | FAIL (exit 1)                                            | Only 12 untracked review/plan/report `.md` files flagged (`CODE_REVIEW.md`, `IMPLEMENTATION_PLAN.md`, `IMPLEMENTATION_PLAN_prompts/*.md`, `IMPLEMENTATION_REPORT.md`) |
| `corepack pnpm lint`                                                                                                     | `TASK-09` | PASS (exit 0)                                            | 0 ESLint errors or warnings                                                                                                                                           |
| `corepack pnpm typecheck`                                                                                                | `TASK-09` | PASS (exit 0)                                            | 0 errors across `@groundq/contracts`, `@groundq/api`, `@groundq/web`                                                                                                  |
| `corepack pnpm test`                                                                                                     | `TASK-09` | PASS (exit 0)                                            | `226/226` passed (`@groundq/contracts`: `1` file / `5` tests, `@groundq/api`: `14` files / `128` tests, `@groundq/web`: `12` files / `93` tests)                      |
| `corepack pnpm build`                                                                                                    | `TASK-09` | PASS (exit 0)                                            | All 3 packages built cleanly; Vite production bundle built in `6.62s`                                                                                                 |
| `corepack pnpm test:e2e`                                                                                                 | `TASK-09` | PASS (exit 0)                                            | `4/4` Playwright E2E tests passed in `16.1s`                                                                                                                          |

## 5. Checks not run

| Check                                                                                   | Reason                                                                                                                          |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Live Supabase migration apply (`supabase db push`)                                      | Local execution only; `202612250001_storage_owner_rls.sql` must be applied to hosted Supabase project                           |
| Live LLM benchmark refresh (`benchmark:ablation -- --live --provider ollama --out ...`) | Full live empirical evaluation for `docs/research_paper.tex` tables requires extended CPU/GPU runtime outside unit verification |

## 6. Deviations and decisions

| Plan instruction                                                            | Actual behavior                                                                                   | Reason                                                                                              | Reviewer decision needed? |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------- |
| Allow `localhost`/`127.0.0.1` when `nodeEnv !== 'production'`               | Also restricts protocol to `http:` or `https:`                                                    | Rejects malformed/non-web schemes like `file://localhost` while keeping local dev unchanged         | No                        |
| `isAllowedOrigin` return `true` only on exact match or non-prod localhost   | Also permits `'*'` in non-production only (still rejected in `production`)                        | Avoids breaking any local dev config while strictly rejecting `WEB_ORIGIN='*'` in production        | No                        |
| `setCachedPyqPattern(..., 'heuristic')` positional shorthand in prompt `02` | `setCachedPyqPattern(resourceId, pattern, projectId, { provider, model, source })` options object | Preserves backward compatibility with existing callers/tests and carries `provider`/`model` cleanly | No                        |
| Persist PYQ pattern to `resource_processing_runs.metadata`                  | Skips DB overwrite when `pattern.is_fallback === true`                                            | Prevents a transient AI failure from clobbering a previously persisted valid AI pattern             | No                        |

## 7. Known issues, limitations, and risks

- `supabase/migrations/202612250001_storage_owner_rls.sql` has not yet been applied to the hosted Supabase database; until applied, existing broad `storage.objects` policies remain active in production.
- Legacy unprefixed Storage objects remain readable by backend background processing (`createSupabaseAdminClient()`), not directly by browser clients under the new RLS policy.
- Preview deployments on Vercel (e.g., `*.vercel.app` preview URLs) must be explicitly listed in the comma-separated `WEB_ORIGIN` environment variable.
- `docs/research_paper.tex` empirical tables still reflect Review-II study figures (explicitly flagged in comments) and should be refreshed using `corepack pnpm benchmark:ablation -- --live --provider ollama --out report.json` before external submission.
- Root `corepack pnpm format:check` flags the 12 untracked `.md` plan/review/report files (`CODE_REVIEW.md`, `IMPLEMENTATION_PLAN.md`, `IMPLEMENTATION_PLAN_prompts/*.md`, `IMPLEMENTATION_REPORT.md`); tracked code/config/test files all pass Prettier (`exit 0`).

## 8. Final change summary

- **Files created (`TASK-01`):**
  - `supabase/migrations/202612250001_storage_owner_rls.sql`
  - `apps/api/test/security-hardening.test.ts`
  - `IMPLEMENTATION_REPORT.md`
- **Files created (`TASK-03`):**
  - `apps/api/test/topics-inference.test.ts`
- **Files created (`TASK-06`):**
  - `apps/api/test/persistence-safety.test.ts`
- **Files created (`TASK-08`):**
  - `apps/web/src/features/questions/QuestionVersionHistoryModal.tsx`
- **Files modified (`TASK-01`):**
  - `apps/api/src/app.ts`
  - `apps/api/src/routes/resources/upload.ts`
- **Files modified (`TASK-02`):**
  - `packages/contracts/src/generation/index.ts`
  - `apps/api/src/services/pyq/cache.ts`
  - `apps/api/src/services/pyq/heuristic-parser.ts`
  - `apps/api/src/services/pyq-analyzer.ts`
  - `apps/api/src/routes/resources/processing.ts`
  - `apps/api/test/pyq-analyzer.test.ts`
- **Files modified (`TASK-03`):**
  - `apps/api/src/lib/text-constants.ts`
  - `apps/api/src/routes/topics.ts`
  - `apps/api/src/services/topics/persistence.ts`
- **Files modified (`TASK-04`):**
  - `packages/contracts/src/resources/index.ts`
  - `packages/contracts/test/contracts.test.ts`
  - `apps/web/src/types/domain.ts`
  - `apps/web/src/features/resources/UploadResourceModal.tsx`
  - `apps/web/src/features/resources/ResourcesTable.tsx`
  - `apps/web/src/features/resources/useProjectResources.ts`
  - `apps/web/src/features/topics/useProjectTopics.ts`
  - `apps/web/src/features/generation/useGenerationStudio.ts`
  - `apps/web/test/resources.test.tsx`
  - `apps/web/test/topics.test.tsx`
  - `apps/web/test/generation.test.tsx`
- **Files modified (`TASK-05`):**
  - `apps/api/src/ai/providers/ollama-provider.ts`
  - `apps/api/src/services/generation/synthesizer.ts`
  - `apps/api/src/services/generation/chunk-selector.ts`
  - `apps/api/src/services/validation/checks.ts`
  - `apps/api/src/services/question-validator.ts`
  - `apps/api/src/services/question-generator.ts`
  - `apps/api/src/services/generation/regenerator.ts`
  - `apps/api/test/question-validator.test.ts`
  - `apps/api/test/generation.test.ts`
- **Files modified (`TASK-06`):**
  - `apps/api/src/services/resource-processor.ts`
  - `apps/api/src/services/generation/chunk-selector.ts`
  - `apps/api/src/services/generation/persistence.ts`
  - `apps/api/src/services/validation/persistence.ts`
  - `apps/api/src/routes/resources/processing.ts`
  - `apps/api/src/routes/questions/queries.ts`
  - `apps/api/src/routes/generation-runs.ts`
- **Files modified (`TASK-07`):**
  - `apps/web/src/features/export/export-serializers.ts`
  - `apps/web/src/features/export/useExportStudio.ts`
  - `apps/web/src/app/pages/ProjectExportStudioPage.tsx`
  - `apps/web/src/features/export/AnswerKeyPreview.tsx`
  - `apps/web/src/features/export/ExamPaperPreview.tsx`
  - `apps/web/src/features/practice/practice-utils.ts`
  - `apps/web/src/features/practice/usePracticeSession.ts`
  - `apps/web/src/features/practice/PracticeScorecardView.tsx`
  - `apps/web/test/export-serializers.test.ts`
  - `apps/web/test/export.test.tsx`
  - `apps/web/test/practice-utils.test.ts`
  - `apps/web/test/practice.test.tsx`
- **Files modified (`TASK-08`):**
  - `apps/web/src/features/topics/AddTopicDrawer.tsx`
  - `apps/web/src/features/topics/TopicHierarchyTree.tsx`
  - `apps/web/src/features/topics/useProjectTopics.ts`
  - `apps/web/src/features/generation/QualityInvariantsSection.tsx`
  - `apps/web/src/features/generation/TopicTargetsSection.tsx`
  - `apps/web/src/features/generation/PresetArchetypeGrid.tsx`
  - `apps/web/src/features/generation/useGenerationStudio.ts`
  - `apps/web/src/features/resources/ResourcesTable.tsx`
  - `apps/web/src/features/resources/useProjectResources.ts`
  - `apps/web/src/features/questions/QuestionInspectorPane.tsx`
  - `apps/web/src/features/questions/useQuestionsBank.ts`
  - `apps/web/src/app/pages/ProjectTopicsPage.tsx`
  - `apps/web/src/app/pages/ProjectGenerationPage.tsx`
  - `apps/web/src/app/pages/ProjectResourcesPage.tsx`
  - `apps/web/src/app/pages/ProjectQuestionsPage.tsx`
  - `apps/web/test/topics.test.tsx`
  - `apps/web/test/generation.test.tsx`
  - `apps/web/test/questions.test.tsx`
  - `apps/web/test/resources.test.tsx`
- **Files created (`TASK-09`):**
  - `apps/api/src/scripts/ablation-dataset.sample.json`
- **Files modified (`TASK-09`):**
  - `apps/api/src/scripts/benchmark-ablation.ts`
  - `apps/api/src/ai/providers/gemini-provider.ts`
  - `apps/api/test/ollama-resilience.test.ts`
  - `supabase/seed.sql`
  - `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, `docs/API_SPEC.md`, `docs/HANDOVER_GUIDE.md`, `docs/DEPLOYMENT_GUIDE.md`, `docs/ABLATION_RESULTS_DEFENSE_README.md`, `docs/decisions/ADR-001-dual-engine-inference-and-fallback-abolition.md`, `docs/decisions/ADR-002-validation-pipeline-and-pgvector-rag.md`, `docs/research_paper.tex`, `docs/LOG.md`
- **Files deleted:** None
- **Git status / diff summary:** All `TASK-01`–`TASK-09` changes applied cleanly across `supabase/`, `packages/contracts/`, `apps/api/`, `apps/web/`, and approved `docs/*` files.

## 9. Handoff to independent reviewer

- **Suggested verification focus (Stage 4 `implementation-verify`):** Verify `202612250001_storage_owner_rls.sql`, `isAllowedOrigin` in production, `upload-init` owner prefixing, PYQ heuristic cache isolation, `persistInferredTopics` idempotency, PYQ topic calibration + `computeActiveTopicMap`, `MAX_VALIDATION_RETRIES=2` gating + distractor cosine-band `[0.35, 0.80]`, safe reprocess chunk retention, atomic `PROCESSING` transition, `current_version_id` ordering, `updateRunCounters`/`status_counts` consistency, Export `orderedQuestions` + Variant B shuffle, Practice subjective scoring, Version History/Archive/Topic Rename/Preset Archive UI flows, `benchmark-ablation.ts` (`A0`–`A4` + `--no-embeddings --out`), `GeminiProvider.embed()` removal, `supabase/seed.sql`, and approved `docs/*` reconciliation.
- **Remaining blockers:** None for code implementation. Operational follow-ups: apply `202612250001_storage_owner_rls.sql` to hosted Supabase during deployment; optionally run `benchmark:ablation -- --live --out report.json` to refresh `docs/research_paper.tex` empirical tables.
- **Overall completion rationale:** `COMPLETE` — All 9 tasks (`TASK-01`–`TASK-09`) implemented, approved docs aligned, `docs/LOG.md` updated, and full verification suite green.
