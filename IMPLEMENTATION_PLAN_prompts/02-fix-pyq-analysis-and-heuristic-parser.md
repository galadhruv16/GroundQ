# TASK-02 — Fix PYQ Analysis Cache Poisoning, Heuristic Parser & Fallback Contract

## 1. Task ID and title

`TASK-02` — Fix PYQ Analysis Cache Poisoning, Heuristic Parser & Fallback Contract (`REV-002`)

## 2. Objective and expected outcome

Ensure uploading and analyzing a Previous Year Question (PYQ) paper actually runs AI analysis when requested, never gets poisoned by `GET /pyq-patterns` heuristic caching, stops fabricating fake MCQs/formats on single-format papers, gives local Ollama sufficient timeout headroom, and transparently reports `is_fallback` / `fallback_reason`.

## 3. Prerequisites and dependency order

- **Prerequisites:** None.
- **Parallel-safe:** Yes (independent of `TASK-01`, `TASK-03`, `TASK-07`).

## 4. Exact files to inspect and create/modify

- **Modify:** `packages/contracts/src/generation/index.ts`
- **Modify:** `apps/api/src/services/pyq/cache.ts`
- **Modify:** `apps/api/src/services/pyq/heuristic-parser.ts`
- **Modify:** `apps/api/src/services/pyq-analyzer.ts`
- **Modify:** `apps/api/src/routes/resources/processing.ts` (only the `POST /:resourceId/analyze-pyq` handler in this task)
- **Modify:** `apps/api/test/pyq-analyzer.test.ts`

## 5. Existing symbols, contracts, and final design decisions

- **Contract updates (`packages/contracts/src/generation/index.ts`):**
  - Add `bypass_cache: z.boolean().optional()` to `analyzePyqRequestSchema`.
  - Add `is_fallback: z.boolean().optional()`, `fallback_reason: z.string().optional()`, and `model_used: z.string().optional()` to `pyqAnalysisPatternSchema`.
- **Cache design (`apps/api/src/services/pyq/cache.ts`):**
  - Key entries by `${projectId}:${resourceId}:${provider}:${model}` (preserve backward-compatible optional args on `getCachedPyqPattern`/`setCachedPyqPattern` if existing callers omit provider/model).
  - Track `source: 'ai' | 'heuristic'` on each `CacheEntry`.
  - `getCachedPyqPattern(..., opts?: { requireAi?: boolean })`: when `requireAi: true`, return `undefined` if `entry.source !== 'ai'`.
- **Timeout & fallback (`apps/api/src/services/pyq-analyzer.ts`):**
  - In `analyzePyqPattern`, check cache with `requireAi: true` (and skip cache entirely if `bypassCache === true`).
  - Use `timeoutMs: chosenProvider === 'ollama' ? env.OLLAMA_TIMEOUT_MS : 45000`.
  - On AI success, set `is_fallback: false`, `model_used`, and cache with `source: 'ai'`.
  - On AI failure, return `fallbackPattern` with `is_fallback: true`, `fallback_reason`, `model_used: "${chosenModel}-heuristic-fallback"`, and cache with `source: 'heuristic'` (so a retry can re-attempt AI instead of locking the heuristic in cache).
  - In `listProjectPyqPatterns` (`GET /pyq-patterns`), cache heuristic computations strictly with `source: 'heuristic'` so they never block explicit `POST /analyze-pyq`.
- **Heuristic parser (`apps/api/src/services/pyq/heuristic-parser.ts`):**
  - Remove artificial floors `Math.max(longCount, 2)`, `Math.max(estimatedMcqCount, 4)`, and `Math.max(shortCount, 4)`.
  - Use actual detected counts (`estimatedMcqCount`, `shortCount`, `longCount`). Only fall back to defaults `{ mcq: 50, short_answer: 30, long_answer: 20 }` if ALL three counts are `0` (i.e., `sum === 0`).
  - Similarly for `rawBloom`: use actual regex match counts (falling back to defaults only if total Bloom verb matches === `0`).

## 6. Step-by-step implementation instructions

1. Update `analyzePyqRequestSchema` and `pyqAnalysisPatternSchema` in `packages/contracts/src/generation/index.ts`.
2. Update `apps/api/src/services/pyq/cache.ts` to store `source: 'ai' | 'heuristic'`, include optional `provider`/`model` in cache keys, and support `requireAi?: boolean`.
3. Update `apps/api/src/services/pyq/heuristic-parser.ts` to remove artificial non-zero floors on `rawFormat` and `rawBloom`, and set `is_fallback: true` on heuristic results when returned directly.
4. Update `apps/api/src/services/pyq-analyzer.ts`:
   - Accept `bypassCache?: boolean` on `AnalyzePyqOptions`.
   - Resolve `chosenProvider = provider || 'ollama'` and `chosenModel = resolveDefaultModel(chosenProvider, model)`.
   - Respect `requireAi: true` and `bypassCache`.
   - Use `env.OLLAMA_TIMEOUT_MS` for local Ollama and `45000` for cloud.
   - Surface `is_fallback`, `fallback_reason`, and `model_used` on both AI and fallback paths.
   - In `listProjectPyqPatterns`, always call `setCachedPyqPattern(..., 'heuristic')` when falling back to heuristics and `'ai'` when loading a persisted non-fallback pattern.
5. In `apps/api/src/routes/resources/processing.ts`, pass `bypassCache: parsedBody.data.bypass_cache` into `analyzePyqPattern`.
6. Expand `apps/api/test/pyq-analyzer.test.ts` to test:
   - `GET`-style heuristic cache entry (`source: 'heuristic'`) is skipped when `requireAi: true`.
   - Descriptive-only exam paper (zero `(a)`/`(b)` options) produces `format_distribution.mcq === 0`.
   - Cache key isolation between providers/models (`ollama:mistral:latest` vs `gemini:gemini-flash-lite-latest`).

## 7. Edge cases, security constraints, and boundaries

- Keep DB ownership check (`resources` query filtered by `project_id`) strictly BEFORE any cache read.
- Do not modify `apps/api/src/routes/resources/processing.ts`'s `handleProcess` logic in this task (that belongs to `TASK-06`).
- Do not touch `docs/` or `apps/web/` in this task (`apps/web/` wiring is `TASK-04`).

## 8. Exact tests and verification commands

Run from `D:\QuestionGeneration`:

- `corepack pnpm --filter @groundq/contracts build`
- `corepack pnpm --filter @groundq/api test`
- `corepack pnpm typecheck`
- `corepack pnpm lint`

## 9. Acceptance criteria

- `pyqAnalysisPatternSchema` accepts `is_fallback`, `fallback_reason`, and `model_used`; `analyzePyqRequestSchema` accepts `bypass_cache`.
- Heuristic cache entries never satisfy `requireAi: true`.
- A descriptive-only PYQ sample with zero MCQs produces `format_distribution.mcq === 0`.
- All contracts build, API tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Append a `TASK-02` section to `IMPLEMENTATION_REPORT.md` with files modified, behavior implemented, commands/results, and any deviations or blockers.
