# TASK-05 — Fix Local LLM Accuracy, Validation Gating & Topic-Weighted Chunk Selection

## 1. Task ID and title

`TASK-05` — Fix Local LLM Accuracy, Validation Gating & Topic-Weighted Chunk Selection (`REV-005`, `REV-006`, `REV-007`)

## 2. Objective and expected outcome

Make GroundQ's multi-gate validator genuinely enforce quality (retry up to `R_max = 2` with failure feedback and reject unrecoverable `FAIL` items), stop Ollama prompt truncation with dynamic `num_ctx`, improve local generation prompt quality (expanded excerpts, temp `0.20`, Bloom L1–L6 operational verb rubrics), add distractor-to-key cosine-band validation, and respect explicit topic weights in chunk selection.

## 3. Prerequisites and dependency order

- **Prerequisites:** `TASK-03` (parent & subtopic `chunk_topics` mappings and PYQ exclusion) should be completed first.
- **Parallel-safe:** No (touches `apps/api/src/services/generation/*` and `validation/*`).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/api/src/ai/providers/ollama-provider.ts`
- **Modify:** `apps/api/src/services/generation/synthesizer.ts`
- **Modify:** `apps/api/src/services/generation/chunk-selector.ts`
- **Modify:** `apps/api/src/services/validation/checks.ts`
- **Modify:** `apps/api/src/services/question-validator.ts`
- **Modify:** `apps/api/src/services/question-generator.ts`
- **Modify:** `apps/api/src/services/generation/regenerator.ts`
- **Modify:** `apps/api/test/question-validator.test.ts`, `apps/api/test/generation.test.ts` (add regression tests)

## 5. Existing symbols, contracts, and final design decisions

- **Dynamic Ollama `num_ctx` (`ollama-provider.ts`):**
  - Estimate input tokens as `Math.ceil(((options.system?.length ?? 0) + options.prompt.length) / 3.5)`.
  - Compute `numCtx = estimatedTokens > 2600 ? 8192 : 4096` (replacing hardcoded `2048`).
- **Local excerpt budget & temperature (`question-generator.ts` & `synthesizer.ts`):**
  - Increase local Ollama `maxExcerptChars` from `550 / 280` to `1000` (attempt 1) and `800` (attempt 2).
  - Lower local default temperature from `0.35` to `0.20`.
- **Bloom L1–L6 operational rubrics (`synthesizer.ts`):**
  - Add a compact `BLOOM_GUIDANCE: Record<string, string>` map injected into both batch and single-item prompts specifying concrete verbs & reasoning demand (e.g., `analyze`: contrast/diagnose/trace edge cases; `evaluate`: critique/justify/weigh trade-offs; `create`: design/formulate/construct).
  - Add optional `validationFeedback?: string[]` to `SynthesizeParams`; when present on retry, append a concise `"PREVIOUS ATTEMPT FAILED VALIDATION — FIX THESE ISSUES:"` block.
- **Validation-driven retry/rejection gate (`question-generator.ts` & `regenerator.ts`):**
  - Define `MAX_VALIDATION_RETRIES = 2`.
  - After `validateQuestionCandidate`, if `validationSummary.overallResult === 'FAIL'` (for `GROUNDING`, `STRUCTURAL`, `MCQ_VALIDITY`, or `DUPLICATE` under `PREVENT`), collect failing check reasons and retry up to `MAX_VALIDATION_RETRIES` times (switching to an alternate chunk if `GROUNDING` or `DUPLICATE` failed).
  - If still `overallResult === 'FAIL'` after retries, set `item = null` (do NOT persist in `question-generator.ts`; throw `HttpError(422, 'VALIDATION_FAILED', ...)` in `regenerator.ts` so the existing version stays protected).
  - Keep `REVIEW` (`WARNING`) items persistable so instructors can inspect them transparently.
- **Distractor cosine-band check (`validation/checks.ts` & `question-validator.ts`):**
  - Add `evaluateDistractorQuality(params)` checking MCQ distractor-to-key cosine similarity via `embedFn` when available: optimal band `[0.35, 0.80]`. If embeddings are unavailable or item is not MCQ, return `result: 'NOT_APPLICABLE'`, `score: null`. If any distractor falls outside `[0.35, 0.80]`, return `result: 'WARNING'` with exact per-distractor similarity evidence (do not block offline generation).
  - Keep the check type optional/appended cleanly or integrate into `MCQ_VALIDITY.evidence.distractor_cosine_scores` so existing DB check-type constraints remain 100% compatible without requiring a migration. **Preferred decision:** attach `distractor_cosine_scores` and warning inside `MCQ_VALIDITY` so zero DB constraint migration is needed!
- **Topic-weighted chunk selection (`chunk-selector.ts`):**
  - Reorder selection precedence for explicit `target.topicId`:
    1. `unusedStratumTopic` (mapped to topic AND in stratum)
    2. `unusedMapped` (mapped to topic anywhere in doc, ranked by `pgvector` similarity)
    3. `stratumTopicLinked` (mapped to topic in stratum, already used)
    4. `unusedStratumKeyword`
    5. `unusedStratum`
    6. Remaining unused / fallback chunks
  - Only overwrite `target.topicId` with `linkedTopics[0]` when `target.topicId` was originally `null` (never silently override an explicit weighted topic).

## 6. Step-by-step implementation instructions

1. Update `ollama-provider.ts` to compute `num_ctx` dynamically (`4096` or `8192`).
2. Add `BLOOM_GUIDANCE` and `validationFeedback` support to `apps/api/src/services/generation/synthesizer.ts`, and lower local default temp to `0.20`.
3. Update `apps/api/src/services/generation/chunk-selector.ts` selection priority and stop overwriting non-null `target.topicId`.
4. Add distractor-to-key cosine-band helper (`0.35`–`0.80`) inside `apps/api/src/services/validation/checks.ts` and invoke it optionally inside `validateQuestionCandidate` (`question-validator.ts`) when `questionType === 'MCQ'` and `useEmbeddings` is true, recording `distractor_cosine_scores` inside `MCQ_VALIDITY.evidence` and downgrading `PASS` to `WARNING` if out-of-band.
5. Update `apps/api/src/services/question-generator.ts` (main loop AND replenishment pass) and `apps/api/src/services/generation/regenerator.ts` to retry up to `R_max = 2` on ANY `overallResult === 'FAIL'`, passing failing check reasons as `validationFeedback`, and rejecting unrecoverable `FAIL` items. Increase local `maxExcerptChars` to `1000`/`800` and local temperature to `0.20`.
6. Add unit tests in `apps/api/test/question-validator.test.ts` and `apps/api/test/generation.test.ts`:
   - `selectChunkForTarget` picks `unusedMapped` over unrelated `unusedStratum` and preserves explicit `target.topicId`.
   - Distractor cosine-band check emits `WARNING` for out-of-band distractors (`0.95` or `0.10`) and stays `PASS` inside `[0.35, 0.80]`.
   - Dynamic `num_ctx` returns `4096` for normal prompts and `8192` for long prompts.
   - `synthesizer` includes Bloom operational verbs and `validationFeedback` when provided.

## 7. Edge cases, security constraints, and boundaries

- Do NOT introduce any synthetic slot-filling question fallback.
- Ensure `MCQ_VALIDITY` still emits `FAIL` on option count != 4, duplicate options, or correct count != 1.
- Never hang tests on real Ollama network calls (pass `useEmbeddings: false` or mock `embedFn` in unit tests).
- Do not touch `docs/` or `apps/web/`.

## 8. Exact tests and verification commands

Run from `D:\QuestionGeneration`:

- `corepack pnpm --filter @groundq/api test`
- `corepack pnpm --filter @groundq/api typecheck`
- `corepack pnpm lint`

## 9. Acceptance criteria

- `ollama-provider.ts` no longer hardcodes `num_ctx: 2048`.
- `question-generator.ts` and `regenerator.ts` retry on `overallResult === 'FAIL'` and never persist/overwrite with an unrecoverable `FAIL` candidate.
- `chunk-selector.ts` honors explicit `target.topicId` mappings before falling back to unrelated strata and never overwrites non-null `target.topicId`.
- All API tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Append a `TASK-05` section to `IMPLEMENTATION_REPORT.md` with files modified, behavior implemented, commands/results, and any deviations or blockers.
