# TASK-14 — Integration/E2E Tests, ADR-003, Deployment Notes, Log Update & Full Verification

## 1. Task ID and title

`TASK-14` — Integration/E2E Tests, ADR-003, Deployment Notes, Log Update & Full Verification (`TEST-01`, `REV-102`)

## 2. Objective and expected outcome

Close the highest-risk automated test coverage gaps (`executeGenerationRun`, `processResourcePipeline`, safe reprocessing cited-chunk preservation, and authenticated Playwright E2E workflows), document the V2 architectural additions in `ADR-003`, update `docs/DEPLOYMENT_GUIDE.md` & `docs/ABLATION_RESULTS_DEFENSE_README.md` with migration/deployment/benchmark instructions, append a verified chronological entry to `docs/LOG.md`, and run the entire monorepo verification suite.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-01` through `TASK-13`.
- **Parallel-safe:** No (final integration, documentation & verification gate).

## 4. Exact files to inspect and create/modify

- **Create:** `apps/api/test/generation-run-pipeline.test.ts`
- **Create:** `apps/api/test/resource-processor-pipeline.test.ts`
- **Create:** `tests/e2e/authenticated-workflows.spec.ts`
- **Create:** `docs/decisions/ADR-003-production-hardening-vector-dedup-and-validation-v2.md`
- **Modify:** `docs/DEPLOYMENT_GUIDE.md`
- **Modify:** `docs/ABLATION_RESULTS_DEFENSE_README.md`
- **Modify:** `docs/LOG.md`
- **DO NOT MODIFY:** `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, `docs/API_SPEC.md`, `docs/research_paper.tex`.

## 5. Relevant existing symbols, contracts, and final design decisions

- **Protected docs rule (`AGENTS.md`):** Never touch `PRD.md`, `SYSTEM_DESIGN.md`, `DATABASE_DESIGN.md`, `API_SPEC.md`, or fabricate numbers in `research_paper.tex`.
- **Mocked authenticated Playwright E2E (`tests/e2e/authenticated-workflows.spec.ts`):** Intercept Supabase auth session & `/api/v1/*` requests via `page.route()` so tests run 100% deterministically in CI/local without live hosted secrets or Ollama. Keep existing `tests/e2e/scaffold.spec.ts` passing unchanged.
- **ADR-003:** Concisely record the V2 architectural decisions implemented in `TASK-01`–`TASK-13`:
  - `question_versions.embedding vector(768)` + `match_project_questions` RPC (replacing 12-item HTTP re-embedding cap)
  - `resources.active_processing_run_id` + `ON DELETE RESTRICT` provenance protection
  - Atomic `FOR UPDATE` RPCs (`allocate_next_question_sort_order`, `next_question_version_number`)
  - Opt-in `EMBEDDING_PROVIDER=gemini` (`gemini-embedding-001`, 768-d) alongside default local Ollama `nomic-embed-text:latest`
  - Zero-Redis job resilience (`AsyncSemaphore`, `recoverStaleJobs`, `SIGTERM` handler, server-side `AbortSignal`)
  - Validation Engine `v2.0.0` (real chunk-to-question grounding, `ANSWER_KEY_VERIFICATION` blind-solve, hard-gated Bloom/giveaway/distractor checks)
  - CLI `evaluate-sme.ts` blind evaluation kit

## 6. Step-by-step implementation instructions

1. Create `apps/api/test/generation-run-pipeline.test.ts` executing real `executeGenerationRun(...)` with mocked Supabase client & AI provider:
   - Happy path persisting questions, updating `generation_plan_items` to `COMPLETED`, and finalizing `status: 'COMPLETED'`.
   - `MAX_VALIDATION_RETRIES = 2` retry loop triggered on `overallResult === 'FAIL'`, rejecting unrecoverable items and transitioning to `NEEDS_REVIEW` (or `FAILED` when 0 accepted).
   - Deficit replenishment loop scheduling replacement targets when an item fails.
   - `DatabasePersistenceError` halts both inner/outer loops and skips replenishment pass.
   - `allocate_next_question_sort_order` RPC invoked when present.
   - `batch` synthesis fallback to single-item on non-fatal parse failure.
2. Create `apps/api/test/resource-processor-pipeline.test.ts` executing real `processResourcePipeline(...)`:
   - Happy path: downloads buffer, chunks pages, embeds with retries (simulating 1 transient timeout recovering on retry 2), persists new chunks, updates `resources.active_processing_run_id = runId` and `status = 'READY'`.
   - Safe reprocessing: inserts new chunks FIRST, checks `question_source_refs`, deletes ONLY unreferenced prior chunks while keeping cited prior chunks intact.
   - PYQ resource: skips `runEmbeddingPreflight()` and chunk embeddings completely.
   - Checksum mismatch: fails explicitly when `checksum_sha256` does not match buffer digest.
   - Archive guard: worker updates filter `.is('archived_at', null)` so archived resources are never flipped back to `READY`.
3. Create `tests/e2e/authenticated-workflows.spec.ts` (mocked via `page.route()`):
   - Workspace loads real counts, Create Project modal displays inline error then succeeds.
   - Navigating across Resources → Topics → Generation → Questions does NOT flash unauthenticated redirects.
   - Question Bank: null-topic filter works, `RegenerateTweakDrawer` preserves guidance/engine and cancels cleanly, `Bulk Accept` requires confirmation/selection.
   - Export Studio & Practice Studio render Booklet A/B and written answer textarea cleanly.
4. Create `docs/decisions/ADR-003-production-hardening-vector-dedup-and-validation-v2.md`.
5. Update `docs/DEPLOYMENT_GUIDE.md`:
   - Document ordered migration rollout (`202612250001_storage_owner_rls.sql` after checking/backfilling any legacy unprefixed storage keys → `202612260001_production_hardening_and_question_vectors.sql`).
   - Document new env vars (`EMBEDDING_PROVIDER`, `GEMINI_EMBEDDING_MODEL`, `OLLAMA_AUTH_TOKEN`, `STALE_JOB_TIMEOUT_MINUTES`, `VALIDATION_ENABLE_LLM_VERIFIER`).
   - Document per-process rate-limiter & `pyqPatternCache` notes for horizontal scaling, and note V2 multi-institute Org/RBAC roadmap.
6. Update `docs/ABLATION_RESULTS_DEFENSE_README.md` with exact commands for the upgraded `benchmark-ablation.ts` (`--live`) and `evaluate-sme.ts` (`--export-blind`, `--score`).
7. Append a new reverse-chronological entry at the top of `docs/LOG.md` using the real current date, summarizing **only** implemented and verified changes from `TASK-01`–`TASK-14` with exact command outputs.
8. Run the complete verification suite from `D:\QuestionGeneration`:
   - `corepack pnpm lint`
   - `corepack pnpm typecheck`
   - `corepack pnpm test`
   - `corepack pnpm build`
   - `corepack pnpm test:e2e`
   - `corepack pnpm benchmark:ablation -- --no-embeddings --out .tmp-ablation-final.json` (delete `.tmp-ablation-final.json` afterwards)
   - `corepack pnpm exec prettier --check apps packages supabase scripts tests`

## 7. Edge cases, security constraints, and boundaries

- Do NOT claim any check passed unless executed and exit code `0` observed.
- Do NOT touch protected docs (`PRD.md`, `SYSTEM_DESIGN.md`, `DATABASE_DESIGN.md`, `API_SPEC.md`, `research_paper.tex`).
- Remove any temporary `.tmp-*.json` files created during verification.
- Inspect `git status --short` before finishing to ensure no stray debug logs or secrets were written.

## 8. Exact tests and verification commands

- `corepack pnpm lint`
- `corepack pnpm typecheck`
- `corepack pnpm test`
- `corepack pnpm build`
- `corepack pnpm test:e2e`
- `corepack pnpm benchmark:ablation -- --no-embeddings`
- `corepack pnpm exec prettier --check apps packages supabase scripts tests`

## 9. Acceptance criteria

- All new pipeline tests (`generation-run-pipeline.test.ts`, `resource-processor-pipeline.test.ts`, `authenticated-workflows.spec.ts`) pass.
- Full monorepo lint, typecheck, test, build, E2E, ablation smoke, and Prettier check exit `0`.
- `ADR-003` exists, `DEPLOYMENT_GUIDE.md` & `ABLATION_RESULTS_DEFENSE_README.md` updated, `docs/LOG.md` updated with real date and verified metrics.
- Zero protected docs or `docs/research_paper.tex` modified.

## 10. Required completion note

Report: full summary, files created/modified, exact commands and exit codes/test counts, operator follow-ups (apply `202612250001` + `202612260001` to hosted Supabase, run live benchmark + faculty SME rating for manuscript updates), and confirm `docs/LOG.md` update.
