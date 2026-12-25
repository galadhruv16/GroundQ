# Implementation Plan: GroundQ Security, PYQ/Notes Pipeline, Local LLM Accuracy & Publication Readiness

- **Created:** 2026-12-25
- **Repository / baseline:** `D:\QuestionGeneration` (branch `main`, commit `8b1d625`, clean working tree)
- **Inputs:** `CODE_REVIEW.md` (`REV-001`–`REV-018`), user request (`/implementation-cycle` full review, PYQ + notes check, PRD/docs audit, local LLM accuracy & research paper readiness)
- **Plan owner:** Reviewer / architect agent

## 1. Goal and scope

### Goal

Resolve all verified security, data-integrity, PYQ/notes pipeline, local LLM accuracy, Export/Practice, and PRD alignment defects identified in `CODE_REVIEW.md`, and establish a reproducible 5-stage ($A_0$–$A_4$) evaluation harness so GroundQ is safe to deliver and ready for empirical research-paper benchmarking.

### In scope

- Fix cross-tenant Supabase Storage RLS exposure and tighten CORS allowlist (`REV-001`, `REV-010`).
- Fix PYQ analysis cache poisoning, heuristic parser floors, timeouts, fallback visibility, and Generation Studio blueprint mapping (`REV-002`).
- Fix topic inference PYQ exclusion, >1,000-row chunk fetching, idempotent re-inference, parent `chunk_topics` links, and `'operating system'` false brand rejection (`REV-003`, `REV-015`).
- Fix frontend Ollama defaults (`mistral:latest`), `is_fallback` telemetry, and upload contracts/UI alignment with Storage PDF/DOCX/PPTX (`REV-004`, `REV-012`).
- Implement validation-driven retry/rejection gating ($R_{\max}=2$), distractor cosine-band check, dynamic Ollama `num_ctx`, expanded local excerpt budgets, lower local temperature, Bloom operational verb rubrics, and topic-weight-respecting chunk selection (`REV-005`, `REV-006`, `REV-007`).
- Preserve `question_source_refs` on reprocess, fix `current_version_id` ordering, stop spurious `duplicate_matches` inserts, order `validation_runs`, make `PROCESSING` transition atomic, and reconcile `accepted_count`/`review_count` semantics (`REV-009`, `REV-013`, `REV-014`, `REV-018`).
- Fix Export Studio Answer Key numbering + Variant B MCQ option shuffle + hardcoded header/footer labels, and Practice Studio subjective answer counting/scoring (`REV-011`, `REV-016`, `REV-018`).
- Remove/wire dead UI controls and add missing PRD-promised UI flows (Question Version History viewer, Question Archive action, Topic Rename/Edit, Custom Preset Archive) (`REV-017`).
- Upgrade `benchmark-ablation.ts` into a reproducible $A_0$–$A_4$ CLI harness, clean up stale stubs/dead code (`supabase/seed.sql`, `GeminiProvider.embed()`), and prepare documentation updates (**authoritative `docs/` edits gated on explicit user approval per `AGENTS.md`**) (`REV-008`, `REV-018`).

### Out of scope

- OCR or image/scanned-PDF transcription pipelines (explicitly excluded by GroundQ V1).
- Automated essay grading, persisted student submissions, adaptive learning, or tutoring chatbots.
- Microservices, ORMs (Prisma/Drizzle), Redis/Kafka/RabbitMQ, or Kubernetes.
- In-app research or ablation benchmarking dashboard UI.
- Fabricating research-paper metrics (all manuscript tables must be updated strictly after re-running the benchmark harness on real hardware).

## 2. Verified current state

| ID        | Observation / finding                                                                                           | Evidence                                                                                                        | Planned response                           |
| --------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `REV-001` | Cross-tenant Storage RLS exposure (`bucket_id = 'resources'` only)                                              | `supabase/migrations/202610120001_storage_bucket_setup.sql:36-50`                                               | `TASK-01`                                  |
| `REV-002` | PYQ cache poisoning, 30s timeout, fake MCQ floors, dropped topic/theme mapping                                  | `pyq-analyzer.ts:61-64,161,354`, `heuristic-parser.ts:144-148`, `useGenerationStudio.ts:171-183`                | `TASK-02`, `TASK-04`                       |
| `REV-003` | `topics/infer` leaks PYQs, 1,000-row cap, `23505` crash on re-run, no parent `chunk_topics`                     | `routes/topics.ts:250-264`, `services/topics/persistence.ts:52-73,132-139`                                      | `TASK-03`                                  |
| `REV-004` | UI defaults to `gemini`, sends `qwen2.5:7b` for Ollama, hides `is_fallback`                                     | `domain.ts:192-215`, `useProjectResources.ts:162-163`, `useProjectTopics.ts:68-69`                              | `TASK-04`                                  |
| `REV-005` | Validator `FAIL` never triggers retry/rejection                                                                 | `question-generator.ts:494-567`, `regenerator.ts:300-353`                                                       | `TASK-05`                                  |
| `REV-006` | `num_ctx: 2048` truncation, 550/280-char excerpts, temp 0.35, missing Bloom rubrics                             | `ollama-provider.ts:80`, `question-generator.ts:449-456`, `synthesizer.ts:357-387`                              | `TASK-05`                                  |
| `REV-007` | Stratum overrides mapped topic weights; overwrites `target.topicId`; phantom `25` weight                        | `chunk-selector.ts:210-278`, `useGenerationStudio.ts:517-521`                                                   | `TASK-04`, `TASK-05`                       |
| `REV-008` | `research_paper.tex` vs code & `benchmark-ablation.ts` gap (`0%` A0 dup rate)                                   | `docs/research_paper.tex`, `benchmark-ablation.ts:1-330`                                                        | `TASK-09`                                  |
| `REV-009` | Reprocess deletes `resource_chunks` cascading `question_source_refs` & `chunk_topics`                           | `resource-processor.ts:297-306`                                                                                 | `TASK-06`                                  |
| `REV-010` | CORS allows any `https://*.vercel.app` with `credentials: true`                                                 | `apps/api/src/app.ts:7-32`                                                                                      | `TASK-01`                                  |
| `REV-011` | Export Answer Key Q# mismatch; Variant B skips MCQ option shuffle                                               | `export-serializers.ts:103-147`, `AnswerKeyPreview.tsx:76-101`, `useExportStudio.ts:158-163`                    | `TASK-07`                                  |
| `REV-012` | Contracts/UI accept `.doc`/`.ppt`/images rejected by Storage; dead OCR badges                                   | `packages/contracts/src/resources/index.ts:46-84`, `UploadResourceModal.tsx:29,108`, `ResourcesTable.tsx:65-70` | `TASK-04`                                  |
| `REV-013` | `updateRunCounters` conflicts with generation-time `accepted_count`/`review_count`                              | `generation/persistence.ts:28-57`, `question-generator.ts:598-602`                                              | `TASK-06`                                  |
| `REV-014` | `current_version_id` updated before options; unordered `validation_runs`; spurious `duplicate_matches`          | `generation/persistence.ts:154-184`, `queries.ts:53-67`, `validation/persistence.ts:55-68`                      | `TASK-06`                                  |
| `REV-015` | `'operating system'` blocked in `DISALLOWED_BRANDS`                                                             | `text-constants.ts:16`                                                                                          | `TASK-03`                                  |
| `REV-016` | Practice Studio ignores `freeResponseAnswers` in progress & scoring                                             | `usePracticeSession.ts:390-393`, `practice-utils.ts:81-118`                                                     | `TASK-07`                                  |
| `REV-017` | Dead UI controls & missing PRD-promised UI flows                                                                | `AddTopicDrawer.tsx`, `QualityInvariantsSection.tsx`, `useProjectResources.ts`, `QuestionInspectorPane.tsx`     | `TASK-08`                                  |
| `REV-018` | Drift: `seed.sql`, `GeminiProvider.embed()`, non-atomic `PROCESSING`, `?? 12`, hardcoded paper labels, doc refs | Multiple files (see `CODE_REVIEW.md`)                                                                           | `TASK-06`, `TASK-07`, `TASK-08`, `TASK-09` |

## 3. Relevant architecture and constraints

- **Monorepo:** `pnpm` workspaces (`packages/contracts`, `apps/api`, `apps/web`). Always invoke pnpm via `corepack pnpm` (`pnpm@9.15.5`).
- **Backend (`apps/api`):** Node 22+, ESM TypeScript, Express `/api/v1`, Supabase user client for synchronous routes, backend-only service-role admin client for detached background jobs (`processResourcePipeline`, `executeGenerationRun`).
- **Frontend (`apps/web`):** React 18, Vite 6, TypeScript, Tailwind CSS 3, custom SVG icons (no `lucide-react` or `shadcn/ui`).
- **AI Providers:** Local Ollama default (`mistral:latest` / `phi3:latest`, `nomic-embed-text:latest` 768-d embeddings), optional Gemini (`gemini-flash-lite-latest`) and Groq (`llama-3.3-70b-versatile`).
- **Archive-first:** Soft-archive via `archived_at`; never hard-delete domain entities in product flows.
- **Doc governance (`AGENTS.md`):** Do not modify `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, or `docs/API_SPEC.md` without explicit user approval.

## 4. Final engineering decisions

| Decision                     | Selected approach                                                                                                                                                                                                                                                                                       | Rationale                                                                                                                                            | Consequences / constraints                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage tenant isolation     | Prefix new Storage keys with `${authUser.id}/${projectId}/${resourceId}/${safeFilename}` and restrict `storage.objects` RLS to `split_part(name, '/', 1) = auth.uid()::text` in a new additive migration                                                                                                | Avoids failing cross-schema `public.projects` subqueries inside `storage.objects` while guaranteeing strict per-user isolation at the Storage layer  | `upload.ts` and `useProjectResources.ts` use `storage_path` returned by `upload-init`; backend admin download continues reading any legacy path seamlessly |
| CORS policy                  | Comma-separated exact-match `WEB_ORIGIN` allowlist; permit `localhost`/`127.0.0.1` only when `NODE_ENV !== 'production'`                                                                                                                                                                                | Eliminates arbitrary `*.vercel.app` origin trust with `credentials: true`                                                                            | Deployments with preview domains must explicitly list them in `WEB_ORIGIN`                                                                                 |
| PYQ cache isolation          | Key cache by `${projectId}:${resourceId}:${provider}:${model}` and store `source: 'ai'                                                                                                                                                                                                                  | 'heuristic'`; `GET /pyq-patterns`never writes heuristic entries that block`POST /analyze-pyq`; add `bypass_cache?: boolean`and`is_fallback: boolean` | `POST /analyze-pyq` always invokes the LLM when no AI-sourced cached entry exists                                                                          |
| Topic re-inference           | Archive prior `source = 'INFERRED'` topics (keeping `USER_DEFINED` topics intact) OR reuse matching names in place when re-inferring — **chosen: archive prior `INFERRED` topics for target project before inserting the new inferred set, skipping names colliding with active `USER_DEFINED` topics** | Eliminates `23505` unique sibling crashes cleanly without losing instructor-created topics                                                           | Historical questions linked to archived topics retain intact FKs                                                                                           |
| Validation gating            | Enforce `R_max = 2` retry loop appending failed check reasons to synthesis prompt; strictly reject items still returning `overallResult === 'FAIL'` (`GROUNDING`, `STRUCTURAL`, `MCQ_VALIDITY`, `DUPLICATE` under `PREVENT`)                                                                            | Aligns codebase with product invariants and research-paper multi-gate acceptance claims                                                              | Local runs may emit fewer items on strict models and transition honestly to `NEEDS_REVIEW`                                                                 |
| Distractor cosine-band check | Add optional `distractor_cosine_band` check inside `validateStructureAndMcq` / `validateQuestionCandidate` using existing `embedFn` ($0.35 \le \cos(E(d), E(\text{key})) \le 0.80$, emitting `WARNING` when outside band so valid items aren't blocked when embeddings are offline)                     | Brings validation in line with psychometric guidelines without breaking offline unit tests                                                           | Skipped gracefully (`NOT_APPLICABLE`) when embeddings are unavailable                                                                                      |
| Ollama `num_ctx` & excerpts  | Compute `num_ctx` dynamically (`4096` default, `8192` if estimated prompt tokens > 2,600); raise local excerpt limit to `1000` (attempt 1) / `800` (attempt 2); set attempt-1 temperature to `0.20`                                                                                                     | Stops silent prompt truncation in `topics/infer`, `analyze-pyq`, and high-order generation                                                           | Slightly higher RAM usage (~300–600 MB KV cache), still comfortable on 16 GB RAM                                                                           |
| Safe resource reprocessing   | Insert new chunks under new `processing_run_id`; do NOT delete old chunks referenced by `question_source_refs`; query only the latest `READY` processing run's chunks in `fetchStudyChunks`                                                                                                             | Preserves immutable provenance citations across reprocesses                                                                                          | Storage grows modestly only for chunks cited by generated questions                                                                                        |
| Run counter semantics        | Keep `accepted_count` = total non-archived generated items created by the run during generation and `review_count` = `max(0, requested_count - accepted_count)`; expose status-specific counts (`curated_accepted`, `available`, `flagged`, `rejected`) in `GET /generation-runs/:runId` metadata       | Prevents status edits from clobbering generation completion badges (`5/5`)                                                                           | Zero breaking DB schema migration required                                                                                                                 |
| Export Answer Key order      | Serialize both preview and Word/QTI/JSON Answer Keys in exact Student Paper order (`[...sections.sectionA, ...sections.sectionB]`); shuffle MCQ options per item with deterministic LCG when `shuffleVariantB === true`                                                                                 | Eliminates Q# mismatches on mixed papers and delivers true Variant B shuffling                                                                       | Both Student Paper and Answer Key derive from one shared `orderedQuestions` list                                                                           |
| Ablation harness             | Extend `benchmark-ablation.ts` with versioned dataset JSON, stages `A0`–`A4`, embeddings enabled by default (`--no-embeddings` opt-out), and `--out <path.json>`                                                                                                                                        | Makes research paper experiments reproducible and fixes A0 `0%` duplicate bug                                                                        | Does not invent numbers; user runs live benchmark to populate final paper tables                                                                           |

## 5. File-by-file change map

| File                                                                          | Existing / new | Required change                                                                                                                                                                            | Related tasks        |
| ----------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| `supabase/migrations/202612250001_storage_owner_rls.sql`                      | New            | Replace broad `storage.objects` policies with user-prefix (`split_part(name, '/', 1) = auth.uid()::text`) policies                                                                         | `TASK-01`            |
| `apps/api/src/routes/resources/upload.ts`                                     | Existing       | Prefix `bucketObjectKey` with `${authUser.id}/`                                                                                                                                            | `TASK-01`            |
| `apps/api/src/app.ts`                                                         | Existing       | Strict exact-match `WEB_ORIGIN` CSV allowlist; localhost only outside production                                                                                                           | `TASK-01`            |
| `apps/api/test/security-hardening.test.ts`                                    | New            | CORS origin tests & Storage path prefix tests                                                                                                                                              | `TASK-01`            |
| `apps/api/src/services/pyq/cache.ts`                                          | Existing       | Key by `projectId:resourceId:provider:model` and store `source: 'ai'                                                                                                                       | 'heuristic'`         | `TASK-02` |
| `apps/api/src/services/pyq/heuristic-parser.ts`                               | Existing       | Remove artificial `>= 4`/`>= 2` floors; handle zero-MCQ papers accurately                                                                                                                  | `TASK-02`            |
| `apps/api/src/services/pyq-analyzer.ts`                                       | Existing       | Prevent GET cache poisoning, support `bypassCache`, raise local timeout, add `is_fallback`                                                                                                 | `TASK-02`            |
| `packages/contracts/src/generation/index.ts`                                  | Existing       | Add `bypass_cache?: boolean` to `analyzePyqRequestSchema` and `is_fallback?: boolean` / `fallback_reason?: string` to `pyqAnalysisPatternSchema`                                           | `TASK-02`            |
| `apps/api/src/routes/resources/processing.ts`                                 | Existing       | Pass `bypassCache` to `analyzePyqPattern`; make `PROCESSING` guard atomic                                                                                                                  | `TASK-02`, `TASK-06` |
| `apps/api/test/pyq-analyzer.test.ts`                                          | Existing       | Add cache poisoning, descriptive-only, and `is_fallback` tests                                                                                                                             | `TASK-02`            |
| `apps/api/src/lib/text-constants.ts`                                          | Existing       | Remove `'operating system'` from `DISALLOWED_BRANDS`                                                                                                                                       | `TASK-03`            |
| `apps/api/src/routes/topics.ts`                                               | Existing       | Exclude `PYQ` resources and `.range(0, 9999)` in `POST /topics/infer`                                                                                                                      | `TASK-03`            |
| `apps/api/src/services/topics/persistence.ts`                                 | Existing       | Archive prior `INFERRED` topics safely, skip `USER_DEFINED` collisions, link parent modules in `chunk_topics`                                                                              | `TASK-03`            |
| `apps/api/test/topics-inference.test.ts`                                      | New            | Verify PYQ exclusion, >1,000 chunk handling, idempotent re-run, parent links, OS keyword                                                                                                   | `TASK-03`            |
| `packages/contracts/src/resources/index.ts`                                   | Existing       | Restrict extensions & MIME types to PDF, DOCX, PPTX                                                                                                                                        | `TASK-04`            |
| `apps/web/src/types/domain.ts`                                                | Existing       | Default `INFERENCE_ENGINE_OPTIONS` to `ollama` (`mistral:latest`), add `phi3:latest`                                                                                                       | `TASK-04`            |
| `apps/web/src/features/resources/UploadResourceModal.tsx`                     | Existing       | Restrict picker to `.pdf,.docx,.pptx`                                                                                                                                                      | `TASK-04`            |
| `apps/web/src/features/resources/ResourcesTable.tsx`                          | Existing       | Remove dead `IMAGE` / `VISION OCR` badges                                                                                                                                                  | `TASK-04`            |
| `apps/web/src/features/resources/useProjectResources.ts`                      | Existing       | Default `inferProvider = 'ollama'`, pass provider/model in `handleAnalyzePyq`, surface `is_fallback`, restrict `ACCEPTED_EXTENSIONS`                                                       | `TASK-04`            |
| `apps/web/src/features/topics/useProjectTopics.ts`                            | Existing       | Default `inferProvider = 'ollama'`, surface `is_fallback` notice                                                                                                                           | `TASK-04`            |
| `apps/web/src/features/generation/useGenerationStudio.ts`                     | Existing       | Map PYQ `topic_distribution`/`recurring_themes`/`sections`; fix `buildActiveTopicMap` phantom `25` weight; omit dead `requireCitationAnchors`                                              | `TASK-04`, `TASK-08` |
| `apps/api/src/ai/providers/ollama-provider.ts`                                | Existing       | Dynamic `num_ctx` (`4096`/`8192`) based on prompt length                                                                                                                                   | `TASK-05`            |
| `apps/api/src/services/generation/synthesizer.ts`                             | Existing       | Bloom L1–L6 operational verb rubrics; optional validation-feedback retry addendum                                                                                                          | `TASK-05`            |
| `apps/api/src/services/generation/chunk-selector.ts`                          | Existing       | Prioritize `unusedMapped` over unrelated strata; preserve `target.topicId`; filter to latest `READY` processing run                                                                        | `TASK-05`, `TASK-06` |
| `apps/api/src/services/validation/checks.ts`                                  | Existing       | Add distractor-to-key cosine-band helper (`0.35`–`0.80`)                                                                                                                                   | `TASK-05`            |
| `apps/api/src/services/question-validator.ts`                                 | Existing       | Wire optional distractor cosine-band check into `validateQuestionCandidate`                                                                                                                | `TASK-05`            |
| `apps/api/src/services/question-generator.ts`                                 | Existing       | Enforce `R_max = 2` validation retry/rejection gate; increase local excerpts to `1000`/`800`; temp `0.20`                                                                                  | `TASK-05`            |
| `apps/api/src/services/generation/regenerator.ts`                             | Existing       | Enforce validation retry/rejection gate (not duplicate-only)                                                                                                                               | `TASK-05`            |
| `apps/api/src/services/resource-processor.ts`                                 | Existing       | Safe reprocess preserving chunks referenced by `question_source_refs`                                                                                                                      | `TASK-06`            |
| `apps/api/src/services/generation/persistence.ts`                             | Existing       | Insert options/refs before updating `current_version_id`; fix `updateRunCounters` semantics                                                                                                | `TASK-06`            |
| `apps/api/src/services/validation/persistence.ts`                             | Existing       | Insert `duplicate_matches` only for `DUPLICATE` or `REVIEW`                                                                                                                                | `TASK-06`            |
| `apps/api/src/routes/questions/queries.ts`                                    | Existing       | Order nested `validation_runs` by `created_at DESC`                                                                                                                                        | `TASK-06`            |
| `apps/api/src/routes/generation-runs.ts`                                      | Existing       | Return explicit workflow status counts alongside run generation counts                                                                                                                     | `TASK-06`            |
| `apps/web/src/features/export/export-serializers.ts`                          | Existing       | Deterministic LCG Variant B MCQ option shuffle; align Answer Key order to Section A + Section B                                                                                            | `TASK-07`            |
| `apps/web/src/features/export/useExportStudio.ts`                             | Existing       | Expose unified `orderedQuestions` and shuffled Variant B questions/options                                                                                                                 | `TASK-07`            |
| `apps/web/src/features/export/AnswerKeyPreview.tsx`                           | Existing       | Render Answer Key using `orderedQuestions` matching Student Paper Q#                                                                                                                       | `TASK-07`            |
| `apps/web/src/features/export/ExamPaperPreview.tsx`                           | Existing       | Remove hardcoded `ABET ACCREDITED`, `SEMESTER I`, `Page 1 of 1`                                                                                                                            | `TASK-07`            |
| `apps/web/src/features/practice/practice-utils.ts`                            | Existing       | Auto-grade MCQs only; report `pendingSelfReviewCount` for subjective items                                                                                                                 | `TASK-07`            |
| `apps/web/src/features/practice/usePracticeSession.ts`                        | Existing       | Count non-empty `freeResponseAnswers` in `answeredCount` and `completionPercentage`                                                                                                        | `TASK-07`            |
| `apps/web/src/features/practice/PracticeScorecardView.tsx`                    | Existing       | Display subjective self-review count separately                                                                                                                                            | `TASK-07`            |
| `apps/web/src/features/topics/AddTopicDrawer.tsx`                             | Existing       | Remove unwired Bloom Depth & Source Resource fields                                                                                                                                        | `TASK-08`            |
| `apps/web/src/features/generation/QualityInvariantsSection.tsx`               | Existing       | Remove unwired `requireCitationAnchors` checkbox                                                                                                                                           | `TASK-08`            |
| `apps/web/src/features/generation/TopicTargetsSection.tsx`                    | Existing       | Replace `chunk_count ?? 12` with `chunk_count ?? 0`                                                                                                                                        | `TASK-08`            |
| `apps/web/src/features/resources/useProjectResources.ts`                      | Existing       | Clarify local-only dismiss vs server cancel (remove misleading Cancel button behavior)                                                                                                     | `TASK-08`            |
| `apps/web/src/features/questions/QuestionInspectorPane.tsx`                   | Existing       | Add Version History drawer trigger, Archive Question button, and latest-run validation sort                                                                                                | `TASK-08`            |
| `apps/web/src/features/questions/QuestionVersionHistoryModal.tsx`             | New            | Read-only modal listing `GET /questions/:id/versions` newest-first                                                                                                                         | `TASK-08`            |
| `apps/web/src/features/topics/TopicHierarchyTree.tsx` & `useProjectTopics.ts` | Existing       | Add inline Topic Rename/Edit calling `PATCH /topics/:id`                                                                                                                                   | `TASK-08`            |
| `apps/web/src/features/generation/PresetArchetypeGrid.tsx`                    | Existing       | Add Custom Preset Archive calling `POST /presets/:id/archive`; fix stale `PRD §11 & §25` label                                                                                             | `TASK-08`            |
| `apps/api/src/scripts/benchmark-ablation.ts`                                  | Existing       | Reproducible $A_0$–$A_4$ harness, embeddings ON by default, dataset & JSON export                                                                                                          | `TASK-09`            |
| `apps/api/src/scripts/ablation-dataset.sample.json`                           | New            | Small reproducible sample dataset for CLI verification                                                                                                                                     | `TASK-09`            |
| `apps/api/src/ai/providers/gemini-provider.ts`                                | Existing       | Remove dead `embed()` referencing deprecated `text-embedding-004`                                                                                                                          | `TASK-09`            |
| `supabase/seed.sql`                                                           | Existing       | Update stub comment to reflect seeding inside `202610120002_generation_and_questions.sql`                                                                                                  | `TASK-09`            |
| `docs/*` (approval-gated)                                                     | Existing       | Reconcile `PRD.md`, `SYSTEM_DESIGN.md`, `DATABASE_DESIGN.md`, `API_SPEC.md`, `ADR-001`, `ADR-002`, `ABLATION_RESULTS_DEFENSE_README.md`, `research_paper.tex` **only after user approval** | `TASK-09`            |

## 6. Contracts and invariants

- **Storage Object Path:** New uploads MUST use `resources/${authUser.id}/${projectId}/${resourceId}/${safeFilename}` (bucket key `${authUser.id}/${projectId}/${resourceId}/${safeFilename}`).
- **Supported Formats:** Strictly `.pdf`, `.docx`, `.pptx` (`application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/vnd.openxmlformats-officedocument.presentationml.presentation`) across contracts, UI, backend, and Storage bucket.
- **PYQ Isolation:** `PYQ` chunks MUST be excluded from both `POST /topics/infer` and `fetchStudyChunks` (question grounding retrieval).
- **PYQ Cache Key:** `${projectId}:${resourceId}:${provider}:${model}` with explicit `source: 'ai' | 'heuristic'`.
- **Validation Gate:** `overallResult === 'FAIL'` MUST NOT be persisted into `questions` during generation or replace an existing version during regeneration after `R_max = 2` attempts.
- **Provenance Preservation:** `resource_chunks` rows referenced by `question_source_refs` MUST NOT be deleted during reprocessing.
- **Export Consistency:** Question numbers `Q1..Qn` MUST match identically between Student Paper and Answer Key across Preview, Word `.doc`, QTI 1.2 XML, and JSON.

## 7. Task and prompt index

| Task      | Prompt file                                                                                                                                                                    | Outcome                                                                                                                  | Depends on                                 | Parallel-safe |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | ------------- |
| `TASK-01` | [01-harden-storage-rls-and-cors.md](file:///D:/QuestionGeneration/IMPLEMENTATION_PLAN_prompts/01-harden-storage-rls-and-cors.md)                                               | User-scoped Storage RLS migration + prefixed upload keys + strict CORS allowlist                                         | None                                       | Yes           |
| `TASK-02` | [02-fix-pyq-analysis-and-heuristic-parser.md](file:///D:/QuestionGeneration/IMPLEMENTATION_PLAN_prompts/02-fix-pyq-analysis-and-heuristic-parser.md)                           | Fix PYQ cache poisoning, heuristic floors, local timeout, and `is_fallback` contract                                     | None                                       | Yes           |
| `TASK-03` | [03-fix-notes-and-pyq-topic-inference.md](file:///D:/QuestionGeneration/IMPLEMENTATION_PLAN_prompts/03-fix-notes-and-pyq-topic-inference.md)                                   | Exclude PYQs from `topics/infer`, paginate >1k chunks, idempotent re-run, parent links, OS keyword                       | None                                       | Yes           |
| `TASK-04` | [04-fix-pyq-frontend-wiring-and-upload-contracts.md](file:///D:/QuestionGeneration/IMPLEMENTATION_PLAN_prompts/04-fix-pyq-frontend-wiring-and-upload-contracts.md)             | Fix Ollama defaults (`mistral:latest`), fallback banners, PYQ blueprint mapping, and PDF/DOCX/PPTX contracts             | `TASK-02`, `TASK-03`                       | No            |
| `TASK-05` | [05-fix-local-llm-accuracy-and-validation-gating.md](file:///D:/QuestionGeneration/IMPLEMENTATION_PLAN_prompts/05-fix-local-llm-accuracy-and-validation-gating.md)             | Dynamic `num_ctx`, Bloom rubrics, distractor cosine-band, `R_max=2` validation gate, topic-weight chunk selection        | `TASK-03`                                  | No            |
| `TASK-06` | [06-fix-persistence-reprocessing-and-run-counters.md](file:///D:/QuestionGeneration/IMPLEMENTATION_PLAN_prompts/06-fix-persistence-reprocessing-and-run-counters.md)           | Safe reprocess preserving refs, version pointer order, `duplicate_matches` filter, ordered validation runs, run counters | `TASK-01`, `TASK-05`                       | No            |
| `TASK-07` | [07-fix-export-and-practice-studio-defects.md](file:///D:/QuestionGeneration/IMPLEMENTATION_PLAN_prompts/07-fix-export-and-practice-studio-defects.md)                         | Align Export Answer Key numbering, add Variant B option shuffle, clean hardcoded labels, fix Practice subjective scoring | None                                       | Yes           |
| `TASK-08` | [08-complete-prd-ui-flows-and-remove-dead-controls.md](file:///D:/QuestionGeneration/IMPLEMENTATION_PLAN_prompts/08-complete-prd-ui-flows-and-remove-dead-controls.md)         | Remove dead controls and add Version History, Question Archive, Topic Rename, and Preset Archive UI                      | `TASK-03`, `TASK-04`                       | No            |
| `TASK-09` | [09-build-reproducible-ablation-harness-and-align-docs.md](file:///D:/QuestionGeneration/IMPLEMENTATION_PLAN_prompts/09-build-reproducible-ablation-harness-and-align-docs.md) | Reproducible $A_0$–$A_4$ benchmark harness, dead-code cleanup, and approval-gated docs alignment                         | `TASK-05`, `TASK-06`, `TASK-07`, `TASK-08` | No            |

## 8. Detailed tasks

### TASK-01 — Harden Storage RLS and CORS

- **Objective:** Close Critical cross-tenant Storage access (`REV-001`) and High wildcard CORS exposure (`REV-010`).
- **Design decisions:** User-prefixed Storage keys `${authUser.id}/${projectId}/${resourceId}/${safeFilename}`; `split_part(name, '/', 1) = auth.uid()::text` in RLS; exact comma-separated `WEB_ORIGIN` allowlist.
- **Implementation guidance:** See `IMPLEMENTATION_PLAN_prompts/01-harden-storage-rls-and-cors.md`.
- **Files:** `supabase/migrations/202612250001_storage_owner_rls.sql`, `apps/api/src/routes/resources/upload.ts`, `apps/api/src/app.ts`, `apps/api/test/security-hardening.test.ts`.
- **Edge cases / constraints:** Never break backend admin downloads on legacy unprefixed paths; preserve `localhost`/`127.0.0.1` in `development`/`test` only.
- **Tests:** `corepack pnpm --filter @groundq/api test` (including new `security-hardening.test.ts`), `corepack pnpm typecheck`.
- **Acceptance criteria:** Cross-origin `https://attacker.vercel.app` returns `403`; upload-init generates `${authUser.id}/...` paths; migration restricts `storage.objects` strictly to `auth.uid()`.

### TASK-02 — Fix PYQ Analysis and Heuristic Parser

- **Objective:** Eliminate PYQ cache poisoning, artificial format floors, low Ollama timeout, and missing fallback metadata (`REV-002`).
- **Design decisions:** Provider/model-scoped cache keys with `source: 'ai' | 'heuristic'`; zero floors on missing formats; `bypass_cache` + `is_fallback` in contracts.
- **Implementation guidance:** See `IMPLEMENTATION_PLAN_prompts/02-fix-pyq-analysis-and-heuristic-parser.md`.
- **Files:** `packages/contracts/src/generation/index.ts`, `apps/api/src/services/pyq/cache.ts`, `apps/api/src/services/pyq/heuristic-parser.ts`, `apps/api/src/services/pyq-analyzer.ts`, `apps/api/src/routes/resources/processing.ts`, `apps/api/test/pyq-analyzer.test.ts`.
- **Edge cases / constraints:** Handle empty/non-PYQ text safely; ensure percentages still sum to exactly 100 via Largest Remainder when non-empty.
- **Tests:** `corepack pnpm --filter @groundq/contracts build`, `corepack pnpm --filter @groundq/api test`.
- **Acceptance criteria:** `GET /pyq-patterns` never blocks `POST /analyze-pyq` from invoking AI; descriptive-only papers yield `mcq: 0`.

### TASK-03 — Fix Notes and PYQ Topic Inference

- **Objective:** Exclude PYQs from `topics/infer`, handle >1,000 chunks, make re-inference idempotent, link parent `chunk_topics`, and allow `"Operating System"` (`REV-003`, `REV-015`).
- **Design decisions:** Archive prior `INFERRED` topics before inserting new inferred hierarchy while preserving `USER_DEFINED` topics; also upsert parent module IDs in `chunk_topics`.
- **Implementation guidance:** See `IMPLEMENTATION_PLAN_prompts/03-fix-notes-and-pyq-topic-inference.md`.
- **Files:** `apps/api/src/lib/text-constants.ts`, `apps/api/src/routes/topics.ts`, `apps/api/src/services/topics/persistence.ts`, `apps/api/test/topics-inference.test.ts`.
- **Edge cases / constraints:** Preserve historical question FKs when archiving prior inferred topics; handle empty non-PYQ chunk list with `400 RESOURCE_NOT_READY`.
- **Tests:** `corepack pnpm --filter @groundq/api test`.
- **Acceptance criteria:** Second `topics/infer` run succeeds without `23505`; PYQ-only chunks return `400 RESOURCE_NOT_READY`; `"Operating System"` is retained.

### TASK-04 — Fix PYQ Frontend Wiring and Upload Contracts

- **Objective:** Fix Ollama defaults (`mistral:latest`), fallback warning display, PYQ blueprint mapping, and PDF/DOCX/PPTX contract alignment (`REV-002`, `REV-004`, `REV-007`, `REV-012`).
- **Design decisions:** Default inference provider to `'ollama'` (`mistral:latest`), add `'phi3:latest'` option, map PYQ `topic_distribution` and display `recurring_themes`/`sections`, remove `.doc`/`.ppt`/image upload acceptance and dead OCR badges.
- **Implementation guidance:** See `IMPLEMENTATION_PLAN_prompts/04-fix-pyq-frontend-wiring-and-upload-contracts.md`.
- **Files:** `packages/contracts/src/resources/index.ts`, `apps/web/src/types/domain.ts`, `apps/web/src/features/resources/{UploadResourceModal,ResourcesTable,useProjectResources}.ts(x)`, `apps/web/src/features/topics/useProjectTopics.ts`, `apps/web/src/features/generation/useGenerationStudio.ts` + affected tests.
- **Edge cases / constraints:** Rebuild `@groundq/contracts` before API/Web typecheck/tests; preserve existing user selections if PYQ topic names don't match any project topic.
- **Tests:** `corepack pnpm build`, `corepack pnpm test`.
- **Acceptance criteria:** Contracts reject `.doc`/`.ppt`/`.png`; Ollama modal defaults to `mistral:latest`; `is_fallback: true` displays visible notice; PYQ themes & matched topics calibrate Generation Studio.

### TASK-05 — Fix Local LLM Accuracy and Validation Gating

- **Objective:** Improve lightweight local LLM quality and make multi-gate validation enforce acceptance (`REV-005`, `REV-006`, `REV-007`).
- **Design decisions:** Dynamic `num_ctx` (`4096`/`8192`), `1000`/`800`-char local excerpts, `temperature: 0.20`, Bloom L1–L6 verb rubrics, optional distractor cosine-band check (`0.35–0.80`), `R_max = 2` retry/rejection loop on `FAIL`, topic-mapped chunk priority without overwriting explicit `target.topicId`.
- **Implementation guidance:** See `IMPLEMENTATION_PLAN_prompts/05-fix-local-llm-accuracy-and-validation-gating.md`.
- **Files:** `apps/api/src/ai/providers/ollama-provider.ts`, `apps/api/src/services/generation/{synthesizer,chunk-selector,regenerator}.ts`, `apps/api/src/services/validation/checks.ts`, `apps/api/src/services/{question-validator,question-generator}.ts` + tests.
- **Edge cases / constraints:** Keep distractor cosine-band check non-fatal (`NOT_APPLICABLE`) when embeddings are offline; never add synthetic slot-filling fallbacks.
- **Tests:** `corepack pnpm --filter @groundq/api test`.
- **Acceptance criteria:** `FAIL` candidates trigger feedback retry up to `R_max = 2` and are rejected if still `FAIL`; `target.topicId` is respected over unrelated strata.

### TASK-06 — Fix Persistence, Safe Reprocessing, and Run Counters

- **Objective:** Protect provenance on reprocess, fix optionless-MCQ window, clean `duplicate_matches`, order `validation_runs`, make `PROCESSING` atomic, and keep run counts coherent (`REV-009`, `REV-013`, `REV-014`, `REV-018`).
- **Design decisions:** Retain chunks referenced by `question_source_refs` and restrict `fetchStudyChunks` to latest `READY` processing run; update `current_version_id` after options/refs insert; skip `NOT_DUPLICATE` rows in `duplicate_matches`.
- **Implementation guidance:** See `IMPLEMENTATION_PLAN_prompts/06-fix-persistence-reprocessing-and-run-counters.md`.
- **Files:** `apps/api/src/services/resource-processor.ts`, `apps/api/src/services/generation/{persistence,chunk-selector}.ts`, `apps/api/src/services/validation/persistence.ts`, `apps/api/src/routes/resources/processing.ts`, `apps/api/src/routes/questions/queries.ts`, `apps/api/src/routes/generation-runs.ts` + tests.
- **Edge cases / constraints:** Concurrent reprocess returns `409 CONFLICT` atomically; preserve DB schema compatibility without destructive migrations.
- **Tests:** `corepack pnpm --filter @groundq/api test`.
- **Acceptance criteria:** Referenced chunks survive reprocess; `current_version_id` updated strictly after `question_options`; `NOT_DUPLICATE` inserts zero `duplicate_matches` rows.

### TASK-07 — Fix Export and Practice Studio Defects

- **Objective:** Guarantee identical Question numbering between Export Student Paper and Answer Key, implement true Variant B option shuffling, remove hardcoded ABET/Page 1 labels, and fix Practice Studio subjective scoring (`REV-011`, `REV-016`, `REV-018`).
- **Design decisions:** Single `orderedQuestions` derived from `[...sectionA, ...sectionB]`; seeded LCG shuffle for Variant B options; exclude subjective questions from auto-graded MCQ score percentage while counting non-empty text in progress.
- **Implementation guidance:** See `IMPLEMENTATION_PLAN_prompts/07-fix-export-and-practice-studio-defects.md`.
- **Files:** `apps/web/src/features/export/{export-serializers,useExportStudio,AnswerKeyPreview,ExamPaperPreview}.ts(x)`, `apps/web/src/features/practice/{practice-utils,usePracticeSession,PracticeScorecardView}.ts(x)` + tests.
- **Edge cases / constraints:** Handle missing `options` or `is_correct` gracefully; keep Export & Practice purely client-side (no student submissions persisted).
- **Tests:** `corepack pnpm --filter @groundq/web test`.
- **Acceptance criteria:** Mixed papers produce matching `Q1..Qn` in Paper & Answer Key across Preview, Word `.doc`, QTI, and JSON; Variant B shuffles MCQ options while keeping Answer Key accurate.

### TASK-08 — Complete PRD UI Flows and Remove Dead Controls

- **Objective:** Remove unwired controls and add missing PRD-promised UI backed by existing APIs (`REV-017`, `REV-018`).
- **Design decisions:** Remove unwired `AddTopicDrawer` Bloom/Source fields, `requireCitationAnchors` toggle, and misleading local-only processing Cancel; fix `chunk_count ?? 0`; add Question Version History modal, Question Archive button, Topic Rename/Edit modal, and Custom Preset Archive button.
- **Implementation guidance:** See `IMPLEMENTATION_PLAN_prompts/08-complete-prd-ui-flows-and-remove-dead-controls.md`.
- **Files:** `apps/web/src/features/topics/{AddTopicDrawer,TopicHierarchyTree,useProjectTopics}.ts(x)`, `apps/web/src/features/generation/{QualityInvariantsSection,TopicTargetsSection,PresetArchetypeGrid}.tsx`, `apps/web/src/features/resources/useProjectResources.ts`, `apps/web/src/features/questions/{QuestionInspectorPane,QuestionVersionHistoryModal,useQuestionsBank}.ts(x)` + tests.
- **Edge cases / constraints:** Keep UI strictly within existing custom SVG icon set and Tailwind tokens; support Escape key dismissal on new modals.
- **Tests:** `corepack pnpm --filter @groundq/web test`, `corepack pnpm build`.
- **Acceptance criteria:** Zero unwired controls remain; users can inspect immutable question versions, archive questions, rename topics, and archive custom presets.

### TASK-09 — Build Reproducible Ablation Harness and Align Docs

- **Objective:** Deliver a reproducible 5-stage ($A_0$–$A_4$) benchmark CLI, clean up stale stubs/dead code, and prepare doc/paper alignment (`REV-008`, `REV-018`).
- **Design decisions:** Enable embeddings by default in `benchmark-ablation.ts`, support `--stage A0|A1|A2|A3|A4`, `--dataset`, and `--out`, remove dead `GeminiProvider.embed()`, update `supabase/seed.sql` stub. **Wait for explicit user confirmation before editing `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, or `docs/API_SPEC.md` per `AGENTS.md`.**
- **Implementation guidance:** See `IMPLEMENTATION_PLAN_prompts/09-build-reproducible-ablation-harness-and-align-docs.md`.
- **Files:** `apps/api/src/scripts/benchmark-ablation.ts`, `apps/api/src/scripts/ablation-dataset.sample.json`, `apps/api/src/ai/providers/gemini-provider.ts`, `supabase/seed.sql`, and (approval-gated) `docs/*`.
- **Edge cases / constraints:** Never fabricate benchmark numbers in `docs/research_paper.tex`; write real measured output or clearly mark pending live re-run slots.
- **Tests:** `corepack pnpm benchmark:ablation`, `corepack pnpm format:check`, `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build`, `corepack pnpm test:e2e`.
- **Acceptance criteria:** `benchmark-ablation.ts` catches A0 near-duplicates (`duplicateRatePct > 0`), runs cleanly across `A0`–`A4`, and outputs valid JSON.

## 9. Cross-cutting concerns

### Security and privacy

- `TASK-01` closes cross-tenant Storage access (`REV-001`) and wildcard CORS (`REV-010`).
- Privileged Supabase keys and cloud AI keys remain backend-only throughout.

### Performance and reliability

- `TASK-03` prevents silent truncation past 1,000 chunks; `TASK-05` balances dynamic `num_ctx` and local excerpt sizes against 16 GB RAM CPU limits; `TASK-06` removes spurious `duplicate_matches` writes and makes processing transitions atomic.

### Compatibility / migration / rollback

- `supabase/migrations/202612250001_storage_owner_rls.sql` is additive and applies cleanly after `202612120001`. Existing objects uploaded before the user-prefix change should either be migrated or accessed only via backend admin client signed URLs.
- All other changes preserve backward-compatible REST envelopes under `/api/v1`.

## 10. Assumptions and blockers

- **Assumption:** Repository root is `D:\QuestionGeneration` (confirmed on disk). Note: `run_command` in some IDE contexts points to a missing Desktop path; executors must run commands inside `D:\QuestionGeneration`.
- **Approval gate:** Per `AGENTS.md`, `TASK-09` edits to `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, and `docs/API_SPEC.md` require explicit user approval before modifying those files.
- **Research data note:** Final numbers in `docs/research_paper.tex` require running the upgraded `benchmark-ablation.ts` harness on your target hardware after `TASK-05` and `TASK-09` complete.

## 11. Execution instructions

Run **one prompt file at a time** in dependency order (`TASK-01`, `TASK-02`, `TASK-03`, `TASK-07` can run first/in parallel; then `TASK-04` and `TASK-05`; then `TASK-06` and `TASK-08`; finally `TASK-09`). Do **not** combine all prompts into a single request. After each prompt, record its exact files changed, tests run/results, and deviations/blockers inside `IMPLEMENTATION_REPORT.md`. Stop on any blocker that invalidates downstream tasks.

## 12. Definition of done

1. All 9 tasks implemented by the executor and documented in `IMPLEMENTATION_REPORT.md`.
2. `corepack pnpm format:check`, `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build`, `corepack pnpm test:e2e`, and `corepack pnpm benchmark:ablation` all exit `0`.
3. Independent Stage 4 verification (`implementation-verify`) compares `CODE_REVIEW.md`, `IMPLEMENTATION_PLAN.md`, `IMPLEMENTATION_REPORT.md`, and actual `git diff`, returning `PASS` or `PASS WITH NOTES` in `VERIFICATION_REPORT.md`.
