# TASK-06 — Validation Engine v2 (`v2.0.0`): Real Grounding, Answer-Key Verification & Strict Multi-PDF Retrieval

## 1. Task ID and title

`TASK-06` — Validation Engine v2 (`v2.0.0`): Real Grounding, Answer-Key Verification & Strict Multi-PDF Retrieval (`REV-103`, `REV-113`)

## 2. Objective and expected outcome

Eliminate the circular/inflated validation flaws that prevent high real-world accuracy: remove `cos(topicName, chunk)` from `GROUNDING`, remove the 12-char `citation_anchor` bypass, include MCQ options in grounding checks, add an independent blind-solve `ANSWER_KEY_VERIFICATION` gate, hard-gate Bloom L1-recall collapse, giveaway options (`"All/None of the above"`), and near-duplicate distractors (`cos > 0.85`), and stop `chunk-selector.ts` from jumping across unrelated PDFs (feeding top-2 complementary chunks when available).

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-04`, `TASK-05`.
- **Parallel-safe:** Yes (with `TASK-09`, `TASK-11`).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/api/src/config/env.ts`
- **Modify:** `packages/contracts/src/validation/index.ts`
- **Modify:** `apps/api/src/services/validation/types.ts`
- **Modify:** `apps/api/src/services/validation/checks.ts`
- **Create:** `apps/api/src/services/validation/answer-verifier.ts`
- **Modify:** `apps/api/src/services/question-validator.ts`
- **Modify:** `apps/api/src/services/generation/chunk-selector.ts`
- **Modify:** `apps/api/src/services/generation/synthesizer.ts`
- **Modify:** `apps/api/src/services/question-generator.ts`
- **Modify:** `apps/api/test/question-validator.test.ts`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Version bump:** `VALIDATOR_VERSION = 'v2.0.0'`.
- **Env flag (`apps/api/src/config/env.ts`):**
  - `VALIDATION_ENABLE_LLM_VERIFIER: z.enum(['auto', 'true', 'false']).default('auto')`
  - `'auto'` = enabled when `provider === 'gemini' || provider === 'groq'`, disabled on CPU `ollama` unless set to `'true'`.
- **`GROUNDING` v2 (`checks.ts`):**
  - **MUST NOT** accept `cos(topicName, chunk)` as `semanticChunkSimilarity`! Compute true `semanticSim = cos(embed(stem + correctKey/modelAnswer), embed(chunkText))` inside `validateQuestionCandidate` when `useEmbeddings` is true and `chunkText` exists.
  - **MUST** include MCQ options (`options.map(o => o.option_text)`) in combined token recall.
  - **DELETE** the bypass `if (anchorMatchScore === 1.0 && compositeScore < 0.78) compositeScore = Math.max(compositeScore, 0.78)` and delete `|| anchorMatchScore >= 0.65` forcing `PASS` regardless of stem alignment!
  - Score formula:
    - With real `semanticSim`: `0.50 * semanticSim + 0.35 * lexicalRecall + 0.15 * anchorMatchScore`
    - Without embeddings: `0.70 * lexicalRecall + 0.30 * anchorMatchScore`
  - Thresholds: `>= 0.45` → `'PASS'`, `0.28..0.449` → `'WARNING'`, `< 0.28` → `'FAIL'`.
- **Hard-gated quality checks:**
  - `BLOOM_ALIGNMENT`: pure recall prefix (`Define`, `List`, `State the`, `What is the definition of`) on high-order requests (`apply`, `analyze`, `evaluate`, `create`) → **`'FAIL'`** (triggers retry/rejection). Weak markers on high-order requests remain `'WARNING'`.
  - `MCQ_VALIDITY`: generic giveaway options (`All of the above`, `None of the above`, `Both A and B`, etc.) → **`'FAIL'`**. Distractor-to-key cosine `> 0.85` (ambiguous near-synonym of answer key) → **`'FAIL'`**; `< 0.35` or `0.80..0.85` → `'WARNING'`.
- **New `ANSWER_KEY_VERIFICATION` gate (`apps/api/src/services/validation/answer-verifier.ts`):**
  - Runs blind solve at `temperature: 0` with `system` / `prompt` separated:
    - **MCQ**: pass **ONLY** `chunkText`, `stem`, and shuffled/lettered options (`A..D`) — **never reveal `is_correct`**. Ask JSON `{ "chosen_index": 0|1|2|3|null, "answerable_from_context": true|false, "ambiguous_multiple_correct": true|false, "unsupported_claims": string[], "reason": string }`.
      - If `!answerable_from_context` or `ambiguous_multiple_correct` or `chosen_index !== keyedCorrectIndex` or `unsupported_claims.length > 0` → **`result: 'FAIL'`**, `score: 0.0`.
      - Else → `result: 'PASS'`, `score: 1.0`.
    - **Subjective (`SHORT_ANSWER` / `LONG_ANSWER`)**: pass `chunkText`, `stem`, `modelAnswer`. Ask JSON `{ "entailed_by_context": true|false, "unsupported_claims": string[], "reason": string }`. Fail if `!entailed_by_context` or `unsupported_claims.length > 0`.
  - On LLM verifier timeout/disabled → `result: 'NOT_APPLICABLE'`, `score: null` (never fabricate `PASS`).
- **Strict multi-PDF `chunk-selector.ts`:**
  - Filter `studyResources` with `.eq('status', 'READY')` and filter chunks strictly by `r.active_processing_run_id` (using `fetchAllRows`).
  - Do NOT compare per-resource `chunk_index` to global concatenated `windowStart`; compute distance inside the same resource or by vector score.
  - When a target has an explicit `topicId` with mapped chunks, stay within that topic's mapped chunks (or same `resource_id` chunks matching `match_resource_chunks` relevance `>= 0.35`) — **never silently fall back to an unrelated PDF's chunks while keeping `target.topicId`**.
  - Return optional `secondaryChunk?: StudyChunk` (adjacent chunk in same resource or 2nd-best semantic chunk for same topic) so synthesis receives top-2 rich context.

## 6. Step-by-step implementation instructions

1. Add `VALIDATION_ENABLE_LLM_VERIFIER` to `apps/api/src/config/env.ts`.
2. Add `'ANSWER_KEY_VERIFICATION'` to `ValidationCheckRecord['check_type']` in `validation/types.ts` (and `VALIDATOR_VERSION = 'v2.0.0'`).
3. Update `validation/checks.ts`:
   - Fix `evaluateGrounding` (remove anchor bypass, include `options` parameter, updated formula & thresholds).
   - Update `validateStructureAndMcq` (giveaway options → `'FAIL'`).
   - Update `evaluateBloomAndStyleAlignment` (pure recall on L3–L6 → `'FAIL'`).
   - Update `evaluateDistractorQuality` (`sim > 0.85` → `'FAIL'`, outside `[0.35, 0.80]` → `'WARNING'`).
4. Create `apps/api/src/services/validation/answer-verifier.ts` implementing `verifyAnswerKeyAndFaithfulness(...)` with `system`/`prompt` split, strict JSON parsing, zero-temp blind solve, and `AbortSignal` forwarding.
5. Update `apps/api/src/services/question-validator.ts`:
   - Compute real `semanticChunkSimilarity = cos(embed(stem + ' ' + keyText), embed(chunkText))` inside `validateQuestionCandidate` (remove reliance on pre-generation topic similarity!).
   - Call `verifyAnswerKeyAndFaithfulness` when verifier enabled (via `enableLlmVerifier` option + `provider` check against `env.VALIDATION_ENABLE_LLM_VERIFIER`).
   - Promote `'FAIL'` on `BLOOM_ALIGNMENT`, `ANSWER_KEY_VERIFICATION`, `GROUNDING`, `STRUCTURAL`, `MCQ_VALIDITY`, `DUPLICATE` (under `PREVENT`) to `overallResult = 'FAIL'`.
6. Update `apps/api/src/services/generation/chunk-selector.ts`:
   - Add `.eq('status', 'READY')` and `active_processing_run_id` filtering + `fetchAllRows`.
   - Fix cross-PDF distance bug & prevent unrelated-PDF drift for explicit `target.topicId`.
   - Return `{ chunk, secondaryChunk?, topicName }` (remove `semanticChunkSimilarity` topic-similarity leak).
7. Update `apps/api/src/services/generation/synthesizer.ts` and `apps/api/src/services/question-generator.ts`:
   - Append `secondaryChunk` excerpt (up to ~600 chars) when present and within token budget.
   - Pass `provider` and `signal` into `validateQuestionCandidate` and `revalidateQuestionById`.
   - Include concatenated `chunk + secondaryChunk` text when evaluating `GROUNDING` and `ANSWER_KEY_VERIFICATION`.
8. Update `apps/api/test/question-validator.test.ts` with comprehensive v2 tests.

## 7. Edge cases, security constraints, and boundaries

- Never pass `is_correct` flags to the blind-solve verifier prompt.
- Never fabricate `'PASS'` if the blind-solve verifier is disabled or errors — emit `'NOT_APPLICABLE'`.
- Existing `question-validator.test.ts` expectations that relied on old `v1.2.0` lenient `WARNING` results should be updated consciously to assert the stricter `v2.0.0` `'FAIL'` contracts.
- Do NOT touch frontend files or protected `docs/`.

## 8. Exact tests and verification commands

- Add/update tests in `apps/api/test/question-validator.test.ts`:
  - Hallucinated stem that copies a 12-char verbatim `citation_anchor` **FAILS** `GROUNDING`.
  - Wrong MCQ option text lowers grounding recall.
  - Blind-solve `verifyAnswerKeyAndFaithfulness` returns `'FAIL'` when solver disagrees with keyed index, marks `unanswerable_from_context`, or marks `ambiguous_multiple_correct`, and `'PASS'` on exact match; verify prompt text does NOT contain `is_correct`.
  - `"Define deadlock"` with `requestedBloom: 'analyze'` **FAILS** `BLOOM_ALIGNMENT` and `overallResult === 'FAIL'`.
  - `"All of the above"` **FAILS** `MCQ_VALIDITY`.
  - Distractor cosine `0.90` **FAILS**; `0.55` **PASSES**; `0.20` emits `'WARNING'`.
  - `chunk-selector` keeps explicit `topicId` inside mapped/same-resource chunks and returns `secondaryChunk` when available.
- Run:
  - `corepack pnpm --filter @groundq/api test`
  - `corepack pnpm --filter @groundq/api typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- `VALIDATOR_VERSION === 'v2.0.0'`.
- Zero topic-similarity inflation in `GROUNDING` and zero 12-char anchor bypass.
- Wrong answer keys fail `ANSWER_KEY_VERIFICATION` when LLM verifier is active.
- All API tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files created/modified, exact `v2.0.0` thresholds and verifier gating matrix, tests run and exact results.
