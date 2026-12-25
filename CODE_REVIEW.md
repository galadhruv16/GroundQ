# GroundQ — Full Project Code Review Report

- **Date:** 2026-12-25
- **Repository:** `D:\QuestionGeneration`
- **Branch / Commit:** `main` @ `8b1d625` (working tree clean prior to review artifacts)
- **Reviewer Role:** Independent Reviewer / Architect (`/implementation-cycle` Stage 1 — Read-Only)
- **Scope:** Full-repository review covering backend (`apps/api`), frontend (`apps/web`), shared contracts (`packages/contracts`), database migrations (`supabase/migrations/`), dev/launcher scripts (`scripts/`), deployment/env config, Previous Year Question (PYQ) + notes end-to-end pipeline, PRD & documentation alignment, lightweight local LLM accuracy, and research-paper readiness.
- **Code Modified:** None (read-only audit).

---

## 1. Executive Summary

GroundQ has a strong, well-modularized foundation: clean `pnpm` workspace boundaries, shared Zod contracts (`@groundq/contracts`), strict PostgreSQL RLS on `public.*` domain tables, deterministic LIFO JSON repair, LCG-balanced MCQ shuffling, CSP-safe Practice Studio calculator, and lazy-loaded Vite bundles. Static checks, unit tests, production builds, and Playwright E2E smoke tests all pass.

**Overall Delivery & Publication Verdict: NOT READY YET — CONDITIONAL NO-GO**

- **Product Delivery Readiness:** **NO-GO** until **Critical** cross-tenant Storage RLS exposure (`REV-001`), **High** PYQ + notes pipeline defects (`REV-002`, `REV-003`, `REV-004`, `REV-007`), destructive chunk-deletion reprocessing cascades (`REV-009`), CORS origin broadening (`REV-010`), and Export Answer Key numbering mismatch (`REV-011`) are fixed.
- **Research Paper Publication Readiness:** **NO-GO as currently written** (`REV-005`, `REV-006`, `REV-008`). The current codebase does not implement several claims made in `docs/research_paper.tex` (validation-driven retry/rejection gating, distractor cosine-band check, zero-temperature entailment verifier, `Qwen-2.5-7B`/`LLaMA-3-8B` models), `num_ctx: 2048` + 550-char excerpt slicing degrade lightweight local LLM performance, and `corepack pnpm benchmark:ablation` cannot reproduce the paper's 5-stage $A_0$–$A_4$ table.

---

## 2. PYQ + Notes Upload Feature Audit — Is It Working as Intended?

**Verdict: PARTIALLY WORKING — End-to-End PYQ + Notes Calibration Is Broken in Multiple Places.**

Below is the exact trace of uploading **Previous Year Papers (`PYQ`)** alongside **Course Notes (`STUDY_MATERIAL`)**:

| Pipeline Step                                        |                   Current Status                    | Verified Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| :--------------------------------------------------- | :-------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Upload files**                                  |                     **Partial**                     | Works for digital `.pdf`/`.docx`/`.pptx`. **Broken** for `.doc`/`.ppt` (UI & Zod allow them, Storage migration `202612120001` rejects them leaving orphaned `UPLOADING` rows — `REV-012`). Bucket `resources` has no per-user RLS (`REV-001`).                                                                                                                                                                                                                                                                                                                                                         |
| **2. Process & embed**                               |          **Working (Unsafe on Reprocess)**          | Digital extraction + `page-sliding-v1` chunking + local Ollama `nomic-embed-text:latest` (768-d) work. Reprocessing deletes `resource_chunks` (`resource-processor.ts:297-306`), cascading `ON DELETE CASCADE` to `question_source_refs` and `chunk_topics` (`REV-009`).                                                                                                                                                                                                                                                                                                                               |
| **3. Infer topics from notes + PYQ**                 |                     **Broken**                      | `POST /topics/infer` (`routes/topics.ts:250-264`) does **not** exclude `resource_kind = 'PYQ'` and lacks `.range(0, 9999)` (PostgREST 1,000-row cap). UI defaults to `gemini` and sends uninstalled `qwen2.5:7b` for Ollama (`domain.ts:212`). Re-running inference crashes with Postgres `23505` unique violation (`services/topics/persistence.ts:52-73`). `'operating system'` is blocked in `DISALLOWED_BRANDS` (`text-constants.ts:16`). (`REV-003`, `REV-004`, `REV-015`).                                                                                                                       |
| **4. Analyze PYQ pattern**                           |                     **Broken**                      | `GET /pyq-patterns` (`pyq-analyzer.ts:354`) poisons the shared in-memory `pyqPatternCache` with heuristic regex output, so an explicit `POST /analyze-pyq` (`pyq-analyzer.ts:61-64`) returns the cached heuristic without calling the LLM. `timeoutMs: 30000` (`pyq-analyzer.ts:161`) + `num_ctx: 2048` cause local Ollama PYQ analysis to fail/truncate and silently return heuristic output. `heuristic-parser.ts:144-148` fabricates `>= 4` MCQs, `>= 4` short answers, and `>= 2` long answers even on single-format papers. Frontend `handleAnalyzePyq` sends no `provider`/`model`. (`REV-002`). |
| **5. Apply PYQ blueprint to Generation Studio**      |                     **Partial**                     | `applyPyqPattern` (`useGenerationStudio.ts:171-183`) copies `total_detected_questions` (capped at 25), `bloom_distribution`, `format_distribution`, and `difficulty_distribution`, **but completely drops `topic_distribution`, `recurring_themes`, and `sections`**. `buildActiveTopicMap()` (`useGenerationStudio.ts:517-521`) assigns phantom `25` weight to every selected subtopic, while `chunk_topics` is never linked to parent module IDs. (`REV-002`, `REV-007`).                                                                                                                            |
| **6. Generate questions from notes (excluding PYQ)** | **Core Isolation Works / Planning & Gating Broken** | `fetchStudyChunks` (`chunk-selector.ts:20-26`) **correctly excludes `resource_kind = 'PYQ'`** — this invariant holds. However, `selectChunkForTarget` (`chunk-selector.ts:210-278`) prioritizes `unusedStratum` over `unusedMapped` and silently overwrites `target.topicId` with `linkedTopics[0]`, ignoring user/PYQ topic weights (`REV-007`). Furthermore, validation `FAIL` items (`GROUNDING`, `STRUCTURAL`, `MCQ_VALIDITY`) are persisted without retry/rejection (`REV-005`).                                                                                                                  |

---

## 3. Lightweight Local LLM Accuracy & Research Paper Readiness

### 3.1 Observed Local Environment & Empirical Checks

- **Installed Ollama models on this host:**
  - `nomic-embed-text:latest` (274 MB, 768-d)
  - `phi3:latest` (2.2 GB)
  - `mistral:latest` (4.4 GB)
  - **Note:** `qwen2.5:7b` (referenced by `apps/web/src/types/domain.ts:212` and `docs/research_paper.tex`) is **not** installed locally.
- **Built-in ablation benchmark (`corepack pnpm benchmark:ablation`):**
  - Completed in `2.0s` (exit `0`) over 5 hardcoded samples (`benchmark-ablation.ts`).
  - `A0 (Baseline Direct)`: 2 items, `avgGrounding = 0.798`, `avgLatencyMs = 1.5`, `bloomCompliancePct = 0`, `duplicateRatePct = 0` (**bug:** the two `A0` sample stems are nearly identical, yet `duplicateRatePct` reported `0%` because `useEmbeddings` defaults to `false` and the lexical Jaccard score fell slightly below `0.82`), `structuralPassPct = 100`.
  - `A4 (GroundQ Validated)`: 3 items, `avgGrounding = 0.837`, `avgLatencyMs = 0.4`, `bloomCompliancePct = 100`, `duplicateRatePct = 0`, `structuralPassPct = 100`.
  - **Conclusion:** This harness is a tiny smoke script, **not** an empirical $N=200$/stage ablation runner.
- **Live local Ollama CPU probes (read-only, via GroundQ's compiled `synthesizeQuestionItem` + `validateQuestionCandidate`):**
  - 6-item probe (`phi3:latest` + `mistral:latest`, 3 items each): exceeded 5 minutes without completing and was cancelled.
  - Bounded 1-item-per-model probe (`task-235`, 150s cap each):
    - `phi3:latest`: `"Ollama generation stalled: no tokens received for 120 seconds"` at `120s` (note: possible CPU contention from Ollama finishing the previously cancelled 6-item request).
    - `mistral:latest`: timed out (`>150s` for 1 MCQ item on CPU).
  - **Takeaway:** On commodity CPU-only hardware, single-item generation routinely takes **60–150+ seconds per item**, which is 3–8× slower than the `19.4s/item` reported in `docs/research_paper.tex`.

### 3.2 Code-Level Causes Hurting Lightweight Local LLM Accuracy

1. **No validation-driven retry/rejection gate (`REV-005`):** `question-generator.ts:494-567` and `regenerator.ts:300-353` only retry or reject on `duplicate >= 0.82`. Items failing `GROUNDING`, `STRUCTURAL`, or `MCQ_VALIDITY` (e.g., 3 options, 2 correct flags, short stems, low chunk overlap) are still persisted to the database and counted as accepted.
2. **Context window truncation (`REV-006`):** `ollama-provider.ts:80` hardcodes `num_ctx: 2048`. In `topics/infer` (up to 54 excerpts × 550 chars ≈ 29.7k chars) and `analyze-pyq` (up to 24k chars), Ollama silently drops the start/system instructions, wrecking JSON adherence and full-syllabus coverage.
3. **Aggressive excerpt slicing for local models (`REV-006`):** `question-generator.ts:449-456` slices source excerpts to `550` chars on attempt 1 and `280` chars on attempt 2 for Ollama (vs. `1500` chars for cloud), starving local models of conceptual context needed for higher-order Bloom questions.
4. **Suboptimal temperature & missing Bloom rubrics (`REV-006`):** Local Ollama uses `temperature: 0.35` on attempt 1 (vs. `0.15` for cloud and `0.20` in `research_paper.tex`), and `synthesizer.ts` only inserts `Cognitive Level: Bloom ANALYZE` without operational action verbs or multi-step reasoning requirements.
5. **Model mismatch (`REV-004`):** Topic inference UI sends `qwen2.5:7b` when the user picks Local Ollama, failing preflight or defaulting to errors on hosts that only have `mistral:latest` / `phi3:latest`.
6. **Weak grounding/distractor checks vs. paper claims (`REV-008`):** `checks.ts` uses lexical token overlap + substring anchor check (no atomic entailment verifier) and does not compute distractor-to-key cosine-band similarity ($0.35 \le \cos \le 0.80$).

### 3.3 Minimum Requirements Before Submitting the Research Paper

1. Implement validation-gate retry ($R_{\max}=2$) with diagnostic feedback and strict rejection of `FAIL` items (`TASK-05`).
2. Fix `num_ctx` sizing (e.g., `4096`–`8192` dynamically bounded by prompt size), raise local excerpt limits (`1000`–`1200` chars), lower attempt-1 temperature to `0.20`, and inject Bloom operational verb rubrics (`TASK-05`).
3. Add distractor-to-key cosine similarity band validation (reported clearly as a check with `PASS`/`WARNING`/`FAIL` metrics) (`TASK-05`).
4. Build a real, reproducible CLI evaluation harness implementing all 5 configurations ($A_0$–$A_4$) over a versioned benchmark corpus, outputting JSON/CSV raw items, latencies, pass/fail rates, duplicate rates (with embeddings enabled), and summary tables (`TASK-09`).
5. **Re-run all experiments** with the actual evaluated model backbones and hardware specs (CPU/GPU/RAM), then update `docs/research_paper.tex` and `docs/ABLATION_RESULTS_DEFENSE_README.md` so every number, model name, equation, and latency figure strictly matches measured outputs from the codebase.

---

## 4. PRD & Documentation Audit

### 4.1 Document-by-Document Alignment Summary

| Document                                  |      Alignment       | Key Gaps / Outdated Items                                                                                                                                                                                                                                                                           |
| :---------------------------------------- | :------------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/PRD.md`                             |    Mostly aligned    | Lists UI features not yet built (topic rename/edit/move/reorder, question version viewer, question archive UI, custom preset edit/archive, true Variant B option shuffle).                                                                                                                          |
| `docs/SYSTEM_DESIGN.md`                   |    Mostly aligned    | Matches modular monolith and triple-engine layout; documents `match_resource_chunks` and `v1.2.0` checks, but omits current gaps (`topics/infer` not excluding PYQs, validator not gating persistence).                                                                                             |
| `docs/DATABASE_DESIGN.md`                 |    Contradiction     | States there is no `supabase/seed.sql` (line 40), whereas `supabase/seed.sql` exists as a placeholder stub. Notes `generation_attempts` is reserved/unused. Storage RLS claim relies on API-only enforcement while `storage.objects` allows any authenticated user cross-tenant access (`REV-001`). |
| `docs/API_SPEC.md`                        |    Mostly aligned    | Matches implemented Express endpoints; `analyze-pyq` ignores `provider`/`model` from frontend caller, and `blueprints`/`presets` mutations lack UI callers.                                                                                                                                         |
| `docs/HANDOVER_GUIDE.md`                  |     Minor drift      | Uses `VITE_API_URL` (matches `.env.example`), whereas `SYSTEM_DESIGN.md` lists `VITE_API_BASE_URL` (code supports both).                                                                                                                                                                            |
| `docs/DEPLOYMENT_GUIDE.md`                | Aligned with warning | Correctly notes Ollama requirement; `render.yaml` and `vercel.json` align.                                                                                                                                                                                                                          |
| `docs/ABLATION_RESULTS_DEFENSE_README.md` |      Stale refs      | References `PRD §28` (no longer exists; PRD ends at §25). Notes Review-II numbers are external to `benchmark-ablation.ts`, which is good transparency, but cites distractor cosine-band as future work while `research_paper.tex` claims it as implemented.                                         |
| `docs/decisions/ADR-001`                  |  Partially outdated  | Top note amends it to local-first triple-engine, but the body still describes Gemini-default / `qwen2.5:7b` as the active decision.                                                                                                                                                                 |
| `docs/decisions/ADR-002`                  |       Aligned        | Accurately describes `v1.2.0` multi-gate validator and `pgvector` RPC; needs update once `TASK-05` adds retry/rejection gating and distractor cosine-band checks.                                                                                                                                   |
| `docs/research_paper.tex`                 |     Out of sync      | Cites `Qwen-2.5-7B`/`LLaMA-3-8B`, $19.4\text{s/item}$ latency, atomic zero-temp entailment gate, distractor cosine-band filter ($0.35\text{–}0.80$), and $R_{\max}=2$ rejection loop — none match the current repo.                                                                                 |
| `README.md`                               |       Aligned        | Accurate overview and setup instructions.                                                                                                                                                                                                                                                           |

### 4.2 Outdated Items to Remove or Update

- `supabase/seed.sql` (stale placeholder contradicting `DATABASE_DESIGN.md`).
- Legacy `.doc`, `.ppt`, `png`, `jpg`, `jpeg`, `webp` entries in `packages/contracts/src/resources/index.ts:46-84` and `UploadResourceModal.tsx:29, 108` (unsupported by Storage bucket and ingestion pipeline).
- Dead `VISION OCR` / `IMAGE` badges and `isVisionOcr` checks in `apps/web/src/features/resources/ResourcesTable.tsx:65-70, 121-139`.
- Obsolete `'qwen2.5:7b'` default in `apps/web/src/types/domain.ts:212` (replace with `'mistral:latest'`).
- Dead `GeminiProvider.embed()` calling deprecated `text-embedding-004` (`apps/api/src/ai/providers/gemini-provider.ts:130-175`).
- Stale `PRD §28` references in `benchmark-ablation.ts:2` and `ABLATION_RESULTS_DEFENSE_README.md`; stale `PRD §11 & §25` wording in `PresetArchetypeGrid.tsx:258` (verify section numbering after doc review).
- Unrelated/personal files in local `docs/` (`kone_compliance_landing.png`, internship/course certificates, legacy presentation decks/reports) — keep out of public/submission bundles.
- Env doc drift (`VITE_API_BASE_URL` in `SYSTEM_DESIGN.md` vs `VITE_API_URL` in `.env.example` and `HANDOVER_GUIDE.md`).
- `ADR-001` body contradicting its own 2026-12-12 amendment banner.

### 4.3 Features Promised in PRD / Backend API but NOT Yet Implemented in Frontend UI

1. **Topic rename, edit description, move parent, and persisted reorder** (`PRD §4.1, §10`) — backend `PATCH /topics/:topicId` and `POST /topics/reorder` exist; UI only supports add/archive/client-side alphabetical sort.
2. **Question Version History viewer & comparison** (`PRD §4.1, §16, §20`) — backend `GET /questions/:questionId/versions` and `/:versionId` exist; UI has no viewer.
3. **Question Archive action** (`PRD §16.1`) — backend `PATCH /questions/:questionId` supports `archived_at`; UI only sets workflow statuses (`AVAILABLE`, `ACCEPTED`, `FLAGGED`, `REJECTED`).
4. **Custom Preset edit & archive** (`PRD §7`) — backend `PATCH /presets/:presetId` and `POST /presets/:presetId/archive` exist; UI only supports list/load/create.
5. **Saved Blueprints management** (`API_SPEC §10`) — backend `/blueprints` CRUD exists; frontend never calls it.
6. **Export Studio Variant B option shuffling** (`PRD §4.1, §20`) — currently reverses question order only; MCQ options are never shuffled.
7. **Research-paper gates:** distractor cosine-band validation ($0.35 \le \cos \le 0.80$), validation-failure retry/rejection loop ($R_{\max}=2$), and reproducible 5-stage $A_0$–$A_4$ benchmark harness.

### 4.4 Dead UI Controls Rendered with No Backend Effect

- `AddTopicDrawer.tsx:136-195` — Bloom Depth and Primary Corroborating Source dropdowns are ignored by `handleCreateTopic` (`useProjectTopics.ts:279-301`).
- `QualityInvariantsSection.tsx:59-72` — "Grounding Citation Anchors" checkbox (`requireCitationAnchors`) is never sent in `generation-runs` payload (`useGenerationStudio.ts:523-544`).
- `ResourcesTable.tsx` / `useProjectResources.ts:467-478` — "Cancel" processing button (`handleCancelProcessingLocally`) only changes local React state; backend pipeline continues executing.

---

## 5. Prioritized Findings

### Critical

#### `REV-001` — Cross-tenant Supabase Storage read, upload, and overwrite exposure

- **Severity:** Critical | **Confidence:** High
- **Location:** `supabase/migrations/202610120001_storage_bucket_setup.sql:36-50` (related: `apps/api/src/routes/resources/upload.ts:49-53`)
- **Evidence:** `storage.objects` policies `"Allow authenticated uploads to resources"`, `"Allow authenticated selects to resources"`, and `"Allow authenticated updates to resources"` check only `bucket_id = 'resources'`, with no owner or project-path check.
- **Trigger / Reproduction:** Any authenticated user using the public `VITE_SUPABASE_ANON_KEY` and their own JWT can call `supabase.storage.from('resources').download('<victimProjectId>/<victimResourceId>/<file>')` or overwrite objects with `upsert: true`.
- **Impact:** Complete cross-tenant confidentiality and integrity breach for all uploaded study notes, textbooks, and exam papers.
- **Recommended Direction:** Prefix bucket object keys with `${authUser.id}/` (or enforce `storage.foldername(name)[1] = auth.uid()::text` in RLS) and remove overly broad `bucket_id = 'resources'` policies; proxy or restrict downloads via short-lived backend-signed URLs after `ensureProjectAccess`. Also maintain a backward-compatible read path or migration plan for existing keys.
- **Acceptance Test:** Integration/policy test proving User B cannot `SELECT`, `INSERT`, or `UPDATE` objects under User A's prefix in `resources` bucket; User A can upload and finalize normally.

---

### High

#### `REV-002` — PYQ analysis cache poisoning, timeout truncation, fake MCQ floors, and dropped blueprint mapping

- **Severity:** High | **Confidence:** High
- **Location:** `apps/api/src/services/pyq-analyzer.ts:61-64, 161, 354`; `apps/api/src/services/pyq/heuristic-parser.ts:144-148`; `apps/web/src/features/resources/useProjectResources.ts:382-409`; `apps/web/src/features/generation/useGenerationStudio.ts:171-183`
- **Evidence:**
  1. `listProjectPyqPatterns` caches fast heuristic output in the same `pyqPatternCache` (`pyq-analyzer.ts:354`). A subsequent explicit `POST /analyze-pyq` returns that heuristic immediately at lines `61-64` without running AI analysis.
  2. `analyzePyqPattern` sets `timeoutMs: 30000` (`pyq-analyzer.ts:161`) and does not record `is_fallback` or provider/model in the cache key.
  3. `parsePyqHeuristically` clamps `long_answer >= 2`, `mcq >= 4`, `short_answer >= 4` (`heuristic-parser.ts:144-148`), fabricating formats absent from the paper.
  4. `handleAnalyzePyq` sends no `provider`/`model`, and `applyPyqPattern` ignores `topic_distribution`, `recurring_themes`, and `sections`.
- **Trigger / Reproduction:** Upload a 100% descriptive PYQ PDF, visit Generation Studio (triggers `GET /pyq-patterns`), then click "Analyze Blueprint" in Resources — cached heuristic returns with fabricated MCQs and never calls the LLM.
- **Impact:** PYQ calibration misrepresents past exam papers and fails to steer generation toward historical topic weights or sections.
- **Recommended Direction:** Namespace/flag cache entries (`source: 'ai' | 'heuristic'`, keyed by `projectId:resourceId:provider:model`), never serve heuristic cache entries for `POST /analyze-pyq`, support `bypass_cache`, remove artificial `>= 4`/`>= 2` floors when zero matches occur, raise local Ollama PYQ timeout, surface `is_fallback`, pass selected engine from UI, and map `topic_distribution` / `recurring_themes` into Generation Studio state.
- **Acceptance Test:** Unit + route tests verifying `GET /pyq-patterns` does not poison `POST /analyze-pyq`, descriptive-only papers yield `mcq: 0`, and `applyPyqPattern` updates matched topic weights and surfaces themes.

#### `REV-003` — Topic inference leaks PYQ chunks, truncates at 1,000 rows, crashes on re-run (`23505`), and skips parent `chunk_topics`

- **Severity:** High | **Confidence:** High
- **Location:** `apps/api/src/routes/topics.ts:250-264`; `apps/api/src/services/topics/persistence.ts:52-73, 132-139`
- **Evidence:**
  1. `POST /topics/infer` selects from `resource_chunks` joined with `resources!inner(archived_at)` without `.neq('resources.resource_kind', 'PYQ')` and without `.range(0, 9999)` (hitting PostgREST's default 1,000-row limit).
  2. `persistInferredTopics` blindly inserts new `topics` rows (`source: 'INFERRED'`), colliding with the active sibling partial unique index (`23505`) when re-run after uploading new notes.
  3. `chunkTopicRows` only links `subTopic.id` (`topics/persistence.ts:132-139`), never `parentTopic.id`.
- **Trigger / Reproduction:** Upload a PYQ + notes, run Infer Topics, add more notes, run Infer Topics again -> `409 CONFLICT` / `23505` error; modules inferred from PYQ headers appear in curriculum map.
- **Impact:** PYQ headers contaminate syllabus topics, long textbooks lose tail chapters beyond 1,000 chunks, re-inference crashes, and parent-module weighting has zero direct `chunk_topics` links.
- **Recommended Direction:** Filter `.neq('resources.resource_kind', 'PYQ')` and paginate/range up to 10,000 rows; make `persistInferredTopics` idempotent (archive or upsert prior `INFERRED` topics without clobbering `USER_DEFINED` topics, or merge new unique names); also link parent module IDs in `chunk_topics` (or query descendant IDs cleanly).
- **Acceptance Test:** Unit tests verifying PYQ exclusion, >1,000-chunk retrieval pagination, idempotent second inference run without `23505`, and parent chunk mapping.

#### `REV-004` — Frontend defaults to `gemini`, sends uninstalled `qwen2.5:7b` for Ollama, and hides `is_fallback`

- **Severity:** High | **Confidence:** High
- **Location:** `apps/web/src/types/domain.ts:192-215`; `apps/web/src/features/resources/useProjectResources.ts:162-163, 411-434`; `apps/web/src/features/topics/useProjectTopics.ts:68-69, 240-272`
- **Evidence:** `INFERENCE_ENGINE_OPTIONS` orders `gemini` first and hardcodes Ollama's model as `'qwen2.5:7b'`. Both `useProjectResources` and `useProjectTopics` initialize `inferProvider` to `'gemini'` (contradicting local-first default in `PRD`/`AGENTS.md`) and discard `is_fallback` / `fallback_reason` from `POST /topics/infer`.
- **Trigger / Reproduction:** Select "Local Ollama" in the Topic Extraction Engine modal on a machine running `mistral:latest` / `phi3:latest`.
- **Impact:** Topic inference fails silently against Ollama (`qwen2.5:7b` missing) and drops into extractive heuristic fallback with zero user warning.
- **Recommended Direction:** Default `inferProvider` to `'ollama'` (consistent with `Generation Studio` and `PRD`), update Ollama option model to `'mistral:latest'` (and expose `'phi3:latest'`), and display a visible warning banner/toast when `is_fallback === true` including `fallback_reason`.
- **Acceptance Test:** Component tests verifying default provider is `'ollama'`, model sent is `'mistral:latest'`, and `is_fallback: true` renders a visible fallback notice.

#### `REV-005` — Multi-gate validator `FAIL` verdicts never trigger retry or rejection

- **Severity:** High | **Confidence:** High
- **Location:** `apps/api/src/services/question-generator.ts:494-567`; `apps/api/src/services/generation/regenerator.ts:300-353`
- **Evidence:** Both `executeGenerationRun` and `regenerateQuestionInPlace` call `validateQuestionCandidate`, inspect `duplicate.maxSimilarity >= 0.82` **only**, and immediately persist candidates even when `validationSummary.overallResult === 'FAIL'` due to `GROUNDING`, `STRUCTURAL`, or `MCQ_VALIDITY` failures.
- **Trigger / Reproduction:** Lightweight local LLM emits an MCQ with 3 options, 2 correct flags, or hallucinated content failing `GROUNDING`. The item is saved to `questions` and increments `accepted_count`.
- **Impact:** Directly undermines GroundQ's core promise and contradicts the research paper's multi-gate acceptance architecture.
- **Recommended Direction:** Implement a bounded retry loop (`R_max = 2`) that appends specific failed check reasons to the synthesis prompt feedback; reject unrecoverable `FAIL` items (`GROUNDING`, `STRUCTURAL`, `MCQ_VALIDITY`, `DUPLICATE` under `PREVENT`) and mark their plan item `FAILED` so they route to replenishment or `NEEDS_REVIEW`.
- **Acceptance Test:** Unit tests verifying a candidate failing `MCQ_VALIDITY` or `GROUNDING` triggers retry with feedback and is rejected (not persisted) if it still fails after `R_max = 2`.

#### `REV-006` — Local Ollama context truncation (`num_ctx: 2048`), tiny excerpts (`550`/`280`), high temp, and missing Bloom rubrics

- **Severity:** High | **Confidence:** High
- **Location:** `apps/api/src/ai/providers/ollama-provider.ts:80`; `apps/api/src/services/question-generator.ts:449-456`; `apps/api/src/services/generation/synthesizer.ts:357-387`
- **Evidence:**
  1. `ollama-provider.ts:80` fixes `num_ctx: 2048` for all Ollama calls regardless of prompt size.
  2. `question-generator.ts:449-456` slices source excerpts to `550` chars (attempt 1) and `280` chars (attempt 2) for local Ollama, and raises temperature to `0.35` on attempt 1.
  3. `synthesizer.ts` names the Bloom slug (`Bloom ANALYZE`) without operational action verbs, reasoning criteria, or anti-recall guardrails.
- **Trigger / Reproduction:** Run `topics/infer`, `analyze-pyq`, or high-order local MCQ generation with Ollama.
- **Impact:** Truncated instructions/excerpts cause malformed JSON, shallow L1 recall collapse, and poor grounding with 3B–7B models.
- **Recommended Direction:** Dynamically compute `num_ctx` (e.g., `4096` default, up to `8192` when prompt requires), expand local excerpt budget to `1000–1200` chars (with graceful shrink on retry only if needed), set local default temperature to `0.20`, and embed concise Bloom L1–L6 operational verb rubrics into `synthesizer.ts`.
- **Acceptance Test:** Unit tests verifying prompt builder includes Bloom-level verbs/criteria, `OllamaProvider` sizes `num_ctx >= 4096`, and local excerpts are not truncated to 280 chars on attempt 2.

#### `REV-007` — Stratum sampling overrides user/PYQ topic weights and silently rewrites `target.topicId`

- **Severity:** High | **Confidence:** High
- **Location:** `apps/api/src/services/generation/chunk-selector.ts:210-278`; `apps/web/src/features/generation/useGenerationStudio.ts:517-521`
- **Evidence:**
  1. `selectChunkForTarget` falls back to `unusedStratum` (positional document slice) **before** checking `unusedMapped` (chunks explicitly mapped to `target.topicId`), then overwrites `target.topicId` with `linkedTopics[0]` (`chunk-selector.ts:263-271`).
  2. `buildActiveTopicMap()` assigns a phantom default weight of `25` to every selected subtopic ID even when the user only weighted parent modules.
- **Trigger / Reproduction:** Weight Module A at `80%` and Module B at `20%` (or apply a PYQ distribution) with subtopics selected.
- **Impact:** Resulting question distribution drifts away from the configured blueprint topics.
- **Recommended Direction:** Check `unusedMapped` (ranked by `pgvector` similarity) before falling back to unrelated stratum chunks; only overwrite `target.topicId` when it was originally `null`; normalize/distribute weights explicitly in `buildActiveTopicMap()` without inventing `25` for subtopics.
- **Acceptance Test:** Unit tests verifying weighted `target.topicId` selects its mapped chunks over unrelated strata and is never silently reassigned.

#### `REV-008` — Research paper claims and `benchmark-ablation.ts` do not match the implementation

- **Severity:** High | **Confidence:** High
- **Location:** `docs/research_paper.tex`; `apps/api/src/scripts/benchmark-ablation.ts:1-330`; `docs/ABLATION_RESULTS_DEFENSE_README.md`
- **Evidence:** `research_paper.tex` reports `Qwen-2.5-7B-Instruct` / `LLaMA-3-8B-Instruct`, `19.4s/item` latency, zero-temp atomic entailment verification, distractor cosine-band filtering ($0.35 \le \cos \le 0.80$), and $R_{\max}=2$ rejection gating across $N=200$/stage. Meanwhile, `benchmark-ablation.ts` runs only 5 hardcoded samples with `useEmbeddings = false` by default (causing near-duplicate `A0` stems to report `0%` duplicate rate) and cannot execute stages $A_0$–$A_4$ cleanly against live or dataset inputs.
- **Trigger / Reproduction:** Run `corepack pnpm benchmark:ablation` and compare output/code against `research_paper.tex`.
- **Impact:** Severe reproducibility and academic integrity risk if submitted without reconciling code, experiments, and manuscript claims.
- **Recommended Direction:** Upgrade `benchmark-ablation.ts` to support a versioned JSON dataset, all 5 ablation stages ($A_0$–$A_4$), embeddings enabled by default (`--no-embeddings` opt-out), and structured JSON/CSV result export. Re-run actual benchmarks and align `research_paper.tex` and `ABLATION_RESULTS_DEFENSE_README.md` strictly to measured outputs.
- **Acceptance Test:** `benchmark:ablation` accurately detects the near-duplicate `A0` stems (`> 0%` duplicate rate), supports `--stage A0|A1|A2|A3|A4`, and writes reproducible JSON summary output.

#### `REV-009` — Reprocessing a resource destroys historical `question_source_refs` and `chunk_topics` via `ON DELETE CASCADE`

- **Severity:** High | **Confidence:** High
- **Location:** `apps/api/src/services/resource-processor.ts:297-306` (schema: `supabase/migrations/202610110002_resource_chunks.sql`, `202610120002_generation_and_questions.sql`)
- **Evidence:** `processResourcePipeline` runs `DELETE FROM resource_chunks WHERE resource_id = ...` before inserting the new batch. Both `question_source_refs.chunk_id` and `chunk_topics.chunk_id` declare `ON DELETE CASCADE`.
- **Trigger / Reproduction:** Generate questions from a resource, then click "Reprocess chunks" in Resources.
- **Impact:** Silently deletes all source citations (`question_source_refs`) for existing questions and wipes all topic-to-chunk links (`chunk_topics`) for that resource, breaking GroundQ's provenance invariant.
- **Recommended Direction:** Insert new chunks scoped to the new `processing_run_id` first; only delete unreferenced old chunks (or retain chunks referenced by `question_source_refs` and mark them superseded via `processing_run_id` / active run lookup), and migrate/relink `chunk_topics` where feasible.
- **Acceptance Test:** Unit test confirming reprocessing keeps `question_source_refs`-referenced chunks intact (or blocks deletion of referenced chunks) while switching active retrieval to the latest `processing_run_id`.

#### `REV-010` — Overly permissive CORS wildcard for `*.vercel.app` with `credentials: true`

- **Severity:** High | **Confidence:** High
- **Location:** `apps/api/src/app.ts:7-32`
- **Evidence:** When `WEB_ORIGIN` ends in `.vercel.app`, `isAllowedOrigin` accepts **any** `https://*.vercel.app` origin (and unconditionally accepts any `localhost`/`127.0.0.1` port) while enabling `credentials: true`.
- **Trigger / Reproduction:** An attacker hosts a page at `https://evil-site.vercel.app` and issues authenticated cross-origin requests to a deployed API whose `WEB_ORIGIN` is `https://groundq.vercel.app`.
- **Impact:** Weakens origin isolation on any deployed staging/production instance.
- **Recommended Direction:** Require exact origin match against an explicit comma-separated `WEB_ORIGIN` allowlist in production; allow `localhost`/`127.0.0.1` only when `env.NODE_ENV !== 'production'`.
- **Acceptance Test:** Supertest verifying `https://attacker.vercel.app` is rejected with `403 FORBIDDEN` when `WEB_ORIGIN=https://groundq.vercel.app` in `production`, while exact origin succeeds.

---

### Medium

#### `REV-011` — Export Studio Answer Key question numbering mismatches Student Paper; Variant B omits option shuffle

- **Severity:** Medium | **Confidence:** High
- **Location:** `apps/web/src/features/export/export-serializers.ts:103-147`; `apps/web/src/features/export/AnswerKeyPreview.tsx:76-101`; `apps/web/src/features/export/useExportStudio.ts:158-163`
- **Evidence:** Student Paper groups MCQs into Section A and subjective items into Section B, numbering sequentially `Q1..Qn`. Both `AnswerKeyPreview` and `buildWordHtml` (answer-key mode) iterate `includedQuestions` in raw unsorted order, so Q numbers diverge whenever MCQs and subjective items are interleaved. `shuffleVariantB` only calls `[...list].reverse()`, never shuffling MCQ option order.
- **Trigger / Reproduction:** Select a mixed MCQ + Short Answer paper and switch to "Instructor Answer Key & Rubric" or enable "Shuffle Variant B".
- **Impact:** Educators receive wrong question-to-answer mappings on printed/exported exams.
- **Recommended Direction:** Order Answer Key items strictly as `[...sections.sectionA, ...sections.sectionB]` matching Student Paper numbering in preview, Word `.doc`, QTI, and JSON; deterministically shuffle MCQ options per question (with seeded LCG) when `shuffleVariantB` is enabled and keep Answer Key aligned to shuffled option letters.
- **Acceptance Test:** Vitest tests verifying Student Paper and Answer Key share identical `Q#` ordering for interleaved inputs, and Variant B deterministically shuffles MCQ options while keeping the Answer Key letter pointing to the correct option text.

#### `REV-012` — Upload contracts & UI accept `.doc`/`.ppt`/images rejected by Storage; dead Vision OCR badges remain

- **Severity:** Medium | **Confidence:** High
- **Location:** `packages/contracts/src/resources/index.ts:46-84`; `apps/web/src/features/resources/UploadResourceModal.tsx:29, 108`; `apps/web/src/features/resources/useProjectResources.ts:29`; `apps/web/src/features/resources/ResourcesTable.tsx:65-70, 121-139`
- **Evidence:** Contracts allow `doc`, `ppt`, `png`, `jpg`, `jpeg`, `webp`; UI file picker accepts `.doc,.ppt`. Migration `202612120001_security_and_indexes_hardening.sql:9-13` restricts Storage bucket `resources` to PDF, DOCX, and PPTX only. Upload fails midway leaving an orphaned `UPLOADING` row. `ResourcesTable` still contains dead `VISION OCR` / `IMAGE` badge logic.
- **Trigger / Reproduction:** Attempt to upload a `.doc` or `.ppt` file via the upload modal.
- **Impact:** Confusing upload failures and orphaned database records.
- **Recommended Direction:** Restrict `supportedFileExtensions`, `supportedMimeTypes`, `uploadInitRequestSchema`, `ACCEPTED_EXTENSIONS`, and `<input accept>` strictly to `.pdf`, `.docx`, `.pptx` (updating `contracts.test.ts` as needed). Remove dead `VISION OCR` / `IMAGE` badges from `ResourcesTable.tsx`.
- **Acceptance Test:** Contracts test rejects `.doc`/`.ppt`/`.png` uploads; UI modal shows only PDF/DOCX/PPTX.

#### `REV-013` — Semantic conflict in `generation_runs.accepted_count` and `review_count`

- **Severity:** Medium | **Confidence:** High
- **Location:** `apps/api/src/services/generation/persistence.ts:28-57`; `apps/api/src/services/question-generator.ts:598-602, 650-655, 976-983`
- **Evidence:** During generation, `question-generator.ts` writes `accepted_count = generatedQuestions.length` and `review_count = planTargets.length - generatedQuestions.length`. After any status update or regeneration, `updateRunCounters` overwrites `accepted_count` with `COUNT(status = 'ACCEPTED')` and `review_count` with `COUNT(status = 'AVAILABLE')`.
- **Trigger / Reproduction:** Generate 5 questions (shows `5 / 5`), mark 1 question `FLAGGED` or regenerate 1 item — run counters suddenly flip to `accepted_count = 0, review_count = 4`.
- **Impact:** Misleading batch history badges and progress telemetry in Generation Studio.
- **Recommended Direction:** Standardize `updateRunCounters` semantics cleanly (keep `generated_count` vs `accepted_count` consistent, or preserve `accepted_count` as total active generated items while tracking workflow status counts distinctly in `metadata` or returning computed counts from the API). Do **not** silently alter existing DB schema columns without a migration; use `metadata` or explicit helper consistency documented in API responses.
- **Acceptance Test:** Unit test confirming changing a question's status does not contradict the run's generation completion badge (`5/5` generated vs `1` curated).

#### `REV-014` — Non-atomic version pointer, unordered `validation_runs`, and spurious `duplicate_matches` inserts

- **Severity:** Medium | **Confidence:** High
- **Location:** `apps/api/src/services/generation/persistence.ts:154-184`; `apps/api/src/routes/questions/queries.ts:53-67`; `apps/api/src/services/validation/persistence.ts:55-68`
- **Evidence:**
  1. `persistGeneratedQuestion` updates `questions.current_version_id` (line 154) **before** inserting `question_options` (line 168), allowing concurrent readers to observe an MCQ with 0 options.
  2. `QUESTION_VERSION_FIELDS` embeds `validation_runs (...)` without ordering by `created_at DESC`, so `validation_runs[0]` in the inspector can display a stale validation run after revalidation.
  3. `persistValidationOutcome` inserts into `duplicate_matches` whenever `matchedVersionId` is non-null, even when `decision === 'NOT_DUPLICATE'` (`similarity_score < 0.68`).
- **Trigger / Reproduction:** Revalidate a question twice in Question Bank and refresh; inspect `duplicate_matches` rows after a normal run.
- **Impact:** Temporary optionless MCQs during live sync, stale validation pills after revalidation, and bloated `duplicate_matches` table.
- **Recommended Direction:** Insert `question_options` and `question_source_refs` before updating `questions.current_version_id`; sort `validation_runs` descending by `created_at` (server or selector) and pick latest in UI; only insert `duplicate_matches` when `decision === 'DUPLICATE' || decision === 'REVIEW'`.
- **Acceptance Test:** Unit tests verifying `current_version_id` is updated after options insert, `NOT_DUPLICATE` items produce no `duplicate_matches` insert, and revalidation shows the latest run.

#### `REV-015` — `'operating system'` is listed in `DISALLOWED_BRANDS`

- **Severity:** Medium | **Confidence:** High
- **Location:** `apps/api/src/lib/text-constants.ts:16`
- **Evidence:** `'operating system'` appears inside `DISALLOWED_BRANDS`, which is used by `topic-inferencer.ts` and `extractive-fallback.ts` to filter out software brands.
- **Trigger / Reproduction:** Upload an Operating Systems textbook (one of GroundQ's primary benchmark subjects) and infer topics.
- **Impact:** Legitimate core CS curriculum modules/subtopics named "Operating System" are silently discarded.
- **Recommended Direction:** Remove `'operating system'` from `DISALLOWED_BRANDS` (keep actual desktop software brand noise such as Microsoft Word, Mozilla Firefox, Adobe Acrobat, Lotus Notes, etc.).
- **Acceptance Test:** Unit test confirming `topic-inferencer` / `extractive-fallback` preserves `"Operating System"` while still rejecting `"Microsoft Word"`.

#### `REV-016` — Practice Studio ignores subjective `freeResponseAnswers` in progress and scorecard

- **Severity:** Medium | **Confidence:** High
- **Location:** `apps/web/src/features/practice/usePracticeSession.ts:390-393`; `apps/web/src/features/practice/practice-utils.ts:81-118`
- **Evidence:** `answeredCount` checks only `selectedAnswers[q.id]` (MCQs), and `evaluatePracticeAttempt` assigns `4` marks to every question including subjective items and scores them `0` because they lack `question_options`.
- **Trigger / Reproduction:** Complete a mixed MCQ + Short/Long Answer practice session.
- **Impact:** Progress shows 0% answered for written responses and penalizes overall percentage as incorrect answers.
- **Recommended Direction:** Include non-empty `freeResponseAnswers[q.id]` in `answeredCount` and `completionPercentage`; exclude subjective/self-graded questions from auto-graded MCQ denominator and report them separately (`pendingSelfReviewCount`) on the scorecard.
- **Acceptance Test:** Vitest test verifying mixed MCQ + Short Answer session computes accurate answered count and scores percentage solely over auto-gradable MCQs while reporting subjective count for self-review.

#### `REV-017` — Missing PRD-promised UI flows and dead UI controls

- **Severity:** Medium | **Confidence:** Medium
- **Location:** `apps/web/src/features/topics/AddTopicDrawer.tsx:136-195`; `apps/web/src/features/generation/QualityInvariantsSection.tsx:59-72`; `apps/web/src/features/resources/useProjectResources.ts:467-478`; `apps/web/src/features/questions/QuestionInspectorPane.tsx`
- **Evidence:**
  - Dead controls: `AddTopicDrawer` Bloom/Source dropdowns (dropped on submit), `QualityInvariantsSection` `requireCitationAnchors` checkbox (dropped on submit), `ResourcesTable` Cancel button (local state only).
  - Unimplemented UI backed by existing APIs: Question Version History viewer (`GET /versions`), Question Archive action (`PATCH /questions/:id`), Topic rename/edit (`PATCH /topics/:id`), Custom Preset archive (`POST /presets/:id/archive`).
- **Impact:** User trust erosion when UI controls appear interactive but do nothing, and incomplete V1 PRD delivery.
- **Recommended Direction:** Remove or wire dead controls (`AddTopicDrawer` unused dropdowns, `requireCitationAnchors` toggle, local-only Cancel label/behavior) and add minimal, clean UI affordances for Question Version History drawer, Question Archive button, Topic Rename/Edit inline modal, and Custom Preset Archive button.
- **Acceptance Test:** Vitest component tests for version history modal, question archive action, topic rename, preset archive, and absence of unwired controls.

---

### Low

#### `REV-018` — Documentation, config, placeholder, and minor concurrency drift

- **Severity:** Low | **Confidence:** High
- **Location:** `supabase/seed.sql:1-2`; `apps/api/src/ai/providers/gemini-provider.ts:130-175`; `apps/api/src/routes/resources/processing.ts:131-151`; `apps/web/src/features/generation/TopicTargetsSection.tsx:136`; `apps/web/src/features/export/ExamPaperPreview.tsx:62-75, 293-305`; `docs/ABLATION_RESULTS_DEFENSE_README.md`; `docs/decisions/ADR-001`
- **Evidence:**
  - `supabase/seed.sql` is an obsolete stub contradicting `DATABASE_DESIGN.md:40`.
  - `GeminiProvider.embed()` calls deprecated `text-embedding-004` and is unused by ingestion.
  - `handleProcess` checks `resource.status === 'PROCESSING'` before updating without an atomic `.neq('status', 'PROCESSING')` filter.
  - `TopicTargetsSection.tsx:136` falls back to `module.chunk_count ?? 12` (fabricating a fake count of 12).
  - `ExamPaperPreview.tsx` hardcodes `ABET ACCREDITED`, `SEMESTER I`, and `Page 1 of 1`.
  - `docs/ABLATION_RESULTS_DEFENSE_README.md` references `PRD §28`, `SYSTEM_DESIGN.md` cites `VITE_API_BASE_URL` vs `VITE_API_URL`, and `ADR-001` body conflicts with its amendment header.
- **Impact:** Minor inaccuracies, misleading labels, potential duplicate processing race on double-click, and doc drift.
- **Recommended Direction:** Fix `chunk_count ?? 0`, parameterize/clean `ExamPaperPreview` footer/labels, make `handleProcess` status transition atomic, remove unused `GeminiProvider.embed()`, and reconcile docs (authoritative `docs/` edits require explicit user sign-off per `AGENTS.md`).
- **Acceptance Test:** Verified in `TASK-06`, `TASK-07`, `TASK-08`, and `TASK-09`.

---

## 6. Verification Checks Executed

| Check                    | Command                                                                            |                                     Result                                      | Duration |
| :----------------------- | :--------------------------------------------------------------------------------- | :-----------------------------------------------------------------------------: | :------: |
| Format Check             | `corepack pnpm format:check`                                                       |                                **PASS** (exit 0)                                |   6.1s   |
| Lint                     | `corepack pnpm lint`                                                               |                                **PASS** (exit 0)                                |  12.6s   |
| Typecheck                | `corepack pnpm typecheck`                                                          |                                **PASS** (exit 0)                                |  20.1s   |
| Unit / Component Tests   | `corepack pnpm test` (`@groundq/contracts`, `@groundq/api`, `@groundq/web`)        |                                **PASS** (exit 0)                                |  44.2s   |
| Production Build         | `corepack pnpm build`                                                              |                                **PASS** (exit 0)                                |  40.8s   |
| Playwright E2E           | `corepack pnpm test:e2e`                                                           |                              **PASS** (4/4 passed)                              |  46.5s   |
| Ablation CLI             | `corepack pnpm benchmark:ablation`                                                 |                   **PASS** (exit 0; exposed A0 `0%` dup bug)                    |   2.0s   |
| Live Local Ollama Probes | Direct `node` invocation of `synthesizeQuestionItem` + `validateQuestionCandidate` | **TIMEOUT / STALL** (`phi3:latest` stalled 120s; `mistral:latest` >150s on CPU) |    —     |

### Checks Not Run & Limitations

- No live Supabase PostgreSQL/Storage write tests were executed (read-only audit).
- No live Gemini or Groq API calls were executed (no external side effects or token spend during review).
- Live Ollama `phi3:latest` 120s stall occurred after cancelling a prior 6-item probe, so residual CPU load from Ollama may have contributed to latency.

### Codebase Strengths

- Clean modular decomposition across `apps/api/src/services/*` and `apps/web/src/features/*`.
- Strong `public.*` PostgreSQL RLS and server-side `ensureProjectAccess` checks on project routes.
- Deterministic LCG MCQ shuffling and LIFO JSON structural repair.
- Zero synthetic slot-filler questions in `question-generator.ts`.
- CSP-safe recursive-descent calculator in Practice Studio and lazy-loaded Vite route splitting.
