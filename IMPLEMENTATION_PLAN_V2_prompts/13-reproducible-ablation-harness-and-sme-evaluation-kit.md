# TASK-13 — Reproducible `A0`–`A4` Ablation Harness & Blind SME Evaluation Kit

## 1. Task ID and title

`TASK-13` — Reproducible `A0`–`A4` Ablation Harness & Blind SME Evaluation Kit (`EVAL-01`)

## 2. Objective and expected outcome

Turn GroundQ's evaluation tooling from a circular toy script into a scientifically defensible benchmark suite suitable for both peer-reviewed research publication and commercial institutional sales (without fabricating any numbers): eliminate the self-fulfilling `citationAnchor: chunk.text.slice(0, 80)` hack, make `--live` mode execute the real production `A0`–`A4` pipeline with true end-to-end wall-clock latency (mean/p50/p95) and JSON-parse failure/yield metrics, remove the benchmark-only trigram discrepancy, and build `evaluate-sme.ts` to export blind faculty rating CSVs and compute AKCR, SAS, HR, 6×6 Bloom confusion matrix, Cohen's κ, 95% bootstrap CIs, McNemar paired p-values, and validator Precision/Recall/F1.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-05`, `TASK-06`.
- **Parallel-safe:** No (depends on finalized Validation Engine v2 and persistent dedup).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/api/src/scripts/benchmark-ablation.ts`
- **Modify:** `apps/api/src/scripts/ablation-dataset.sample.json`
- **Create:** `apps/api/src/scripts/evaluate-sme.ts`
- **Modify:** `package.json` (add `"evaluate:sme"` script invoking `corepack pnpm --filter @groundq/api exec tsx src/scripts/evaluate-sme.ts`)
- **Create:** `apps/api/test/benchmark-eval.test.ts`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Zero circular self-grading:**
  - **DELETE** `citationAnchor: chunk.text.slice(0, 80)` from `benchmark-ablation.ts`. Pass each sample's real `citation_anchor` (or `null` if absent) so negative controls fail grounding honestly!
  - **DELETE** benchmark-only `normalizedTrigramSimilarityMax` from duplicate decision counting so `duplicateRatePct` matches production `evaluateSemanticDuplicate` (`0.82` cosine/lexical) 1-to-1!
- **Real `A0`–`A4` live pipeline (`--live`):**
  - `A0` (Baseline Direct): topic-only direct prompt (no chunk context, no Bloom/style blueprint, no validation retry, no dedup).
  - `A1` (Blueprint Controls): direct prompt with Bloom/difficulty/type/style constraints (no RAG, no validation retry, no dedup).
  - `A2` (RAG + Controls): retrieved chunk + constraints (no validation retry/rejection, no dedup).
  - `A3` (RAG + Validation v2): retrieved chunk + constraints + `validateQuestionCandidate` (`v2.0.0`) with `MAX_VALIDATION_RETRIES = 2` (no duplicate pruning).
  - `A4` (Full GroundQ): `A3` + semantic duplicate pruning (`DUPLICATE_THRESHOLD = 0.82`).
  - Measure wall-clock latency **around generation + retries + validation** per item (never post-hoc only!) and log `latencyMeanMs`, `latencyP50Ms`, `latencyP95Ms`, `jsonParseFailures`, `totalAttempts`, `netYieldPct`, and full raw generated items + validator check arrays in the output JSON report.
  - Record exact environment metadata (`provider`, `model`, `embeddings_enabled`, `validator_version`, `cpu_info`, `ram_gb`, `node_version`, `timestamp`, `git_commit`).
- **SME Blind Evaluation CLI (`apps/api/src/scripts/evaluate-sme.ts`):**
  - **Export mode:** `--export-blind <benchmark_report.json> --out <blind_sheet.csv> [--seed 42]`
    - Pools generated items across stages, deterministically shuffles order, strips stage labels (`A0`–`A4`), assigns opaque `item_uid`, writes CSV with columns: `item_uid,source_chunk_excerpt,stem,option_a,option_b,option_c,option_d,keyed_answer,model_answer,requested_bloom,answer_key_correct,syllabus_aligned,hallucinated,expert_bloom,distractor_quality_1_5,is_duplicate,notes` (rating columns blank) + sidecar `<blind_sheet>.key.json` mapping `item_uid → { stageId, validatorOverallResult, requestedBloom }`.
  - **Score mode:** `--score <rater1.csv> [--rater2 <rater2.csv>] --key <blind_sheet.key.json> --out <sme_summary.json>`
    - Computes per stage (`A0`–`A4`):
      - `AKCR` (Answer-Key Correctness Rate %)
      - `SAS` (Syllabus Alignment Score %)
      - `HR` (Hallucination Rate %)
      - `BC` (Bloom's Compliance %) + **6×6 confusion matrix** (requested × expert_bloom)
      - `DQ` (mean Distractor Quality 1–5)
      - `DR` (Duplicate Rate %)
      - **95% bootstrap confidence intervals** (1,000 resamples, deterministic seed)
      - **Cohen's κ** when `--rater2` is provided (for `answer_key_correct`, `syllabus_aligned`, `hallucinated`, `expert_bloom`, `is_duplicate`)
      - **McNemar's exact/chi-square paired p-value** comparing `A4` vs `A0` (and adjacent stages when paired)
      - **Validator Diagnostic Confusion Matrix** (Precision, Recall, F1 of GroundQ's automated `overall_result === 'PASS'` vs SME ground-truth `answer_key_correct && syllabus_aligned && !hallucinated`).

## 6. Step-by-step implementation instructions

1. Update `apps/api/src/scripts/ablation-dataset.sample.json`:
   - Add explicit `citation_anchor` fields per sample.
   - Include at least 1 ungrounded hallucinated negative control (`A0` copying unrelated anchor or missing anchor) and 1 L1-recall-collapse negative control so offline smoke runs prove the validator actually rejects bad items.
   - Support optional `question_type` (`MCQ`, `SHORT_ANSWER`, `LONG_ANSWER`).
2. Refactor `apps/api/src/scripts/benchmark-ablation.ts`:
   - Remove `chunk.text.slice(0, 80)` hack and trigram duplicate override.
   - Implement real `A0`–`A4` stage runners calling production `synthesizeQuestionItem` / `validateQuestionCandidate` / `evaluateSemanticDuplicate` (keeping `A0` direct and progressively enabling features per Section 5).
   - Never drop unparseable LLM outputs silently — count `jsonParseFailures` and `netYieldPct = accepted / requested`.
   - Record true end-to-end wall-clock `latencyMeanMs`, `latencyP50Ms`, `latencyP95Ms`, `validator_version`, and raw `items[]` (with `stageId`, `chunkText`, `options`, `model_answer`, `validationChecks`, `overallResult`).
   - Print clean summary table to stdout and write full JSON when `--out` is passed.
3. Create `apps/api/src/scripts/evaluate-sme.ts`:
   - Pure, well-typed CSV escaping/parsing (zero new npm dependencies).
   - Deterministic PRNG shuffle for `--export-blind`.
   - Exact statistical implementations for AKCR/SAS/HR/BC/DQ/DR, 6×6 Bloom confusion matrix, Cohen's κ, 95% bootstrap CIs (1,000 resamples, seeded), McNemar's test, and validator Precision/Recall/F1.
   - Export pure calculation functions so unit tests import them directly without spawning subprocesses.
4. Add `"evaluate:sme": "corepack pnpm --filter @groundq/api exec tsx src/scripts/evaluate-sme.ts"` to root `package.json`.
5. Create `apps/api/test/benchmark-eval.test.ts` testing:
   - Offline ablation negative control fails grounding (no `slice(0, 80)` inflation).
   - `computeCohensKappa` returns `1.0` on perfect agreement, `0.0` on chance agreement.
   - `computeValidatorDiagnostics` returns exact Precision, Recall, F1.
   - `computeBloomConfusionMatrix` populates exact 6×6 counts.
   - `computeBootstrapCi` and `computeMcNemarPValue` behave accurately on known synthetic inputs.
   - Blind CSV export strips stage IDs and round-trips cleanly through `--score`.

## 7. Edge cases, security constraints, and boundaries

- Keep ALL evaluation scripts strictly CLI-only (never expose in `apps/web` UI per V1 PRD).
- **DO NOT** modify `docs/research_paper.tex` with fabricated numbers! Leave empirical table updates strictly to the human authors after running live benchmarks + faculty SME rating.
- Zero new npm dependencies.

## 8. Exact tests and verification commands

- `corepack pnpm --filter @groundq/api test`
- `corepack pnpm benchmark:ablation -- --no-embeddings --out .tmp-ablation-v2.json` (then remove `.tmp-ablation-v2.json`)
- `corepack pnpm typecheck`
- `corepack pnpm lint`

## 9. Acceptance criteria

- Zero self-fulfilling `chunk.text.slice(0, 80)` hack or trigram discrepancy anywhere in `benchmark-ablation.ts`.
- Offline smoke run shows negative controls failing validation honestly.
- `evaluate-sme.ts` exports blind CSVs cleanly and computes exact AKCR, κ, CIs, McNemar, Bloom 6×6 matrix, and validator P/R/F1.
- All unit tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files created/modified, exact CLI usage examples for `--live`, `--export-blind`, and `--score`, tests run and results.
