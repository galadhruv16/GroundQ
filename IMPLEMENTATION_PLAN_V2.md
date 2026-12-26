# Implementation Plan V2: GroundQ Production Hardening, Multi-PDF Pipeline, True pgvector Deduplication, Validation Engine v2, Full UI Audit Remediation & Reproducible Accuracy Benchmark

- **Created:** 2026-12-26
- **Repository / baseline:** `D:\QuestionGeneration`, branch `main` at commit `31aed4f`, with **14 uncommitted modified files** in the working tree:
  - `apps/api/src/server.ts`
  - `apps/api/src/services/generation/regenerator.ts`
  - `apps/api/src/services/validation/duplicate-detector.ts`
  - `apps/api/test/generation.test.ts`
  - `apps/web/src/app/pages/ProjectQuestionsPage.tsx`
  - `apps/web/src/components/layout/ProjectPipelineShell.tsx`
  - `apps/web/src/features/questions/{BulkRegenerateModal,QuestionFeedList,QuestionFiltersSidebar,QuestionInspectorPane,RegenerateTweakDrawer,useQuestionsBank}.tsx|.ts`
  - `apps/web/test/questions.test.tsx`
  - `apps/web/vite.config.ts`
- **Verified baseline checks (before planning):** `corepack pnpm typecheck` (exit 0), `corepack pnpm lint` (exit 0), `corepack pnpm test` (exit 0 — 5 contracts + 135 API + 97 web = **237/237**).
- **Inputs:** 2026-12-26 full-repository read-only audit (every UI button/field/studio, regeneration & instructor-guidance trace, multi-PDF & multi-workspace isolation trace, backend security & deployment readiness, DB migrations/RLS/pgvector, `docs/research_paper.tex`, `benchmark-ablation.ts`, test coverage gaps), plus `AGENTS.md`.
- **Plan owner:** Architect / Reviewer agent
- **Cycle 1 preservation:** Cycle 1 artifacts (`IMPLEMENTATION_PLAN.md`, `IMPLEMENTATION_PLAN_prompts/01..09`, `CODE_REVIEW.md`, `IMPLEMENTATION_REPORT.md`, `VERIFICATION_REPORT.md`) remain untouched for audit history. This V2 plan and its sibling folder `IMPLEMENTATION_PLAN_V2_prompts/` build cleanly on top of `31aed4f` and the 14 uncommitted local files.

---

## 1. Goal and scope

### Goal

Close every confirmed security, tenant-isolation, data-integrity, multi-PDF, regeneration, deduplication, validation-accuracy, deployment-readiness, UI-control, evaluation-rigor, and test-coverage gap identified in the 2026-12-26 audit — turning GroundQ from a localhost prototype into a hardened, trustworthy, empirically evaluable V1 platform ready for institutional pilots and peer-reviewed research benchmarking.

### In scope

- **Database, RLS & Integrity (`TASK-01`)**: Fix cross-tenant `is_system=true` preset poisoning, missing `generation_runs` project ownership RLS, cross-project FK/RLS holes (`chunk_topics`, `question_source_refs`, `resource_chunks`, `topics`, `duplicate_matches`), `FOR ALL` hard-delete policies, `question_source_refs.chunk_id ON DELETE CASCADE` TOCTOU loss, missing indexes, `UNIQUE(question_version_id, matched_question_version_id)`, `resources.active_processing_run_id`, `question_versions.embedding vector(768)` + HNSW + `match_project_questions` RPC, safe `match_resource_chunks`, and atomic `FOR UPDATE` RPCs (`allocate_next_question_sort_order`, `next_question_version_number`).
- **Backend Security, Contracts & Cursors (`TASK-02`)**: Strict per-provider model allowlist (closing Gemini URL path injection), ZIP-bomb hardening (entry count + total cap + XML-only + async `inflateRaw`), zero-dependency sliding-window rate limiting, security headers, upload state-machine & magic-byte verification, `z.string().datetime({ offset: true })` cursor fix, `prompt`/`system` separation, `server.keepAliveTimeout`, and contract reconciliation across `packages/contracts`.
- **Job Resilience & Pluggable Embeddings (`TASK-03`)**: Startup stale-job reaper (`recoverStaleJobs`), bounded in-process `AsyncSemaphore`, graceful `SIGTERM`/`SIGINT` shutdown, skip embedding PYQ resources, unified `embedding-service.ts` keeping local Ollama `nomic-embed-text:latest` (768-d) default while supporting opt-in `EMBEDDING_PROVIDER=gemini` (`gemini-embedding-001`, 768-d) and optional `OLLAMA_AUTH_TOKEN`.
- **Multi-PDF Topic Inference & Chunk Mapping (`TASK-04`)**: Paginated `fetchAllRows` (bypassing PostgREST 1,000-row cap), per-resource grouped sampling with `[Document: filename | Page X]` headers, `maxTokens: 2048` + `env.OLLAMA_TIMEOUT_MS`, scoped topic archiving when `resource_ids` is passed, `pgvector` + word-boundary chunk-to-topic mapping with real `confidence_avg`, and `active_processing_run_id` filtering across `topics/infer`, `GET /topics`, `evidence`, `pyq-analyzer`, and `GET /status`.
- **100% Persistent pgvector Dedup & Regeneration Pipeline (`TASK-05`)**: Persist `question_versions.embedding` (superseding uncommitted `slice(-6) + top 6` regression), query `match_project_questions` RPC (including `curVer.id` during regeneration), place `curVer.question_text` at the END of `priorStemsForPrompt`, allow alternate-chunk retrieval on `instructorGuidance`/failure, propagate server-side `AbortSignal` from `response.on('close')` into `AIProvider.generate`, pre-check cloud API keys and return `HttpError` in single/bulk regeneration, and pass `priorStems` to cloud `synthesizeQuestionBatch`.
- **Validation Engine v2 (`TASK-06`)**: Upgrade validator to `v2.0.0` — remove `cos(topicName, chunk)` grounding inflation and 12-char `citation_anchor` bypass, include MCQ options in grounding, add `ANSWER_KEY_VERIFICATION` blind-solve/faithfulness gate (opt-in/automatic per provider), promote Bloom L1-recall collapse, giveaway options (`All/None of the above`), and `cos > 0.85` near-duplicate distractors to `FAIL`, tighten `chunk-selector.ts` against cross-PDF fallback drift, and pass top-2 complementary chunks when available.
- **Frontend Auth, Session Isolation & Workspace (`TASK-07`)**: Single `AuthProvider` context + `<Outlet />` protected layout route, `userId`-namespaced `session-store` cleared on sign-out/account switch, `GuestRoute` preserving `?redirectTo=`, `401` local sign-out breaking redirect loops, `WorkspacePage` real counts + pagination + inline Create modal errors + archived card guard, `LandingPage`/`ErrorBoundary`/`Modal` fixes.
- **Frontend Resources Multi-PDF UX & Live Status (`TASK-08`)**: Multi-file upload queue, `"Process all staged"` batch action, real WebCrypto SHA-256, `UPLOADING` row rendering + infinite-poll stop, live `FAILED`/Scanned-PDF `/status` polling, pagination beyond 20 resources, non-PYQ `Infer Topics` gating, fallback navigation to `/topics`, `ResourceInspectorDrawer` live derivation & nested-Escape fix, PYQ cache default & concurrency lock.
- **Frontend Topics Studio (`TASK-09`)**: Restore Archive button on selected subtopic, real `source`/`confidence_avg` badges (no fake `"98%"`/`"User defined"`), clickable parent modules for evidence, initial loading state, double-submit guard on `AddTopicDrawer`, keep Edit modal open on error, stale selection cleanup on re-infer/archive, and `resource_ids` multi-select inference.
- **Frontend Generation Studio & Polling (`TASK-10`)**: Fix newly-checked module phantom `25%` vs `0%` weight drop, fix `generationManager` `401`/`403`/`404` & max-retry terminal state + `review_count`, fix `activeStreamQuestion` lifecycle, replace hardcoded trust/timing badges, align `Balanced Exam Prep` defaults (`50/30/20`), fix non-100% preset highlight, add `SavePresetModal` busy/error guards, fix `Export Spec` payload/deps, raise PYQ count cap to 100.
- **Frontend Question Bank & Regeneration UX (`TASK-11`)**: Fix null-topic filter, `Bulk Accept` safety confirmation, `bulkSelectedIds` pruning, `Edit Version` lock/validation/revalidation-badge fixes, MCQ overall `explanation` display, `RegenerateTweakDrawer` engine persistence + `maxLength={1000}` + busy input lock + `finally` race fix, client-orchestrated sequential bulk regeneration with per-item progress/cancel/partial preservation, error-state UI, and `sessionStorage` bloat mitigation.
- **Frontend Export & Practice Studios (`TASK-12`)**: Inject `@page` print margins + remove `print:p-0` stripping, full Word `.doc` layout parity (`fontSize`, `gridFormat`, `printMargin`, `renderCandidateBox`, Answer Key rationales/rubrics), QTI `marks` & metadata parity, Booklet B Answer Key label, disable 0-question exports, full `Reset Layout`, fix Practice Studio open written-answer box + Matrix + `Clear Response` + Scorecard `rubric_criteria` + `Review in Practice` `verifiedIds` + Mock Mode lock + `Enter` key guard + timer persistence.
- **Reproducible Ablation Harness & SME Evaluation Kit (`TASK-13`)**: Remove `chunk.text.slice(0, 80)` grounding hack from `benchmark-ablation.ts`, run real `A0`–`A4` production pipeline in `--live` mode with wall-clock p50/p95 latency & JSON failure/yield logging, remove benchmark-only trigram metric discrepancy, and create `apps/api/src/scripts/evaluate-sme.ts` (`--export-blind` CSV & `--score` computing AKCR, SAS, HR, 6×6 Bloom confusion matrix, Cohen's κ, 95% bootstrap CIs, McNemar p-values, and validator Precision/Recall/F1).
- **Integration/E2E Tests, ADR-003 & Docs Alignment (`TASK-14`)**: Add unit/integration tests for `executeGenerationRun`, `processResourcePipeline`, safe reprocessing, RLS SQL verification script, Playwright authenticated-mocked workflows, author `docs/decisions/ADR-003-production-hardening-vector-dedup-and-validation-v2.md`, update `docs/DEPLOYMENT_GUIDE.md` & `docs/ABLATION_RESULTS_DEFENSE_README.md`, and append verified results to `docs/LOG.md`.

### Out of scope (explicitly deferred to V2)

- Multi-institute Organization → Department → Faculty/Admin RBAC & billing/tenant quotas (conflicts with V1 role-neutral workspace boundary in `docs/PRD.md` §3.1).
- Prisma or any other ORM; Redis, Kafka, RabbitMQ, BullMQ, Kubernetes, microservices, or external distributed job queues.
- OCR / vision pipelines for scanned PDFs or images.
- Automated essay grading, persisted student submissions, adaptive learning, or tutoring chatbots.
- In-app research / ablation / benchmarking dashboard UI.
- Editing protected authoritative docs (`docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, `docs/API_SPEC.md`) without explicit user approval.
- Executing real human SME annotation or fabricating empirical accuracy numbers inside `docs/research_paper.tex`.

---

## 2. Verified current state

| ID | Observation / finding | Verified evidence | Planned task |
|---|---|---|---|
| `REV-101` | Cross-tenant `is_system=true` preset poisoning via PostgREST RLS | `supabase/migrations/202612120001_security_and_indexes_hardening.sql:17-40`, `202610120002_generation_and_questions.sql:118-130,184-188` | `TASK-01` |
| `REV-102` | `202612250001_storage_owner_rls.sql` unapplied remotely + adds direct `DELETE` policy | `supabase/migrations/202612250001_storage_owner_rls.sql:23-56`, `VERIFICATION_REPORT.md:107` | `TASK-01`, `TASK-14` |
| `REV-103` | `GROUNDING` inflated by `cos(topicName, chunk)` (45%), 12-char anchor bypass (`>=0.78 PASS`), omits MCQ options | `apps/api/src/services/generation/chunk-selector.ts:334`, `apps/api/src/services/validation/checks.ts:89-135` | `TASK-06` |
| `REV-104` | Dedup checks max 12 prior items (`slice(-6)+top 6` uncommitted regression); regen skips `curVer` & slices it off prompt | `apps/api/src/services/validation/duplicate-detector.ts:71-76`, `apps/api/src/services/generation/regenerator.ts:227-237,310-313,336`, `synthesizer.ts:384` | `TASK-01`, `TASK-05` |
| `REV-105` | Multi-PDF topic inference stride-aliasing drops PDFs, overflows 8,192 `num_ctx` / 700 `num_predict`, `resource_ids` wipes all topics, naive `.includes()` mapping | `apps/api/src/routes/topics.ts:253-268`, `apps/api/src/services/topic-inferencer.ts:52-122`, `apps/api/src/services/topics/persistence.ts:41-50,192-221` | `TASK-04` |
| `REV-106` | Local-only Ollama embeddings block cloud deploys; zombie `PROCESSING` jobs on restart; `z.string().datetime()` breaks Page 2 cursors on `+00:00` | `apps/api/src/services/resource-processor.ts:255`, `apps/api/src/lib/route-helpers.ts:63`, `apps/api/src/config/env.ts:15-25`, `apps/api/src/server.ts:16-17` | `TASK-02`, `TASK-03` |
| `REV-107` | Gemini API URL path injection & unconstrained free-form `model_name` | `apps/api/src/ai/providers/gemini-provider.ts:52,74`, `packages/contracts/src/generation/index.ts:38,242` | `TASK-02` |
| `REV-108` | ZIP bomb (per-entry 50 MB, no entry cap, non-XML decompressed synchronously) | `apps/api/src/services/office-extractor.ts:5,58,86,108-111` | `TASK-02` |
| `REV-109` | RLS holes on `generation_runs`, `chunk_topics`, `question_source_refs`, `duplicate_matches`, and `FOR ALL` hard-delete | `supabase/migrations/202610120002_generation_and_questions.sql:273-289,400-427`, `202610110003_topics_and_chunk_mappings.sql:99-109`, `202612030001:65-123` | `TASK-01` |
| `REV-110` | Upload finalize skips `status='UPLOADING'` guard, no magic-byte/size/checksum check, worker overwrites `ARCHIVED` | `apps/api/src/routes/resources/upload.ts:48-200`, `processing.ts:133,249-269`, `resource-processor.ts:427` | `TASK-02`, `TASK-03` |
| `REV-111` | Non-transactional `version_number` race bricks questions (`23505`); `sort_order` race; `question_source_refs ON DELETE CASCADE` TOCTOU | `regenerator.ts:299,438`, `versions.ts:112`, `question-generator.ts:207`, `202610120002:353` | `TASK-01`, `TASK-05` |
| `REV-112` | No rate limiting; missing indexes; PostgREST 1,000-row truncation on `.range(0, 9999)` | `apps/api/src/app.ts:47-65`, `topics.ts:68,261`, `chunk-selector.ts:78`, `202610120002:429-439` | `TASK-01`, `TASK-02`, `TASK-04` |
| `REV-113` | Superseded/failed chunks leak into `match_resource_chunks`, `topics/infer`, `analyze-pyq`, `GET /status`; archived PDFs leave ghost evidence | `202612030001:41-58`, `chunk-selector.ts:20-25,62-64`, `topics.ts:62-77,249-262,486-492` | `TASK-01`, `TASK-04` |
| `REV-114` | Prompt injection via single concatenated `prompt` string instead of `system` field | `synthesizer.ts:289,439`, `topic-inferencer.ts:118` | `TASK-02`, `TASK-05` |
| `REV-115` | Contract drift across `packages/contracts` (`questionVersionSchema`, `validationCheckSchema`, `model_provider`, ignored `request_id`/`cursor`) | `packages/contracts/src/{questions,validation,generation,resources,topics}/index.ts` | `TASK-02` |
| `UI-AUTH` | `ProtectedRoute` remount flash, `GuestRoute` drops `?redirectTo=`, `session-store` cross-user cache leak, 401 redirect loop, landing/modal/a11y bugs | `AuthGuards.tsx:13-57`, `App.tsx:82-167`, `session-store.ts:22-91`, `useAuthSession.ts:41-48`, `ui.tsx:392-399`, `ErrorBoundary.tsx:127-143`, `Modal.tsx:14-48` | `TASK-07` |
| `UI-WORK` | `WorkspaceTelemetryStrip` always 0, archived links 404, 20-item cap, Create error behind modal, fake fallback email | `useWorkspaceProjects.ts:22-24,144-169,313-314`, `ProjectCard.tsx:112-127`, `ProjectModals.tsx:53-163`, `routes/projects.ts:30-35` | `TASK-07` |
| `UI-RES` | Single-file upload, fake UUID checksum, `UPLOADING` blank row + infinite poll, live `FAILED`/Scanned alert blind spot, PYQ `bypass_cache: true`, stale drawer | `UploadResourceModal.tsx:67-210`, `ResourcesTable.tsx:185-365`, `ResourceInspectorDrawer.tsx:29,112-121,157-163,299-317`, `useProjectResources.ts:189,242-245,310,392-456` | `TASK-08` |
| `UI-TOP` | Selected subtopic Archive replaced by `→`, fake `98%`/`User defined`, `sha256:` UUID, Edit modal closes on error, no loading/double-submit guard | `TopicHierarchyTree.tsx:66-76,157-159,214-249`, `AddTopicDrawer.tsx:156-163`, `TopicEvidenceInspector.tsx:63-70,126`, `useProjectTopics.ts:49-55,276-292,436-451` | `TASK-09` |
| `UI-GEN` | Phantom `25%` vs `0%` topic drop, `generationManager` stuck active on 401/403/404/max retries, `review_count` always 0, dead `activeStreamQuestion`, hardcoded badges | `TopicTargetsSection.tsx:78`, `useGenerationStudio.ts:183-186,276,339,543-577,943-982`, `CockpitSidebar.tsx:161-279`, `generation-manager.ts:231-237,316-326` | `TASK-10` |
| `UI-QBANK` | Null-topic filter broken, `Bulk Accept` accepts all unchecked, `Edit Version` lock/validation bugs, regen engine reset + cancel zombie + `finally` race + sync bulk timeout | `useQuestionsBank.ts:264-274,339-342,472-476,561,568-584,663-674,761-773`, `RegenerateTweakDrawer.tsx:154-268`, `BulkRegenerateModal.tsx:111-145`, `EditQuestionVersionModal.tsx:33-38`, `mutations.ts:127-175,300-339` | `TASK-05`, `TASK-11` |
| `UI-EXP` | `print:p-0` kills margin, Word `.doc` ignores layout/rationales/rubrics, QTI hardcoded `100`, missing Booklet B key label, hardcoded `SHA-256`/date | `ExamPaperPreview.tsx:68,297`, `AnswerKeyPreview.tsx:43,69`, `export-serializers.ts:86-297`, `useExportStudio.ts:147-153,272-279` | `TASK-12` |
| `UI-PRAC` | Written Qs hidden in Scratchpad, Matrix & `Clear Response` ignore written answers, Scorecard omits rubrics, `Review in Practice` misses `verifiedIds`, Mock mode unlocked, `Enter` hijack | `PracticeQuestionCard.tsx:74,208-263`, `PracticeQuestionMatrix.tsx:100`, `PracticeScorecardView.tsx:86-93,135-288`, `usePracticeSession.ts:174-205,292-304,357`, `ProjectPracticeStudioPage.tsx:96-129,203-207` | `TASK-12` |
| `EVAL-01` | `benchmark-ablation.ts` self-fulfilling `chunk.text.slice(0, 80)` hack, toy 9-sample JSON, `--live` skips A0–A3/RAG/retries/latency; `research_paper.tex` out of sync | `apps/api/src/scripts/benchmark-ablation.ts:206-210,294-327,367-379`, `ablation-dataset.sample.json`, `docs/research_paper.tex` | `TASK-13` |
| `TEST-01` | 0 real Postgres/RLS tests, 0 `executeGenerationRun` tests, 0 `processResourcePipeline` happy/cleanup tests, 401-only route shells, unauthenticated-only E2E | `apps/api/test/**`, `apps/web/test/**`, `tests/e2e/scaffold.spec.ts` | `TASK-01`..`TASK-14` |

---

## 3. Relevant architecture and constraints

- **Monorepo:** `pnpm` workspaces (`packages/contracts`, `apps/api`, `apps/web`). Always invoke pnpm via `corepack pnpm` (`pnpm@9.15.5`).
- **Backend (`apps/api`):** Node 22+, ESM TypeScript (always use `.js` relative import extensions), Express `/api/v1`. Synchronous user routes use `createSupabaseUserClient(accessToken)` (RLS-enforced). Detached background jobs (`processResourcePipeline`, `executeGenerationRun`) use `createSupabaseAdminClient()` strictly after `requireAuth` + `ensureProjectAccess`.
- **Frontend (`apps/web`):** React 18, Vite 6, TypeScript, Tailwind CSS 3, custom inline SVG `Icon` library (do NOT introduce `lucide-react` or `shadcn/ui`).
- **AI defaults:** Local Ollama (`mistral:latest`, secondary `phi3:latest`) is the default synthesis engine; local Ollama `nomic-embed-text:latest` (768-d) is the default embedding provider. Gemini (`gemini-flash-lite-latest`, `gemini-flash-latest`) and Groq (`llama-3.3-70b-versatile`) are optional backend-key-gated cloud synthesis engines.
- **Handling the 14 uncommitted files in the working tree:**
  - **Keep:** `server.ts` 10-minute `requestTimeout`, `ProjectPipelineShell` `lockViewportHeight` / `ProjectQuestionsPage` `h-dvh` split-pane layout, `RegenerateTweakDrawer` & `BulkRegenerateModal` Phi-3 option / elapsed timer / Cancel UI, `regenerator.ts` `regenSeed` rotation and Ollama preflight check.
  - **Supersede / Fix:** `duplicate-detector.ts:71-75` (`slice(-6) + top 6` regression) is replaced in `TASK-05` with persistent `question_versions.embedding` + `match_project_questions` RPC; `useQuestionsBank.ts` cancel/`finally` races & engine reset are fixed in `TASK-11`; `vite.config.ts` dev proxy unused note is addressed in `TASK-11`.
- **No prohibited dependencies:** Do not add Prisma/ORMs, Redis, Kafka, RabbitMQ, BullMQ, Kubernetes, microservices, OCR/vision libraries, or in-app research dashboards.
- **Protected documentation (`AGENTS.md`):** Never modify `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, or `docs/API_SPEC.md` without explicit user approval. Never fabricate numbers in `docs/research_paper.tex`.

---

## 4. Final engineering decisions

| Decision | Selected approach | Rationale | Consequences / constraints |
|---|---|---|---|
| DB hardening migration | Single additive migration `supabase/migrations/202612260001_production_hardening_and_question_vectors.sql` (plus removing `DELETE` policy from `202612250001` inside `202612260001` — never edit already-committed migrations) | One atomic, reviewable SQL migration fixing all RLS, FK, index, RPC, and vector schema gaps | Operator must apply `202612250001` then `202612260001` in order to hosted Supabase (after legacy storage key check) |
| `generation_presets` & `FOR ALL` RLS | Enforce `is_system = false` on `presets_manage` + table `CHECK (NOT is_system OR (owner_id IS NULL AND project_id IS NULL))`; split `FOR ALL` on domain/audit tables into `SELECT`/`INSERT`/`UPDATE` only (no `DELETE`) | Closes cross-tenant preset poisoning and enforces archive-first at PostgreSQL layer | `chunk_topics` retains explicit `DELETE` only for server-side remapping via admin/scoped API or explicit `UPDATE` archival; normal entity tables forbid `DELETE` |
| Cross-project FK integrity | RLS `WITH CHECK` joins verify matching `project_id` and `owner_id = auth.uid()` on `generation_runs`, `generation_plan_items`, `generation_attempts`, `resource_chunks`, `topics`, `chunk_topics`, `question_versions`, `question_source_refs`, and `duplicate_matches` | Eliminates PostgREST cross-tenant/cross-project FK attachment and UUID probing | Requires `EXISTS` checks on both endpoints |
| Active chunk source of truth | Add `resources.active_processing_run_id UUID REFERENCES public.resource_processing_runs(id) ON DELETE SET NULL` (backfilled to latest `READY` run) | Lets `match_resource_chunks`, `fetchStudyChunks`, `topics/infer`, `evidence`, `pyq-analyzer`, and `GET /status` unambiguously ignore failed/superseded chunks while retaining cited historical chunks | `question_source_refs.chunk_id` switched from `ON DELETE CASCADE` to `ON DELETE RESTRICT` |
| Atomic concurrency RPCs | Add PL/pgSQL RPCs `allocate_next_question_sort_order(p_project_id uuid, p_count int)` and `next_question_version_number(p_question_id uuid)` using `SELECT ... FROM public.projects / public.questions ... FOR UPDATE` | Eliminates `23505` bricking on `question_versions` and duplicate `sort_order` across concurrent generation runs without needing an ORM | Keep deterministic TS fallback in unit tests only when mocked client returns no RPC |
| Model allowlist & security | Define strict allowlists per provider (`ALLOWED_OLLAMA_MODELS` regex `/^[a-z0-9._-]+(?::[a-z0-9._-]+)?$/i`, `ALLOWED_GEMINI_MODELS`, `ALLOWED_GROQ_MODELS`) in `packages/contracts`; reject invalid strings with `400 VALIDATION_ERROR` before calling provider HTTP | Closes Gemini URL path injection and arbitrary expensive model calls | Custom Ollama tags remain valid if matching safe tag regex (no `/`, `?`, `#`, `..`) |
| Zero-dep rate limiting & headers | Add `apps/api/src/middleware/rate-limit.ts` (in-memory sliding window per user/IP, 429 + `Retry-After`) and minimal security headers middleware (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `app.disable('x-powered-by')`), reduce `express.json` limit to `2mb` | Protects expensive LLM/upload endpoints without adding Redis or external deps | Document per-process limitation for multi-replica scaling in `DEPLOYMENT_GUIDE.md` |
| Cursor timestamps | Update `decodeCursor` and contracts to `z.string().datetime({ offset: true })` | Supabase PostgREST returns `+00:00` offsets which `zod@3.24.1` `datetime()` rejects by default | Immediately fixes Page 2 pagination across `GET /projects` and `GET /resources` |
| Cloud embedding & no-Redis job resilience | Add `apps/api/src/services/embedding-service.ts` defaulting to local Ollama `nomic-embed-text:latest` (768-d), with opt-in `EMBEDDING_PROVIDER=gemini` (`gemini-embedding-001`, `outputDimensionality: 768`) + optional `OLLAMA_AUTH_TOKEN`; add startup `recoverStaleJobs()` + in-process `AsyncSemaphore` (1/project, 2 global on Ollama) + `SIGTERM`/`SIGINT` shutdown | Unblocks Render/cloud deployments and eliminates permanent `PROCESSING` lockups without introducing Redis/BullMQ | PYQ resources skip embedding entirely since PYQs are excluded from `match_resource_chunks` |
| Multi-PDF topic inference | Add paginated `fetchAllRows` helper (1,000-row pages); group chunks by `resource_id`, sample proportionally across every PDF with `[Document: filename | Page X]` headers, set `maxTokens: 2048` and `timeoutMs: env.OLLAMA_TIMEOUT_MS`; when `resource_ids` is passed, only archive inferred topics exclusively mapped to those resources; map chunks to topics via `match_resource_chunks` + word-boundary token matching and compute real `confidence_avg` | Prevents stride-aliasing skipping entire PDFs, context truncation, destructive `resource_ids` wiping, and cross-PDF chunk contamination | Short PDFs receive balanced quota; multi-PDF corpora stay within `num_ctx` |
| Persistent 100% question dedup & regen | Store 768-d embeddings on `question_versions.embedding`, expose `match_project_questions` RPC (optional `exclude_question_id` defaults to `NULL`), include `curVer` during regeneration dedup AND put `curVer.question_text` at the **END** of `priorStemsForPrompt`, allow alternate-chunk retrieval via `match_resource_chunks` when `instructorGuidance` is set or validation fails, wire `response.on('close')` `AbortSignal` to `AIProvider.generate` | Eliminates the 12-item dedup blind spot, ensures regenerated `v2` differs from `v1`, makes guidance work across the resource, and stops zombie Ollama work on cancel | Falls back cleanly to in-memory cosine/lexical comparison when embeddings are offline/in tests |
| Bulk regeneration UX | Keep `POST /questions/bulk-regenerate` endpoint (hardened with `HttpError`), but switch frontend `useQuestionsBank` to **sequential per-question client orchestration** calling `POST .../regenerate` with live `i/N` progress, per-question status badges, instant cancel between/mid-call, and partial success preservation | Eliminates 10-minute single-request proxy timeouts, opaque partial DB commits, and allows immediate cancellation | Still enforces 25-item selection cap and skips `ACCEPTED` items |
| Validation Engine v2 (`v2.0.0`) | Remove `cos(topicName, chunk)` from `GROUNDING` and remove 12-char `citation_anchor` bypass; compute real `cos(embed(stem + key + options), embed(chunk))`; add `ANSWER_KEY_VERIFICATION` blind-solve/faithfulness gate (runs when LLM verifier enabled); promote Bloom L1-recall collapse on L3–L6, `"All/None of the above"` giveaways, and `cos > 0.85` near-duplicate distractors to `FAIL`; keep `chunk-selector.ts` scoped to target topic/resource + top-2 complementary chunks | Directly eliminates inflated grounding scores and catches wrong answer keys — the #1 institutional liability | `VALIDATION_CHECK_TYPE` adds `'ANSWER_KEY_VERIFICATION'`; blind-solve runs automatically on cloud (`gemini`/`groq`) and is configurable via `VALIDATION_ENABLE_LLM_VERIFIER` (`auto`/`true`/`false`) for local CPU latency control |
| Shared frontend Auth & cache isolation | Single `AuthProvider` context wrapping `<Outlet />` protected route; `userId`-namespaced `session-store` keys cleared on `SIGNED_OUT`/user change; `GuestRoute` honors safe `?redirectTo=`; `401` handler signs out locally and clears caches before navigating | Stops remount spinner flashes, shared-device data leakage, and stale-JWT redirect loops | Minimal prop changes across pages; existing hook APIs remain intact |
| Reproducible evaluation & SME kit | Remove `chunk.text.slice(0, 80)` hack from `benchmark-ablation.ts`; add true executable `A0`–`A4` runner in `--live` mode logging raw JSON, JSON-parse failure rate, retries, net yield, and real p50/p95 wall-clock latency; add `apps/api/src/scripts/evaluate-sme.ts` (`--export-blind` & `--score`) | Enables peer-reviewed IEEE/AIED numbers and commercial institutional AKCR/ROI proof with zero circular self-grading | Does not fabricate metrics; faculty run `--export-blind`/`--score` after generating corpora |

---

## 5. File-by-file change map

| File | Existing / new | Required change | Related tasks |
|---|---|---|---|
| `supabase/migrations/202612260001_production_hardening_and_question_vectors.sql` | New | RLS fixes, drop `FOR ALL` hard-delete & storage `DELETE`, `ON DELETE RESTRICT` on `question_source_refs.chunk_id`, `resources.active_processing_run_id`, `question_versions.embedding vector(768)` + HNSW, `match_project_questions` RPC, hardened `match_resource_chunks`, missing indexes + unique `duplicate_matches`, atomic `FOR UPDATE` RPCs | `TASK-01` |
| `apps/api/test/db-migrations.test.ts` | New | Static SQL invariants check + opt-in `TEST_DATABASE_URL` live Postgres/RLS verification | `TASK-01` |
| `packages/contracts/src/common/index.ts` | Existing | Export `isoDatetimeSchema = z.string().datetime({ offset: true })` and safe model allowlist constants/regexes | `TASK-02` |
| `packages/contracts/src/{resources,generation,topics,questions,validation,api}/index.ts` | Existing | Strict `supportedMimeTypes`, `.pdf/.pptx/.docx` finalize regex, model allowlists, `model_provider` enum, `offset: true` datetimes, `ANSWER_KEY_VERIFICATION`, reconciled `questionVersionSchema` & `validationCheckSchema`, bounded array/string limits | `TASK-02`, `TASK-06` |
| `apps/api/src/lib/route-helpers.ts` | Existing | Fix `decodeCursor` with `offset: true`; add `fetchAllRows` pagination helper | `TASK-02`, `TASK-04` |
| `apps/api/src/middleware/rate-limit.ts` | New | Zero-dependency sliding-window rate limiter middleware (429 + `Retry-After`) | `TASK-02` |
| `apps/api/src/app.ts` | Existing | `disable('x-powered-by')`, security headers, `2mb` JSON cap, route-group rate limits, clean CORS rejection logging | `TASK-02` |
| `apps/api/src/middleware/error-handler.ts` | Existing | Clamp error HTTP status to `400..599`; sanitize internal errors | `TASK-02` |
| `apps/api/src/middleware/require-auth.ts` | Existing | Include `details: {}` on 401/503 envelopes; reuse single client helper | `TASK-02` |
| `apps/api/src/server.ts` | Existing | Set `keepAliveTimeout = 61_000` alongside `headersTimeout = 65_000`; wire startup reaper & `SIGTERM`/`SIGINT` graceful shutdown | `TASK-02`, `TASK-03` |
| `apps/api/src/ai/providers/{ai-provider,ollama-provider,gemini-provider,groq-provider}.ts` | Existing | Add `signal?: AbortSignal` on `GenerateOptions`, model allowlist validation, `OLLAMA_AUTH_TOKEN` support, fix remote `os.cpus()` `num_thread`, retry fallback on network/timeout errors & track `modelUsed`, separate `system` instruction | `TASK-02`, `TASK-03`, `TASK-05` |
| `apps/api/src/services/office-extractor.ts` | Existing | Cap ZIP entries (`1000`) & total decompressed bytes (`50 MB`), skip non-XML entries, async `inflateRaw` | `TASK-02` |
| `apps/api/src/services/ingestion/extractors.ts` | Existing | Validate file magic bytes (`%PDF-`, `PK\x03\x04`) | `TASK-02` |
| `apps/api/src/routes/resources/upload.ts` | Existing | Verify `mime_type`/extension match, real storage object size, enforce `status === 'UPLOADING'` on finalize, lock `resource_kind` after processing, return `method: 'PUT'` | `TASK-02` |
| `apps/api/src/routes/projects.ts` | Existing | Explicit `.eq('owner_id', authUser.id)`, return real `resource_count` & `topic_count`, call `invalidatePyqCache(projectId)` on archive | `TASK-02`, `TASK-07` |
| `apps/api/src/routes/generation-runs.ts` | Existing | Verify `runId` ownership in `/:runId/questions`, sanitize missing key error message (no env var leak), support `request_id` idempotency | `TASK-02` |
| `apps/api/src/config/env.ts` | Existing | Preprocess empty strings for `OLLAMA_BASE_URL`/`API_PORT`; add `EMBEDDING_PROVIDER`, `GEMINI_EMBEDDING_MODEL`, `OLLAMA_AUTH_TOKEN`, `VALIDATION_ENABLE_LLM_VERIFIER` | `TASK-03`, `TASK-06` |
| `apps/api/src/services/embedding-service.ts` | New | Unified 768-d embedding service (local Ollama default + opt-in Gemini `gemini-embedding-001` `outputDimensionality: 768`) | `TASK-03` |
| `apps/api/src/services/job-runtime.ts` | New | `AsyncSemaphore` (1/project, 2 global on Ollama), `recoverStaleJobs()`, graceful shutdown controller | `TASK-03` |
| `apps/api/src/services/resource-processor.ts` | Existing | Use `embedding-service.ts`, skip PYQ embedding, retry transient chunk embed (2×), verify `checksum_sha256` if supplied, set `active_processing_run_id`, guard `.is('archived_at', null)` on worker writes | `TASK-03` |
| `apps/api/src/routes/resources/processing.ts` | Existing | Enqueue via `job-runtime.ts`, block `/process` on `'UPLOADING'`, reject archive during `'PROCESSING'` (or cancel flag), rollback `status` if run insert fails, enforce `resource_kind === 'PYQ'` on `/analyze-pyq`, return `202` on `/process`, paginate `GET /status` chunk query | `TASK-03`, `TASK-04` |
| `apps/api/src/routes/topics.ts` | Existing | Paginate `resource_chunks` & `chunk_topics` via `fetchAllRows`, filter `active_processing_run_id` & non-archived non-PYQ on `GET /topics`, `POST /topics/infer`, `GET /evidence`; pass `resource_id`/filename; atomic `sort_order` | `TASK-04` |
| `apps/api/src/services/topic-inferencer.ts` | Existing | Group by `resource_id`, proportional per-PDF sampling, `[Document: filename | Page X]` headers, `system` separation, `maxTokens: 2048`, `timeoutMs: env.OLLAMA_TIMEOUT_MS` | `TASK-04` |
| `apps/api/src/services/topics/{extractive-fallback,persistence}.ts` | Existing | Multi-PDF grouping in fallback; scoped archiving on `resource_ids`; `pgvector` + word-boundary chunk-to-topic mapping with real similarity `confidence` | `TASK-04` |
| `apps/api/src/services/topic-service.ts` | Existing | Compute & emit real `confidence_avg` per module and subtopic | `TASK-04` |
| `apps/api/src/services/pyq-analyzer.ts` | Existing | Filter by `active_processing_run_id` & `resource_kind === 'PYQ'`; use `system` separation & `fetchAllRows` | `TASK-04` |
| `apps/api/src/services/validation/{types,text-metrics,checks,duplicate-detector,answer-verifier,persistence}.ts` | Existing + New (`answer-verifier.ts`) | Persist/query `question_versions.embedding` via `match_project_questions` RPC (`TASK-05`); Validation v2 grounding/options/Bloom/distractor/giveaway hard-gates + blind-solve `ANSWER_KEY_VERIFICATION` (`TASK-06`) | `TASK-05`, `TASK-06` |
| `apps/api/src/services/generation/{chunk-selector,synthesizer,regenerator,persistence}.ts` | Existing | Keep topic/resource scope + top-2 chunks (`TASK-06`); `curVer` at end of `priorStems`, alt-chunk retrieval on guidance/failure, `AbortSignal`, cloud key pre-check, `next_question_version_number`/`allocate_next_question_sort_order` RPCs, `priorStems` in `synthesizeQuestionBatch` | `TASK-05`, `TASK-06` |
| `apps/api/src/services/question-generator.ts` | Existing | Filter `active_processing_run_id`, paginated prior question fetch, persist embeddings, pass multi-chunk context, use `answer-verifier.ts`, atomic `sort_order` RPC, clean `AbortSignal` | `TASK-05`, `TASK-06` |
| `apps/api/src/services/question-validator.ts` | Existing | Wire `v2.0.0` checks + `ANSWER_KEY_VERIFICATION` + real chunk-to-question cosine similarity | `TASK-06` |
| `apps/api/src/routes/questions/{queries,mutations,versions,validation}.ts` | Existing | Implement `cursor` pagination on `GET /questions`, wire `res.on('close')` `AbortSignal` on `/regenerate` & `/bulk-regenerate`, sanitize 500s (`HttpError`), use `next_question_version_number` RPC, fix `200` on sync `/revalidate` | `TASK-02`, `TASK-05` |
| `apps/web/src/hooks/useAuthSession.ts` | Existing | Convert to shared `AuthProvider` context clearing `session-store` & `generationManager` on sign-out / user switch | `TASK-07` |
| `apps/web/src/app/services/session-store.ts` | Existing | Namespace cache keys by `userId`; preserve `undefined` vs `[]`; enforce size guard | `TASK-07`, `TASK-11` |
| `apps/web/src/app/{App,components/AuthGuards,components/ErrorBoundary,components/ui,pages/AuthPages,pages/LandingPage,pages/WorkspacePage}.tsx` | Existing | `<Outlet />` layout route, `?redirectTo=` fix, `401` sign-out helper, dev-only stack traces, mobile `Sign in` breakpoint `900px`, Landing honest button/contact, Create modal inline error + `maxLength`, real telemetry & pagination, archived card guard | `TASK-07` |
| `apps/web/src/components/{ui/Modal,layout/InferenceEngineModal,layout/WorkspaceHeader}.tsx` | Existing | Focus trap/restore, scroll lock, `isBusy` close guard, remove unused `WorkspaceBackLink`, show user email in header | `TASK-07` |
| `apps/web/src/lib/{api-client,download}.ts` | Existing | Throw `ApiError` on `200 text/html`, surface Zod field details, defer `URL.revokeObjectURL`, handle `401` callback | `TASK-07` |
| `apps/web/src/features/workspace/{ProjectCard,ProjectModals,WorkspaceTelemetryStrip,useWorkspaceProjects}.tsx|.ts` | Existing | Real counts, pagination, Create error inside modal, archive label clarity, disable links on archived projects | `TASK-07` |
| `apps/web/src/features/resources/{UploadResourceModal,ResourcesTable,ResourceInspectorDrawer,ScannedDocumentAlert,ResourceFiltersBar,useProjectResources}.tsx|.ts` | Existing | Multi-file upload + queue + abort mid-upload, `"Process all staged"`, real WebCrypto SHA-256, `UPLOADING` rows, live `FAILED`/Scanned poll, pagination, non-PYQ `Infer Topics` gate, fallback navigation, PYQ `bypass_cache: false` + lock, live drawer | `TASK-08` |
| `apps/web/src/features/topics/{TopicHierarchyTree,TopicEvidenceInspector,AddTopicDrawer,useProjectTopics}.tsx|.ts` | Existing | Keep Archive on selected subtopic, real `source`/`confidence_avg`, clickable parent modules, `isLoading` + `isCreatingTopic` + `isLoadingEvidence`, keep Edit modal open on error, `resource_ids` selector | `TASK-09` |
| `apps/web/src/app/services/generation-manager.ts` | Existing | Terminal error/paused state on `401`/`403`/`404` & max retries, track `review_count` and `progress.completed_plan_items`, expose retry/dismiss | `TASK-10` |
| `apps/web/src/features/generation/{PresetArchetypeGrid,TopicTargetsSection,DifficultyAndFormatSection,QualityInvariantsSection,SavePresetModal,CockpitSidebar,useGenerationStudio}.tsx|.ts` | Existing | Fix module `25%`/`0%` drop, aligned `50/30/20` default, non-100% preset highlight, `activeStreamQuestion`, `review_count`, honest badges, `SavePresetModal` busy/error, `Export Spec` fix, PYQ cap 100 | `TASK-10` |
| `apps/web/src/features/questions/{RegenerateTweakDrawer,BulkRegenerateModal,EditQuestionVersionModal,QuestionFiltersSidebar,QuestionFeedList,QuestionInspectorPane,useQuestionsBank}.tsx|.ts` + `apps/web/src/app/pages/ProjectQuestionsPage.tsx` | Existing | Fix null-topic filter, `Bulk Accept` safety, `bulkSelectedIds` pruning, `Edit Version` guards/badge, MCQ `explanation`, engine persistence, `maxLength={1000}`, busy input lock, `finally` race fix, sequential client bulk regen, `loadError` UI, responsive layout | `TASK-11` |
| `apps/web/src/features/export/{export-serializers,ExamPaperPreview,AnswerKeyPreview,ExportConfigSidebar,useExportStudio}.tsx|.ts` + `ProjectExportStudioPage.tsx` | Existing | `@page` print margins, full Word `.doc` layout/rubric/explanation parity, QTI `marks` & metadata, Booklet B label, 0-question disable, full `Reset Layout`, fix zoom & `courseCode` race | `TASK-12` |
| `apps/web/src/features/practice/{PracticeQuestionCard,PracticeQuestionMatrix,PracticeScorecardView,ScientificCalculatorModal,usePracticeSession}.tsx|.ts` + `ProjectPracticeStudioPage.tsx` | Existing | Open written-answer UI + Matrix + `Clear Response` + Scorecard `rubric_criteria`, `Review in Practice` `verifiedIds`, Mock mode lock, `Enter` key guard, periodic/`beforeunload` timer save, calculator ops/keyboard | `TASK-12` |
| `apps/api/src/scripts/{benchmark-ablation,evaluate-sme}.ts` + `ablation-dataset.sample.json` | Existing + New (`evaluate-sme.ts`) | Real `A0`–`A4` runner (no `slice(0, 80)` hack), wall-clock p50/p95 latency, JSON failure/yield metrics, blind SME CSV export/scorer (AKCR, SAS, HR, 6×6 Bloom, κ, CIs, McNemar, validator P/R/F1) | `TASK-13` |
| `tests/e2e/authenticated-workflows.spec.ts`, `docs/decisions/ADR-003-*.md`, `docs/DEPLOYMENT_GUIDE.md`, `docs/ABLATION_RESULTS_DEFENSE_README.md`, `docs/LOG.md` | New + Existing | Authenticated mocked E2E workflows, ADR-003, deployment/migration notes, verified log entry | `TASK-14` |

---

## 6. Contracts and invariants

Restated here so every task builds against identical interfaces:

1. **ISO Datetime (`packages/contracts/src/common/index.ts`)**: `isoDatetimeSchema = z.string().datetime({ offset: true })` (accepts both `Z` and `+00:00` Postgres `timestamptz`).
2. **Model Allowlists (`packages/contracts/src/common/index.ts`)**:
   - `MODEL_PROVIDER_VALUES = ['ollama', 'gemini', 'groq'] as const`
   - `OLLAMA_MODEL_TAG_REGEX = /^[a-z0-9._-]+(?::[a-z0-9._-]+)?$/i`
   - `ALLOWED_GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash-lite', 'gemini-2.0-flash'] as const`
   - `ALLOWED_GROQ_MODELS = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen-2.5-32b'] as const`
3. **`GenerateOptions` (`apps/api/src/ai/providers/ai-provider.ts`)**:
   ```ts
   export interface GenerateOptions {
     format?: 'json';
     maxTokens?: number;
     model?: string;
     prompt: string;
     seed?: number;
     signal?: AbortSignal;
     system?: string;
     temperature?: number;
     timeoutMs?: number;
   }
   ```
4. **Embedding Service (`apps/api/src/services/embedding-service.ts`)**:
   ```ts
   export const EXPECTED_EMBEDDING_DIMENSION = 768;
   export async function embedText(text: string, options?: { signal?: AbortSignal }): Promise<number[] | null>;
   export async function runEmbeddingPreflight(): Promise<{ dimension: number; model: string; provider: 'ollama' | 'gemini'; success: boolean }>;
   ```
5. **SQL RPCs (`202612260001_production_hardening_and_question_vectors.sql`)**:
   - `public.match_project_questions(match_project_id uuid, query_embedding vector(768), match_count int DEFAULT 20, exclude_question_id uuid DEFAULT NULL)` → returns `(question_id uuid, question_version_id uuid, question_text text, similarity double precision)` (RLS-respecting `SECURITY INVOKER`).
   - `public.allocate_next_question_sort_order(p_project_id uuid, p_count int DEFAULT 1)` → `integer` (locks `projects` row `FOR UPDATE`, returns first allocated `sort_order`).
   - `public.next_question_version_number(p_question_id uuid)` → `integer` (locks `questions` row `FOR UPDATE`, returns `COALESCE(MAX(version_number), 0) + 1`).
6. **Validation Engine v2 (`VALIDATOR_VERSION = 'v2.0.0'`)**:
   - Check types: `'GROUNDING' | 'BLOOM_ALIGNMENT' | 'STYLE_ALIGNMENT' | 'STRUCTURAL' | 'MCQ_VALIDITY' | 'DUPLICATE' | 'ANSWER_KEY_VERIFICATION'`.
   - `overall_result`: `'FAIL'` if any of `GROUNDING`, `STRUCTURAL`, `MCQ_VALIDITY`, `DUPLICATE` (under `PREVENT`), `BLOOM_ALIGNMENT` (L1 collapse on L3–L6), or `ANSWER_KEY_VERIFICATION` returns `'FAIL'`.
7. **API Envelopes**:
   - `GET /api/v1/projects` adds `resource_count: number`, `topic_count: number`, `question_count: number` per active project row.
   - `GET /api/v1/projects/:projectId/topics` includes real computed `confidence_avg: number | null` on both modules and subtopics.
   - `POST /api/v1/projects/:projectId/resources/:resourceId/process` returns `202 Accepted`.
   - `POST /api/v1/projects/:projectId/questions/:questionId/revalidate` returns `200 OK`.
8. **Frontend `ActiveGenerationState` (`apps/web/src/app/services/generation-manager.ts`)**: adds `reviewCount: number`, `completedPlanItems: number`, `totalPlanItems: number`, and `status` supports `'POLLING_ERROR'`.

---

## 7. Task and prompt index

| Task | Prompt file | Outcome | Depends on | Parallel-safe | Wave |
|---|---|---|---|---|---|
| `TASK-01` | [01-db-rls-integrity-and-vector-dedup-migration.md](IMPLEMENTATION_PLAN_V2_prompts/01-db-rls-integrity-and-vector-dedup-migration.md) | Hardened RLS, archive-first DB guards, `active_processing_run_id`, `question_versions.embedding` + HNSW + RPCs, indexes, atomic `FOR UPDATE` RPCs | None | Yes (with `TASK-02`) | 1 |
| `TASK-02` | [02-backend-security-contracts-cursors-and-zip-hardening.md](IMPLEMENTATION_PLAN_V2_prompts/02-backend-security-contracts-cursors-and-zip-hardening.md) | Model allowlist, ZIP-bomb caps, magic-byte/upload guards, rate limiter, `offset: true` cursors, `system`/`prompt` split, `keepAliveTimeout`, contract sync | None | Yes (with `TASK-01`) | 1 |
| `TASK-03` | [03-job-resilience-startup-reaper-and-embedding-provider.md](IMPLEMENTATION_PLAN_V2_prompts/03-job-resilience-startup-reaper-and-embedding-provider.md) | `embedding-service.ts` (Ollama default + opt-in Gemini 768-d), `AsyncSemaphore`, startup stale-job reaper, `SIGTERM` shutdown, skip PYQ embeds | `TASK-01`, `TASK-02` | Yes (with `TASK-07`) | 2 |
| `TASK-07` | [07-frontend-auth-session-isolation-and-workspace-fixes.md](IMPLEMENTATION_PLAN_V2_prompts/07-frontend-auth-session-isolation-and-workspace-fixes.md) | Shared `AuthProvider`, `userId`-scoped cache, `?redirectTo=` & `401` loop fix, `WorkspacePage` real counts/pagination/Create modal error, a11y | `TASK-02` | Yes (with `TASK-03`) | 2 |
| `TASK-04` | [04-multi-pdf-topic-inference-and-chunk-mapping.md](IMPLEMENTATION_PLAN_V2_prompts/04-multi-pdf-topic-inference-and-chunk-mapping.md) | Multi-PDF grouped sampling, `[Document: filename]` headers, `num_ctx`/`maxTokens` fix, scoped `resource_ids`, `pgvector` chunk-to-topic mapping, real `confidence_avg` | `TASK-01`, `TASK-03` | Yes (Wave 3) | 3 |
| `TASK-05` | [05-persistent-pgvector-dedup-and-regeneration-pipeline.md](IMPLEMENTATION_PLAN_V2_prompts/05-persistent-pgvector-dedup-and-regeneration-pipeline.md) | 100% `question_versions.embedding` dedup, `curVer` prompt + dedup check, alt-chunk regen on guidance, server `AbortSignal`, atomic RPCs, batch `priorStems` | `TASK-01`, `TASK-02`, `TASK-03` | Yes (Wave 3) | 3 |
| `TASK-08` | [08-frontend-resources-multi-pdf-upload-and-live-status.md](IMPLEMENTATION_PLAN_V2_prompts/08-frontend-resources-multi-pdf-upload-and-live-status.md) | Multi-file upload queue, `"Process all staged"`, WebCrypto SHA-256, `UPLOADING` rows, live `FAILED`/Scanned poll, pagination, PYQ/drawer fixes | `TASK-02`, `TASK-07` | Yes (Wave 3) | 3 |
| `TASK-10` | [10-frontend-generation-studio-and-polling-fixes.md](IMPLEMENTATION_PLAN_V2_prompts/10-frontend-generation-studio-and-polling-fixes.md) | Fix topic `25%`/`0%` drop, `generationManager` stuck-active & `review_count`, `activeStreamQuestion`, honest badges, preset & export-spec fixes | `TASK-07` | Yes (Wave 3) | 3 |
| `TASK-12` | [12-frontend-export-and-practice-studios-fixes.md](IMPLEMENTATION_PLAN_V2_prompts/12-frontend-export-and-practice-studios-fixes.md) | Export `@page`/Word/QTI/Booklet B parity; Practice open written Qs, Matrix, `Clear Response`, Scorecard rubrics, `verifiedIds`, Mock lock, timer save | `TASK-07` | Yes (Wave 3) | 3 |
| `TASK-06` | [06-validation-engine-v2-accuracy-and-answer-key-verification.md](IMPLEMENTATION_PLAN_V2_prompts/06-validation-engine-v2-accuracy-and-answer-key-verification.md) | Validation v2 (`v2.0.0`): real question-to-chunk grounding, MCQ options checked, `ANSWER_KEY_VERIFICATION` blind-solve, hard-gated Bloom/giveaway/distractor, top-2 chunk RAG | `TASK-04`, `TASK-05` | Yes (Wave 4) | 4 |
| `TASK-09` | [09-frontend-topics-studio-controls-and-state-fixes.md](IMPLEMENTATION_PLAN_V2_prompts/09-frontend-topics-studio-controls-and-state-fixes.md) | Selected subtopic Archive button, real `source`/`confidence_avg`, parent evidence click, loading/busy/error guards, `resource_ids` multi-select | `TASK-04`, `TASK-07` | Yes (Wave 4) | 4 |
| `TASK-11` | [11-frontend-question-bank-and-regeneration-ux-fixes.md](IMPLEMENTATION_PLAN_V2_prompts/11-frontend-question-bank-and-regeneration-ux-fixes.md) | Null-topic filter, `Bulk Accept` safety, `Edit Version` lock/guards, MCQ `explanation`, regen engine persist/`maxLength`/cancel race, sequential client bulk regen | `TASK-05`, `TASK-07` | Yes (Wave 4) | 4 |
| `TASK-13` | [13-reproducible-ablation-harness-and-sme-evaluation-kit.md](IMPLEMENTATION_PLAN_V2_prompts/13-reproducible-ablation-harness-and-sme-evaluation-kit.md) | Fix `benchmark-ablation.ts` (real `A0`–`A4` runner, no `slice(0, 80)` hack, p50/p95 latency), add `evaluate-sme.ts` blind CSV export & statistical scorer | `TASK-05`, `TASK-06` | No | 5 |
| `TASK-14` | [14-integration-e2e-verification-adr-and-docs-sync.md](IMPLEMENTATION_PLAN_V2_prompts/14-integration-e2e-verification-adr-and-docs-sync.md) | Tests for `executeGenerationRun`/`processResourcePipeline`, Playwright authenticated mocked workflows, `ADR-003`, `DEPLOYMENT_GUIDE.md`, `ABLATION_RESULTS_DEFENSE_README.md`, `LOG.md`, full verification | `TASK-01`..`TASK-13` | No | 6 |

---

## 8. Detailed tasks

### `TASK-01` — Database RLS Hardening, Archive-First Guards, Vector Dedup Schema & Atomic RPCs
- **Objective:** Close all PostgreSQL/RLS cross-tenant and cross-project holes (`REV-101`, `REV-102`, `REV-109`), prevent hard deletes and `ON DELETE CASCADE` provenance loss (`REV-111`), add `active_processing_run_id` (`REV-113`), missing indexes (`REV-112`), `question_versions.embedding vector(768)` + `match_project_questions` RPC (`REV-104`), and atomic `FOR UPDATE` RPCs.
- **Design decisions:** Single additive migration `202612260001_production_hardening_and_question_vectors.sql`; never edit prior migrations; preserve existing data with safe backfills (`active_processing_run_id`, deduplicate `duplicate_matches` before unique constraint).
- **Implementation guidance:** Add CHECK constraints (`is_system`, `topics.parent_id <> id`, `generation_runs` enums/counts, `questions.status`, `question_versions.version_number >= 1`, `validation_*` checks), drop `FOR ALL` policies in favor of `SELECT`/`INSERT`/`UPDATE` with both-endpoint project ownership checks, drop direct `storage.objects` `DELETE` policy, switch `question_source_refs.chunk_id` to `ON DELETE RESTRICT`, add `resource_chunks (project_id, processing_run_id)`, `questions (generation_run_id)`, `questions (current_version_id)`, `question_versions (topic_id)`, `generation_presets` indexes, partial unique `resource_processing_runs (resource_id) WHERE status IN ('PENDING','RUNNING')`, `question_versions_embedding_hnsw_idx`, `match_project_questions`, hardened `match_resource_chunks` (joining `r.active_processing_run_id`, `p.archived_at IS NULL`, safe `hnsw.iterative_scan`), and atomic `FOR UPDATE` RPCs.
- **Files:** `supabase/migrations/202612260001_production_hardening_and_question_vectors.sql` (new), `apps/api/test/db-migrations.test.ts` (new).
- **Tests:** Static SQL assertions checking every required policy/constraint/RPC/index + opt-in live `TEST_DATABASE_URL` test block verifying `is_system=true` denial (`42501`), cross-user `generation_runs` denial, hard-delete denial, and `match_project_questions` isolation.
- **Acceptance criteria:** Migration parses cleanly, contains zero destructive drops of user tables/data, enforces every invariant above, and `db-migrations.test.ts` passes.

### `TASK-02` — Backend Security, Model Allowlists, ZIP-Bomb Protection, Rate Limiting & Contract Reconciliation
- **Objective:** Close `REV-106` (cursor/keepAlive), `REV-107`, `REV-108`, `REV-110` (upload/finalize), `REV-112` (rate limiting), `REV-114` (`system`/`prompt` split foundation), and `REV-115` (contract drift).
- **Design decisions:** Zero-dependency `rate-limit.ts` sliding window, strict model allowlists in `@groundq/contracts`, `z.string().datetime({ offset: true })`, magic-byte extraction guard, `2mb` JSON limit, `keepAliveTimeout = 61_000`.
- **Implementation guidance:** Update contracts, `route-helpers.ts`, `app.ts`, `error-handler.ts`, `require-auth.ts`, `server.ts`, `gemini-provider.ts`, `groq-provider.ts`, `ollama-provider.ts`, `ai-provider.ts` (`signal`), `office-extractor.ts`, `extractors.ts`, `upload.ts`, `projects.ts` (real counts + `owner_id` + cache invalidation), `generation-runs.ts` (`request_id`, run ownership check, sanitized errors), `validation.ts` (`200 OK`).
- **Files:** See Section 5 (`TASK-02` rows).
- **Tests:** Extend `security-hardening.test.ts`, `office-extractor.test.ts`, `hardening.test.ts`, `contracts.test.ts`, and `projects.test.ts` covering `+00:00` cursor decode, `../` model injection, ZIP bomb >1,000 entries / >50 MB total, magic-byte mismatch, finalize on `PROCESSING` → `409`, rate limiter `429`.
- **Acceptance criteria:** All contract/API tests, typecheck, and lint pass; Page 2 cursors with `+00:00` decode cleanly; invalid models return `400`; `PUT` method returned on signed uploads.

### `TASK-03` — Job Resilience, Startup Stale-Job Reaper & Pluggable 768-d Embedding Service
- **Objective:** Eliminate permanent `PROCESSING`/`GENERATING` zombie lockups without Redis and unblock cloud deployments with opt-in Gemini 768-d embeddings while keeping local Ollama default (`REV-106`, `REV-110`).
- **Design decisions:** `embedding-service.ts` defaults to `EMBEDDING_PROVIDER=ollama` (`nomic-embed-text:latest`, 768-d) with optional `gemini` (`gemini-embedding-001`, `outputDimensionality: 768`) and `OLLAMA_AUTH_TOKEN`; `job-runtime.ts` uses `AsyncSemaphore` (1/project, 2 global on Ollama), `recoverStaleJobs()` on startup, and `SIGTERM`/`SIGINT` graceful shutdown; skip PYQ chunk embeddings.
- **Implementation guidance:** Update `env.ts` (blank-string preprocessing + new vars), create `embedding-service.ts` and `job-runtime.ts`, update `resource-processor.ts` (2× embed retry, SHA-256 verification when supplied, `active_processing_run_id` publish, `.is('archived_at', null)` guard), `routes/resources/processing.ts` (`202`, reject `UPLOADING`, rollback on run insert fail, `resource_kind === 'PYQ'` guard on `/analyze-pyq`, paginate `/status`), and `server.ts`.
- **Files:** `env.ts`, `embedding-service.ts` (new), `job-runtime.ts` (new), `resource-processor.ts`, `routes/resources/processing.ts`, `server.ts`.
- **Tests:** `apps/api/test/embedding-and-jobs.test.ts` (new) testing blank env vars, Ollama/Gemini embedding payload shape & 768-d check, `AsyncSemaphore` ordering, `recoverStaleJobs`, PYQ skip, and rollback on run insert error.
- **Acceptance criteria:** Zero uploads stuck permanently after simulated crash/restart; PYQ files skip embeddings; cloud deploys succeed with `EMBEDDING_PROVIDER=gemini` while local Ollama remains default.

### `TASK-04` — Multi-PDF Topic Inference, Scoped `resource_ids` & Vector Chunk-to-Topic Mapping
- **Objective:** Make uploading multiple PDFs of distinct subjects into one project produce accurate, balanced, uncontaminated 2-level topic maps (`REV-105`, `REV-112`, `REV-113`).
- **Design decisions:** Paginate via `fetchAllRows`, group chunks by `resource_id`, sample proportionally per PDF with `[Document: filename | Page X]` headers, pass `system` separately, set `maxTokens: 2048` + `timeoutMs: env.OLLAMA_TIMEOUT_MS`, scope archiving when `resource_ids` is passed, map chunks via `match_resource_chunks` + word-boundary matching with real `confidence_avg`, and filter all reads by `active_processing_run_id`.
- **Implementation guidance:** Update `routes/topics.ts`, `topic-inferencer.ts`, `topics/extractive-fallback.ts`, `topics/persistence.ts`, `topic-service.ts`, and `pyq-analyzer.ts`.
- **Files:** Those 6 files + `apps/api/test/topics-inference.test.ts`.
- **Tests:** Verify 3 interleaved PDFs (equal chunk indices) achieve equal sampling representation (0 skipped PDFs), prompt stays within `num_ctx`, `resource_ids: [pdf2]` preserves `pdf1` inferred topics, `'lock'` does not match `'block'`, `confidence_avg` computed, and archived PDF chunks excluded from `GET /topics` and `GET /evidence`.
- **Acceptance criteria:** All topic-inference & PYQ tests pass with zero skipped PDFs or cross-PDF contamination.

### `TASK-05` — Persistent 100% `pgvector` Question Deduplication & Hardened Regeneration Pipeline
- **Objective:** Fix the uncommitted `slice(-6) + top 6` dedup regression, compare regenerations against `curVer`, make `instructorGuidance` succeed reliably, wire server-side `AbortSignal` on cancel, eliminate `23505`/`sort_order` races, and add `priorStems` to cloud batch generation (`REV-104`, `REV-111`, `REV-114`).
- **Design decisions:** Persist `question_versions.embedding` on generation/regeneration/manual revalidation; query `match_project_questions` RPC (passing `exclude_question_id: null` on regen so `curVer` is checked!) with full in-memory fallback when offline/in tests; put `curVer.question_text` at the **END** of `priorStemsForPrompt`; retrieve alternate topic/project chunks via `match_resource_chunks` when `instructorGuidance` is set or validation fails; wire `response.on('close')` `AbortSignal` into `regenerateQuestionInPlace` → `AIProvider.generate`; pre-check cloud API keys & throw `HttpError` (never swallow as generic 500); call `next_question_version_number` & `allocate_next_question_sort_order` RPCs.
- **Implementation guidance:** Update `duplicate-detector.ts`, `regenerator.ts`, `synthesizer.ts`, `persistence.ts` (generation & validation), `question-generator.ts`, `routes/questions/mutations.ts`, and `routes/questions/versions.ts`.
- **Files:** Those files + `apps/api/test/generation.test.ts`, `apps/api/test/question-validator.test.ts`.
- **Tests:** Verify >12-item bank detects old paraphrase via RPC & fallback; regen rejects near-identical `v2` vs `v1`; `curVer.question_text` is present in LLM prompt even with 10 prior items; `AbortSignal` aborts provider call and skips DB insert; missing `GEMINI_API_KEY` returns `400 CONFIGURATION_ERROR`; `batch` synthesis prompt includes `priorStems`.
- **Acceptance criteria:** Zero 12-item blind spots, zero zombie DB writes on abort, zero `23505` race paths, all API tests pass.

### `TASK-06` — Validation Engine v2 (`v2.0.0`): Real Grounding, Answer-Key Verification & Strict Multi-PDF Retrieval
- **Objective:** Close `REV-103` and dramatically improve real factual & pedagogical accuracy by verifying answer keys independently and removing grounding shortcuts.
- **Design decisions:**
  - `GROUNDING`: Remove `cos(topicName, chunk)` (was 45% of score) and remove the 12-char `citation_anchor` `>=0.78` bypass; include MCQ options text in lexical & semantic evaluation against the cited chunk(s).
  - `ANSWER_KEY_VERIFICATION`: New `apps/api/src/services/validation/answer-verifier.ts` running a blind-solve verification prompt (`temperature: 0`, no `is_correct` revealed) confirming the solver agrees with the keyed option (or `model_answer` entailment for subjective) and flags unanswerable/multi-correct items as `FAIL`. Mode controlled by `env.VALIDATION_ENABLE_LLM_VERIFIER` (`'auto'` = enabled for `gemini`/`groq` & disabled for CPU `ollama` unless forced `'true'`).
  - Hard-gate `BLOOM_ALIGNMENT` (L1 recall prefix on L3–L6 → `FAIL`), giveaway MCQ options (`"All/None of the above"` → `FAIL`), and distractor cosine `> 0.85` (near-duplicate of key → `FAIL`).
  - `chunk-selector.ts`: Filter strictly by `active_processing_run_id`, prefer within-topic/within-resource chunks (never silently jump to unrelated PDFs), and attach up to 2 complementary adjacent/similar chunks when available.
- **Files:** `validation/types.ts`, `validation/checks.ts`, `validation/answer-verifier.ts` (new), `question-validator.ts`, `generation/chunk-selector.ts`, `generation/synthesizer.ts`, `question-generator.ts`, `packages/contracts/src/validation/index.ts`.
- **Tests:** Verify hallucinated stem copying 12-char chunk substring **FAILS** `GROUNDING`; wrong answer key **FAILS** `ANSWER_KEY_VERIFICATION`; `"Define deadlock"` requested as `analyze` **FAILS** `BLOOM_ALIGNMENT`; `"All of the above"` **FAILS** `MCQ_VALIDITY`; `cos > 0.85` distractor **FAILS**; `chunk-selector` stays inside topic PDF instead of jumping across subjects.
- **Acceptance criteria:** `VALIDATOR_VERSION === 'v2.0.0'`, zero bypasses, all unit tests pass.

### `TASK-07` — Frontend Auth Provider, User-Scoped Cache Isolation & Workspace Fixes
- **Objective:** Fix all `UI-AUTH` and `UI-WORK` defects (shared `AuthProvider`, cross-user cache leak, `?redirectTo=` race, `401` loop, Workspace real counts/pagination/Create modal error/archived links, Landing & Modal a11y).
- **Design decisions:** Single `AuthProvider` context + `<Outlet />` protected route; `session-store` keys prefixed with `userId` (`groundq_v2_${userId}_cache_${projectId}`); `api-client.ts` registers an auth-error handler calling local `signOut()` + cache clear on `401`, throws on `200 text/html`, and surfaces Zod `details`.
- **Files:** `useAuthSession.ts`, `session-store.ts`, `api-client.ts`, `download.ts`, `App.tsx`, `AuthGuards.tsx`, `ErrorBoundary.tsx`, `ui.tsx`, `AuthPages.tsx`, `LandingPage.tsx`, `WorkspacePage.tsx`, `Modal.tsx`, `InferenceEngineModal.tsx`, `WorkspaceHeader.tsx`, `features/workspace/*`.
- **Tests:** Expand `apps/web/test/app.test.tsx`, `api-client.test.ts`, and `workspace.test.tsx` verifying `userId` cache separation, `GuestRoute` preserving `?redirectTo=`, Create modal inline error & `maxLength={120}`, real telemetry counts, pagination, and disabled links on archived cards.
- **Acceptance criteria:** Zero cross-user cache bleed, zero remount spinners across pipeline tabs, zero `0`-count telemetry on populated projects, all web tests pass.

### `TASK-08` — Frontend Resources Studio: Multi-File Upload, Real SHA-256 & Live Failure Status
- **Objective:** Fix all `UI-RES` defects and turn multi-PDF ingestion into a smooth, transparent workflow.
- **Design decisions:** `<input multiple>` staged queue with per-file classification & progress + abort-on-close; `"Process all staged"` sequential action; real WebCrypto SHA-256 (`crypto.subtle.digest('SHA-256', ...)`); render `UPLOADING` rows with Archive/Retry and stop infinite polling on stale `UPLOADING`; poll `/status` when transitioning into `FAILED` so `ScannedDocumentAlert` & error messages show live; load all resource pages via cursor; gate `"Infer Topics"` on non-PYQ `READY` resources; navigate to `/topics` even on `is_fallback` with banner; default PYQ `bypass_cache: false` with explicit Re-analyze & cross-row lock; derive `selectedDrawerResource` by ID.
- **Files:** `UploadResourceModal.tsx`, `ResourcesTable.tsx`, `ResourceInspectorDrawer.tsx`, `ScannedDocumentAlert.tsx`, `ResourceFiltersBar.tsx`, `useProjectResources.ts`, `ProjectResourcesPage.tsx`.
- **Tests:** Expand `apps/web/test/resources.test.tsx` covering multi-file staging, `UPLOADING` row rendering, live `FAILED` error & scanned banner, non-PYQ gating, `is_fallback` navigation, SHA-256 fallback label, and `/` shortcut focus.
- **Acceptance criteria:** All resource studio controls match actual backend behavior; zero fabricated `240` tokens or fake UUID checksums.

### `TASK-09` — Frontend Topics Studio: Archive Fix, Real Badges & Multi-PDF Inference Selection
- **Objective:** Fix all `UI-TOP` defects.
- **Design decisions:** Keep Archive button visible alongside `→` on selected subtopic; show `source === 'INFERRED'` accurately and real `confidence_avg` (or omit % when null); make parent modules clickable to inspect evidence; add `isLoading`, `isCreatingTopic`, and `isLoadingEvidence` (+ `AbortController`) states; rethrow errors in `handleRenameTopic` so Edit modal stays open with inline error; clear/sync `selectedSubtopic` on re-infer/archive/rename and flip to `'empty'` on last module archive; add resource multi-select checkboxes passing `resource_ids` to `POST /topics/infer`; fix search placeholder and label chunk ID honestly (no fake `sha256:`).
- **Files:** `TopicHierarchyTree.tsx`, `TopicEvidenceInspector.tsx`, `AddTopicDrawer.tsx`, `useProjectTopics.ts`, `ProjectTopicsPage.tsx`.
- **Tests:** Expand `apps/web/test/topics.test.tsx` covering archiving selected subtopic, Edit modal error retention, `AddTopicDrawer` busy state, parent module selection, real `INFERRED` badge, and `resource_ids` payload.
- **Acceptance criteria:** Every button and badge in Topics Studio is truthful and working end-to-end.

### `TASK-10` — Frontend Generation Studio & `generationManager` Polling Fixes
- **Objective:** Fix all `UI-GEN` defects.
- **Design decisions:** Initialize `topicWeights[module.id]` on check (preventing phantom `25%` vs `0%` silent drop) and validate `sum > 0%`; transition `generationManager` to `'POLLING_ERROR'` on `401`/`403`/`404` or max retries with Retry/Dismiss UI; track `reviewCount` & `progress.completed_plan_items`; populate `activeStreamQuestion` during active polling & clear on `registerRun`; align initial `Balanced Exam Prep` state (`50/30/20`); highlight all Difficulty/Format preset buttons accurately; add draft numeric input state; add `isSavingPreset` & inline error on `SavePresetModal`; fix `handleExportSpec` deps & `model_provider`; raise PYQ count cap to `100`; remove fake `18ms`/`42ms`/`100% Locked`/`ENGINE: READY` strings.
- **Files:** `generation-manager.ts`, `PresetArchetypeGrid.tsx`, `TopicTargetsSection.tsx`, `DifficultyAndFormatSection.tsx`, `QualityInvariantsSection.tsx`, `SavePresetModal.tsx`, `CockpitSidebar.tsx`, `useGenerationStudio.ts`, `ProjectGenerationPage.tsx`.
- **Tests:** Expand `apps/web/test/generation.test.tsx` covering newly-checked module persistence in blueprint payload, `generationManager` 404/retry-exhaustion unlock, `review_count` display, `SavePresetModal` double-submit guard, and `Export Spec` `model_provider`.
- **Acceptance criteria:** No silent topic drops, no permanently disabled Generate button, no hardcoded fake telemetry.

### `TASK-11` — Frontend Question Bank & Regeneration UX Overhaul
- **Objective:** Fix all `UI-QBANK` defects, complete uncommitted regeneration fixes, and eliminate bulk-regeneration timeouts.
- **Design decisions:** Fix null-topic filter sentinel; require selection or confirmation dialog on `Bulk Accept` (display exact count); prune `bulkSelectedIds` on filter change/archive; guard `Edit Version` against `ACCEPTED` lock + validate min stem/options matching Zod + show `"Needs Revalidation"` badge on unvalidated edits + disable close while saving; display overall `explanation` on MCQs & `formatOriginLabel` for `AI_REGENERATED`; persist last-used regen engine (don't reset to Mistral on open); add `maxLength={1000}` + counter; disable all drawer/modal controls while `isRegenerating`; fix `AbortError` check (`err?.name === 'AbortError'`) and `finally` race (`if (ref.current === controller)`); switch bulk regen to **sequential per-question client loop** calling `POST .../regenerate` with live `i/N` progress & instant Cancel; add `loadError` + Retry state; slim `sessionStorage` cache & avoid duplicate fetch on terminal mount; remove `qst-842-` demo branches from production hook (keep test fixture support cleanly typed); fix narrow-viewport responsive overflow.
- **Files:** `RegenerateTweakDrawer.tsx`, `BulkRegenerateModal.tsx`, `EditQuestionVersionModal.tsx`, `QuestionFiltersSidebar.tsx`, `QuestionFeedList.tsx`, `QuestionInspectorPane.tsx`, `useQuestionsBank.ts`, `ProjectQuestionsPage.tsx`, `apps/web/vite.config.ts` (document proxy behavior or use relative `/api/v1` in dev).
- **Tests:** Expand `apps/web/test/questions.test.tsx` covering null-topic filter, `Bulk Accept` confirmation, `maxLength={1000}`, engine persistence across reopen, cancel-then-retry `isRegenerating` race, sequential bulk progress/partial failure preservation, and MCQ `explanation` rendering.
- **Acceptance criteria:** Single & bulk regeneration handle guidance, cancellation, errors, and partial success cleanly with zero timeout walls or UI races.

### `TASK-12` — Frontend Export Studio & Practice Studio Fixes
- **Objective:** Fix all `UI-EXP` and `UI-PRAC` defects.
- **Design decisions:**
  - **Export Studio:** Dynamic `@page` print style with real `printMargin` (remove `print:p-0` stripping) and `print:overflow-visible`; extend `buildWordHtml` with `fontSize`, `gridFormat` (`single`/`two-col`/`ruled`), `printMargin`, `renderCandidateBox`, Answer Key `correctOpt.explanation` + `rubric_criteria`; add `BOOKLET A`/`B` header to `AnswerKeyPreview`; QTI `SCORE` uses real `marks`, adds `explanation`/`model_answer`/`rubric_criteria`/Bloom metadata; disable exports when 0 questions selected; fix `Reset Layout` (all 14 fields), `Reset to Accepted` (when 0 accepted, show empty notice instead of selecting rejected), dynamic default `examDate`, `courseCode` user-edit guard, honest footer labels, zoom layout wrapper.
  - **Practice Studio:** Replace collapsed Scratchpad with prominent written-answer textarea for Short/Long Answer; include `freeResponseAnswers` in `PracticeQuestionMatrix` and `handleClearResponse`; pass `freeResponseAnswers` & `rubric_criteria` to `PracticeScorecardView`; populate `verifiedIds` on `"Review in Practice Studio"`; lock/confirm mode switcher during active Mock Exam; compute real marks via `getDefaultMarks()`; show per-option distractor `explanation` in Practice mode; fix global `Enter` key ignore list; persist Mock timer every 10s + `beforeunload`; intersect restored `sessionStorage` IDs with active `questions`; add calculator keyboard/backspace/scientific buttons.
- **Files:** `apps/web/src/features/export/*`, `ProjectExportStudioPage.tsx`, `apps/web/src/features/practice/*`, `ProjectPracticeStudioPage.tsx`.
- **Tests:** Expand `export.test.tsx`, `export-serializers.test.ts`, `practice.test.tsx`, `practice-utils.test.ts`.
- **Acceptance criteria:** Print/Word/QTI settings match preview faithfully; Short/Long Answer Practice Studio flow works end-to-end; Mock Exam integrity & keyboard navigation work cleanly.

### `TASK-13` — Reproducible `A0`–`A4` Ablation Harness & Blind SME Evaluation Kit
- **Objective:** Replace toy/circular evaluation (`EVAL-01`) with a scientifically defensible benchmark runner and institutional accuracy toolkit (without fabricating numbers).
- **Design decisions:**
  - Rewrite `apps/api/src/scripts/benchmark-ablation.ts`: remove `citationAnchor: chunk.text.slice(0, 80)` hack (use model-emitted `citation_anchor` or empty string in live/offline eval), remove benchmark-only trigram metric so reported dup % equals production validator dup %, run **all 5 stages `A0`–`A4`** in `--live` mode using real production services (`A0`: direct prompt, `A1`: blueprint constraints, `A2`: RAG + constraints, `A3`: RAG + Validation v2 retries, `A4`: full GroundQ + `pgvector` dedup), record raw JSON outputs, JSON-parse failure rate, retry counts, net yield %, and true end-to-end wall-clock latency (mean/p50/p95).
  - Create `apps/api/src/scripts/evaluate-sme.ts` with `--export-blind <run.json> --out <sheet.csv>` (shuffled, stage-blinded rating sheet for faculty: `answer_key_correct`, `syllabus_aligned`, `hallucinated`, `expert_bloom`, `distractor_quality_1_5`, `is_duplicate`) and `--score <rated_r1.csv> [--rater2 <rated_r2.csv>] --meta <run.json> --out <summary.json>` computing AKCR, SAS, HR, DQ, DR, 6×6 Bloom confusion matrix, Cohen's κ, 95% bootstrap CIs, McNemar paired p-values, and validator Precision/Recall/F1.
  - Add `"evaluate:sme"` script to root `package.json`.
- **Files:** `apps/api/src/scripts/benchmark-ablation.ts`, `apps/api/src/scripts/ablation-dataset.sample.json` (include `citation_anchor` + ungrounded/wrong-key negative controls), `apps/api/src/scripts/evaluate-sme.ts` (new), `apps/api/test/benchmark-eval.test.ts` (new), `package.json`.
- **Tests:** Unit tests verifying `evaluate-sme.ts` computes exact AKCR, Cohen's κ, confusion matrix, CIs, McNemar, and validator P/R/F1 on synthetic fixtures, and confirming `benchmark-ablation.ts` offline negative control **fails** grounding (no self-fulfilling hack).
- **Acceptance criteria:** `corepack pnpm benchmark:ablation -- --no-embeddings --out .tmp-ablation-v2.json` exits `0` with realistic non-inflated negative control scores; `evaluate-sme.ts` tests pass; zero manuscript numbers fabricated.

### `TASK-14` — Integration/E2E Tests, ADR-003, Deployment Notes, Log Update & Full Verification
- **Objective:** Close critical test coverage gaps (`TEST-01`), document V2 architectural additions (`ADR-003`), update deployment/defense docs (NOT protected authoritative docs), and run the full monorepo verification suite.
- **Design decisions:** Add focused unit/integration tests for `executeGenerationRun` (retry loop, deficit replenishment, `DatabasePersistenceError` halt, budget cutoff), `processResourcePipeline` (happy path, batch persistence, cited-chunk preservation on reprocess), and Playwright authenticated mocked workflows (`tests/e2e/authenticated-workflows.spec.ts` using `page.route()` — zero live secrets needed). Add `docs/decisions/ADR-003-production-hardening-vector-dedup-and-validation-v2.md`, update `docs/DEPLOYMENT_GUIDE.md` (legacy storage key migration checklist, `EMBEDDING_PROVIDER=gemini`, `OLLAMA_AUTH_TOKEN`, `VALIDATION_ENABLE_LLM_VERIFIER`, single-process rate-limit/reaper notes), add benchmark instructions to `docs/ABLATION_RESULTS_DEFENSE_README.md`, and append verified entry to `docs/LOG.md`.
- **Files:** `apps/api/test/generation-run-pipeline.test.ts` (new), `apps/api/test/resource-processor-pipeline.test.ts` (new), `tests/e2e/authenticated-workflows.spec.ts` (new), `docs/decisions/ADR-003-production-hardening-vector-dedup-and-validation-v2.md` (new), `docs/DEPLOYMENT_GUIDE.md`, `docs/ABLATION_RESULTS_DEFENSE_README.md`, `docs/LOG.md`.
- **Tests:** Run full suite: `corepack pnpm format:check` (scoped check if untracked `.md` present), `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build`, `corepack pnpm test:e2e`, `corepack pnpm benchmark:ablation -- --no-embeddings`.
- **Acceptance criteria:** Every test suite passes (exit `0`), zero protected `docs/` files touched, `docs/LOG.md` updated with exact commands/results and real date.

---

## 9. Cross-cutting concerns

### Security and privacy
- Zero privileged keys (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OLLAMA_AUTH_TOKEN`) exposed to `apps/web` or leaked in error messages.
- Local Ollama (`nomic-embed-text:latest` + `mistral:latest`) remains the default; cloud inference and Gemini embeddings are strictly opt-in.
- Cross-tenant and cross-project isolation enforced at both Express API and PostgreSQL RLS + Storage prefix layers.

### Performance and reliability
- Persistent `question_versions.embedding` + HNSW turns bank deduplication from O(N) HTTP embedding calls into O(log N) sub-5ms pgvector queries.
- Paginated `fetchAllRows` eliminates silent PostgREST 1,000-row truncation on large multi-PDF courses.
- `AsyncSemaphore` + `recoverStaleJobs` + `SIGTERM` handling prevent OOM thrashing and permanent `PROCESSING` deadlocks on container restarts.
- Server-side `AbortSignal` propagation eliminates zombie CPU inference on user cancel.

### Compatibility / migration / rollback
- Apply migrations in strict order: `202612250001_storage_owner_rls.sql` (first verify/backfill any legacy unprefixed storage object keys) → `202612260001_production_hardening_and_question_vectors.sql`.
- `question_versions.embedding` is nullable, so existing questions remain readable immediately; run optional backfill or revalidation to populate vectors on historical questions.
- Rollback: Revert application commit; additive nullable columns (`active_processing_run_id`, `embedding`) and new indexes/RPCs are backward-compatible with prior reads.

---

## 10. Assumptions and blockers

- **Remote Supabase migration application (operator step):** Execution agents may lack live hosted Supabase credentials; `TASK-01` writes and tests the SQL migration (with opt-in live `TEST_DATABASE_URL` test suite), and the operator applies `202612250001` + `202612260001` via Supabase CLI/Dashboard.
- **Human SME annotation (post-implementation):** `TASK-13` ships the reproducible `benchmark-ablation.ts` + `evaluate-sme.ts` tooling; generating final publication numbers requires running `--live` on target hardware and collecting blind faculty ratings.
- **Protected documentation (`AGENTS.md`):** `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, and `docs/API_SPEC.md` must NOT be modified unless the user explicitly approves.
- **Deferred V2 tenancy:** Organization/Department/Faculty RBAC and billing quotas are outside GroundQ V1 scope (`docs/PRD.md` §3.1).

---

## 11. Execution instructions

1. Run **one prompt file at a time** from `IMPLEMENTATION_PLAN_V2_prompts/` in dependency-wave order (do NOT paste multiple prompts into one mega-prompt).
2. Tasks in the same wave marked **Parallel-safe** may run in parallel only in isolated branches/worktrees if you want concurrent agents; otherwise execute strictly sequentially `01 → 02 → 03 → 07 → 04 → 05 → 08 → 10 → 12 → 06 → 09 → 11 → 13 → 14`.
3. After each prompt finishes, review its required completion note (files changed, behavior implemented, tests run/results, deviations/blockers) before starting downstream dependent prompts.
4. Stop and escalate immediately if a verification fails twice or an assumption changes materially.

---

## 12. Definition of done

- All 14 tasks (`TASK-01`–`TASK-14`) implemented cleanly with every acceptance criterion met.
- `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build`, `corepack pnpm test:e2e`, and `corepack pnpm benchmark:ablation -- --no-embeddings` all exit `0`.
- Protected authoritative documents (`docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, `docs/API_SPEC.md`) untouched.
- `docs/research_paper.tex` contains zero fabricated metrics.
- `docs/decisions/ADR-003-production-hardening-vector-dedup-and-validation-v2.md` created and `docs/LOG.md` updated with actual verified results.
