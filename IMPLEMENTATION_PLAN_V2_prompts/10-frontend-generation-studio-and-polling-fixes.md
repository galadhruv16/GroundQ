# TASK-10 — Frontend Generation Studio & `generationManager` Polling Fixes

## 1. Task ID and title

`TASK-10` — Frontend Generation Studio & `generationManager` Polling Fixes (`UI-GEN`)

## 2. Objective and expected outcome

Fix every confirmed bug in Generation Studio and `generationManager`: eliminate silent dropping of newly-checked topic modules (`25%` displayed vs `0%` sent), eliminate permanent `Generate` lockout when polling hits `401`/`403`/`404` or 5 network errors, sync real `review_count` & `progress.completed_plan_items`, fix the dead/leaked `activeStreamQuestion` preview, remove fake hardcoded timings/readiness badges, align default `Balanced Exam Prep` weights (`50/30/20`), fix preset highlights & double-submit, fix `Export Spec` `model_provider`, and raise PYQ count cap to `100`.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-07`.
- **Parallel-safe:** Yes (with `TASK-04`, `TASK-05`, `TASK-08`, `TASK-12`).

## 4. Exact files to inspect and modify

- **Modify:** `apps/web/src/app/services/generation-manager.ts`
- **Modify:** `apps/web/src/features/generation/PresetArchetypeGrid.tsx`
- **Modify:** `apps/web/src/features/generation/TopicTargetsSection.tsx`
- **Modify:** `apps/web/src/features/generation/DifficultyAndFormatSection.tsx`
- **Modify:** `apps/web/src/features/generation/DistributionSliderCard.tsx`
- **Modify:** `apps/web/src/features/generation/QualityInvariantsSection.tsx`
- **Modify:** `apps/web/src/features/generation/SavePresetModal.tsx`
- **Modify:** `apps/web/src/features/generation/CockpitSidebar.tsx`
- **Modify:** `apps/web/src/features/generation/useGenerationStudio.ts`
- **Modify:** `apps/web/src/app/pages/ProjectGenerationPage.tsx`
- **Modify:** `apps/web/test/generation.test.tsx`

## 5. Relevant existing symbols, contracts, and final design decisions

- **`ActiveGenerationState` updates (`generation-manager.ts`):**
  - Add `reviewCount: number`, `completedPlanItems: number`, `totalPlanItems: number`.
  - Allow `status` value `'POLLING_ERROR'` (terminal for UI polling lock so `isGenerating` becomes `false` and user sees Retry/Dismiss!).
  - On HTTP `401`/`403`/`404` or `MAX_CONSECUTIVE_ERRORS`, transition `status` to `'POLLING_ERROR'`, store clear `error` message, notify all subscribers, and expose `retryPolling(projectId)` / `dismissRun(projectId)` methods.
  - Export `resetAll()` (if not already present) for `AuthProvider` sign-out cleanup.
  - Read `progress?.completed_plan_items`, `progress?.total_plan_items`, and `review_count` directly from `GET /generation-runs/:runId` so progress advances accurately even before statuses are curated.
- **Topic weight invariant (`useGenerationStudio.ts` & `TopicTargetsSection.tsx`):**
  - When a user checks a module or subtopic without an existing positive weight, **immediately initialize `topicWeights[id] = 25`** (so displayed slider and `computeActiveTopicMap` NEVER disagree!).
  - When unchecking the last selected subtopic of a module, also uncheck the module (unless explicitly selected alone).
  - If all checked modules have weight `0`, show an inline validation warning and block generation (never silently fall back to round-robin across *unchecked* topics!).
- **Honest UI labels:**
  - Replace hardcoded `18ms` / `42ms` step timings in `CockpitSidebar.tsx` with actual status labels (`Done`, `Active`, `Pending`).
  - Replace hardcoded `Grounding Index: 100% Locked` / `ENGINE: READY` badges with real state (`readyStudyResourcesCount > 0 ? "${count} Study Docs Ready" : "No Study Docs"`).
  - Update `QualityInvariantsSection.tsx` subtitle dynamically based on selected `targetProvider` (`Local Ollama · Temp 0.20, Seeded` vs `Cloud ${provider} · Temp 0.15`).

## 6. Step-by-step implementation instructions

1. `generation-manager.ts`:
   - Add `reviewCount`, `completedPlanItems`, `totalPlanItems`, `'POLLING_ERROR'`, `retryPolling`, `dismissRun`, and `resetAll`.
   - Use `apiRequest` or handle `401` via unauthorized handler cleanly.
   - Notify subscribers on terminal `401`/`403`/`404` and max-error exhaustion so `isGenerating` resets cleanly.
2. `useGenerationStudio.ts`:
   - Align initial `typeWeights` to `{ mcq: 50, short_answer: 30, long_answer: 20 }` matching `Balanced Exam Prep` badge!
   - Initialize `topicWeights[id]` on checkbox toggle; uncheck parent if needed; block `handleStartGeneration` when `readyStudyResourcesCount === 0` or checked topics sum to `0%`.
   - Raise PYQ `questionCount` cap from `25` to `100` (clamped `1..100`).
   - Switch `activePresetName` to `'Custom Blueprint'` automatically when user edits any slider/preset distribution.
   - When loading a custom saved preset, filter out missing/archived topic IDs and warn cleanly if model is unrecognized.
   - Fix `activeStreamQuestion`: clear on `registerRun`, update to latest question **during** active polling when `generatedCount` increases (not only after `!active`!).
   - Sync `reviewCount` from `generationManager` state into `CockpitSidebar`.
   - Add `isSavingPreset` and `presetError` state for `SavePresetModal`.
   - Fix `handleExportSpec`: include `model_provider: targetProvider` in exported JSON and add `targetProvider` to `useCallback` deps.
3. `PresetArchetypeGrid.tsx`: display actual active preset name, highlight active PYQ synthesis state, confirm before archiving custom preset.
4. `TopicTargetsSection.tsx`: show real `topicWeights[module.id] ?? 0` (always initialized when checked), display sum badge (e.g. `Sum: 100%` or raw total with normalization hint explaining backend Hamilton allocation).
5. `DifficultyAndFormatSection.tsx` & `DistributionSliderCard.tsx`: compute real `active` highlight for ALL preset buttons (not hardcoded `false`); use local string draft state on numeric inputs so backspacing doesn't snap to `0%` on every keystroke (commit on blur/valid number).
6. `QualityInvariantsSection.tsx`: dynamic subtitle matching selected `targetProvider`; verify model option list matches allowed models (`mistral:latest`, `phi3:latest`, `gemini-flash-lite-latest`, `gemini-flash-latest`, `llama-3.3-70b-versatile`).
7. `SavePresetModal.tsx`: disable submit/Close/Cancel while `isSaving`, render `presetError` inline.
8. `CockpitSidebar.tsx`: remove fake `18ms`/`42ms`; render `POLLING_ERROR` banner with `Retry Polling` and `Dismiss` buttons; render real `reviewCount` on `NEEDS_REVIEW`; disable `Generate` with clear tooltip/message when `readyStudyResourcesCount === 0`; make Recent Batch cards link to `/app/projects/${projectId}/questions?runId=${run.id}` (support reading `runId` query param if helpful, or keep clearly non-clickable without misleading hover cursor).
9. `ProjectGenerationPage.tsx`: replace hardcoded `"Grounding Index: 100% Locked"` / `"ENGINE: READY"` badges with truthful dynamic readiness pills.

## 7. Edge cases, security constraints, and boundaries

- Keep Hamilton `largestRemainderAllocate` & `rebalancePercentages` intact in `distribution.ts`.
- Do NOT default provider away from `ollama` (`mistral:latest`).
- Do NOT touch backend files or protected `docs/`.

## 8. Exact tests and verification commands

- Update/add tests in `apps/web/test/generation.test.tsx`:
  - Checking a new topic module initializes its weight so `computeActiveTopicMap` includes it (never silently dropped).
  - Setting all checked topic weights to `0` blocks generation with an error instead of falling back to all topics.
  - `generationManager` transitioning to `'POLLING_ERROR'` on `404` unlocks `Generate` button and displays Retry/Dismiss.
  - `NEEDS_REVIEW` displays real `reviewCount` from run state.
  - `SavePresetModal` disables submit while saving and shows inline error.
  - `Export Spec` JSON includes `model_provider`.
  - Default `Balanced Exam Prep` loads `50/30/20` matching its label.
- Run:
  - `corepack pnpm --filter @groundq/web test`
  - `corepack pnpm --filter @groundq/web typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- Zero silent topic drops, zero permanently stuck Generate button, zero hardcoded `18ms`/`42ms`/`100% Locked`/`ENGINE: READY` claims.
- All web tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files modified, polling/state fixes, tests run and exact results.
