# TASK-09 — Reproducible $A_0$–$A_4$ Ablation Harness, Cleanup & Doc Alignment

## 1. Task ID and title

`TASK-09` — Reproducible $A_0$–$A_4$ Ablation Harness, Cleanup & Approval-Gated Doc Alignment (`REV-008`, `REV-018`)

## 2. Objective and expected outcome

Turn `apps/api/src/scripts/benchmark-ablation.ts` into an honest, reproducible 5-stage ($A_0$–$A_4$) evaluation harness (fixing the A0 `0%` duplicate bug), remove dead `GeminiProvider.embed()` code, fix the stale `supabase/seed.sql` stub, and — **only if explicitly approved by the user** — reconcile `docs/` and `docs/research_paper.tex` with the actual implementation and real measured data.

## 3. Prerequisites and dependency order

- **Prerequisites:** `TASK-05`, `TASK-06`, `TASK-07`, and `TASK-08` must all be completed first.
- **Parallel-safe:** No (final verification and docs alignment task).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/api/src/scripts/benchmark-ablation.ts`
- **Create:** `apps/api/src/scripts/ablation-dataset.sample.json`
- **Modify:** `apps/api/src/ai/providers/gemini-provider.ts`
- **Modify:** `supabase/seed.sql`
- **Approval-gated (DO NOT EDIT without explicit user confirmation per `AGENTS.md`):**
  - `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, `docs/API_SPEC.md`
  - `docs/decisions/ADR-001-dual-engine-inference-and-fallback-abolition.md`, `docs/decisions/ADR-002-validation-pipeline-and-pgvector-rag.md`
  - `docs/ABLATION_RESULTS_DEFENSE_README.md`, `docs/HANDOVER_GUIDE.md`, `docs/research_paper.tex`

## 5. Existing symbols, contracts, and final design decisions

- **Ablation harness (`benchmark-ablation.ts`):**
  - Load evaluation corpus/items from `--dataset <path.json>` (defaulting to `apps/api/src/scripts/ablation-dataset.sample.json`).
  - Support `--stage A0|A1|A2|A3|A4|ALL` (default `ALL`), `--live`, `--provider ollama|gemini|groq`, `--model <name>`, `--count <n>`, `--no-embeddings`, and `--out <report.json>`.
  - **Fix duplicate bug:** Default `useEmbeddings = !args.includes('--no-embeddings')`. Also lower lexical-only fallback warning/reporting OR include normalized-stem trigram/Jaccard sensitivity so the near-identical `A0` sample stems (`"safe state in operating systems"` vs `"safe state in an operating system"`) are reliably flagged as duplicates even under `--no-embeddings`! Specifically: keep `DUPLICATE_THRESHOLD = 0.82` unchanged in production, and make sure `benchmark-ablation.ts` reports both `embeddingDuplicateRatePct` (when embeddings available) and `lexicalSimilarityMax` per item, and verifies exact stem similarity on `A0` pairs.
  - Record exact `provider`, `model`, `timestamp`, `node_version`, `cpu_info`, `ram_gb`, `avgLatencyMs`, `groundingScoreAvg`, `bloomCompliancePct`, `structuralPassPct`, `duplicateRatePct`, and `yieldPct` in the output JSON.
- **Dead code & stub cleanup:**
  - Remove unused `embed()` method from `apps/api/src/ai/providers/gemini-provider.ts` — wait: check `AIProvider` interface in `ai-provider.ts` first! Since `AIProvider` requires `embed(text: string): Promise<number[] | null>`, replace the body calling deprecated `text-embedding-004` with a clear `throw new Error('GeminiProvider does not support vector embeddings; GroundQ uses local Ollama nomic-embed-text:latest.');` (matching `GroqProvider.embed`).
  - Update `supabase/seed.sql` comment to state accurately: `-- Reference taxonomies and system presets are seeded idempotently inside supabase/migrations/202610120002_generation_and_questions.sql.`
- **Docs & Research Paper governance:**
  - **STOP before editing `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, or `docs/API_SPEC.md`** unless the user has explicitly approved editing them. Record a concise checklist of recommended doc edits in `IMPLEMENTATION_REPORT.md` (fix `PRD §28` ref, standardize `VITE_API_URL`, note Storage user-prefix path, note `R_max=2` validation gate + distractor cosine-band check, reconcile `ADR-001` body, and update `research_paper.tex` strictly with real measured outputs from running `benchmark-ablation.ts --live`).

## 6. Step-by-step implementation instructions

1. Create `apps/api/src/scripts/ablation-dataset.sample.json` with 3+ realistic CS curriculum chunks (Operating Systems, Distributed Consensus, Virtual Memory) and labeled `A0`–`A4` offline verification items.
2. Refactor `apps/api/src/scripts/benchmark-ablation.ts`:
   - Parse CLI flags (`--stage`, `--dataset`, `--live`, `--provider`, `--model`, `--count`, `--no-embeddings`, `--out`).
   - Enable embeddings by default when Ollama is reachable; fall back gracefully with a clear stdout notice if Ollama is offline.
   - Report per-stage metrics (`avgGrounding`, `avgLatencyMs`, `bloomCompliancePct`, `structuralPassPct`, `duplicateRatePct`, `maxPairwiseSimilarity`, `yieldPct`) and optionally write structured JSON to `--out`.
   - Remove stale `PRD §28` header comment.
3. Update `GeminiProvider.embed()` in `apps/api/src/ai/providers/gemini-provider.ts` to throw immediately instead of calling deprecated `text-embedding-004`.
4. Update `supabase/seed.sql` comment.
5. Check whether the user explicitly authorized editing `docs/*`:
   - If YES: update `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, `docs/API_SPEC.md`, `docs/ADR-001`, `docs/ADR-002`, `docs/ABLATION_RESULTS_DEFENSE_README.md`, and `docs/HANDOVER_GUIDE.md` to match the implemented code 100%, and **never** invent benchmark numbers in `docs/research_paper.tex`.
   - If NO: leave `docs/` untouched and document the exact pending doc updates inside `IMPLEMENTATION_REPORT.md`.
6. Run full repository verification suite (`format:check`, `lint`, `typecheck`, `test`, `build`, `test:e2e`, and `benchmark:ablation`).

## 7. Edge cases, security constraints, and boundaries

- Do NOT fabricate or hardcode benchmark accuracy/latency metrics in `docs/research_paper.tex`.
- Do NOT modify `docs/PRD.md`, `docs/SYSTEM_DESIGN.md`, `docs/DATABASE_DESIGN.md`, or `docs/API_SPEC.md` without explicit user approval (`AGENTS.md`).
- Do NOT expose benchmark scripts to `apps/web`.

## 8. Exact tests and verification commands

Run from `D:\QuestionGeneration`:

- `corepack pnpm benchmark:ablation`
- `corepack pnpm format:check`
- `corepack pnpm lint`
- `corepack pnpm typecheck`
- `corepack pnpm test`
- `corepack pnpm build`
- `corepack pnpm test:e2e`

## 9. Acceptance criteria

- `corepack pnpm benchmark:ablation` runs cleanly across `A0`–`A4` and detects near-duplicate `A0` stems (with embeddings or reports accurate pairwise similarity).
- `GeminiProvider.embed()` no longer calls deprecated `text-embedding-004`.
- `supabase/seed.sql` accurately documents migration-based seeding.
- Full repo verification (`format:check`, `lint`, `typecheck`, `test`, `build`, `test:e2e`) exits `0`.
- `IMPLEMENTATION_REPORT.md` summarizes all 9 tasks cleanly for Stage 4 independent verification (`implementation-verify`).

## 10. Required completion note

Append `TASK-09` and a final summary table (all tasks `TASK-01`–`TASK-09`, files changed, commands run + exact results, deferred/approval-gated items, and known limitations) to `IMPLEMENTATION_REPORT.md`.
