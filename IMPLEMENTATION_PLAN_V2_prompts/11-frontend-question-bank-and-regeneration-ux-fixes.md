# TASK-11 — Frontend Question Bank & Regeneration UX Overhaul

## 1. Task ID and title

`TASK-11` — Frontend Question Bank & Regeneration UX Overhaul (`UI-QBANK`)

## 2. Objective and expected outcome

Fix every confirmed Question Bank and Regeneration bug, resolve the races in the uncommitted working-tree changes, and eliminate bulk-regeneration HTTP timeouts: fix null-topic filtering, `Bulk Accept` mass-acceptance trap, `bulkSelectedIds` pruning, `Edit Version` lock/validation/badge bugs, MCQ overall `explanation` rendering, `RegenerateTweakDrawer` engine persistence + `maxLength={1000}` + busy input lock + `finally` race, and convert bulk regeneration to **sequential per-question client orchestration** with live `i/N` progress, instant cancellation, and partial success preservation.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-05`, `TASK-07`.
- **Parallel-safe:** Yes (with `TASK-06`, `TASK-09`).

## 4. Exact files to inspect and modify

- **Modify:** `apps/web/src/features/questions/RegenerateTweakDrawer.tsx`
- **Modify:** `apps/web/src/features/questions/BulkRegenerateModal.tsx`
- **Modify:** `apps/web/src/features/questions/EditQuestionVersionModal.tsx`
- **Modify:** `apps/web/src/features/questions/QuestionFiltersSidebar.tsx`
- **Modify:** `apps/web/src/features/questions/QuestionFeedList.tsx`
- **Modify:** `apps/web/src/features/questions/QuestionFeedCard.tsx`
- **Modify:** `apps/web/src/features/questions/QuestionInspectorPane.tsx`
- **Modify:** `apps/web/src/features/questions/useQuestionsBank.ts`
- **Modify:** `apps/web/src/app/pages/ProjectQuestionsPage.tsx`
- **Modify:** `apps/web/vite.config.ts` (keep 600s proxy timeout; add clear comment that dev bypasses proxy only when `VITE_API_URL` is set)
- **Modify:** `apps/web/test/questions.test.tsx`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Keep from uncommitted working tree:** `h-dvh overflow-hidden` split-pane layout in `ProjectPipelineShell` / `ProjectQuestionsPage`, Phi-3 3.8B option, elapsed timer, and `"Cancel Request"` button UI.
- **Sequential client bulk regeneration (eliminates 10-min single-request timeouts!):**
  - Instead of calling `POST /questions/bulk-regenerate` once with up to 25 items, loop over `eligible` questions (capped at 25 with clear UI warning if >25 selected), calling `POST /projects/${projectId}/questions/${q.id}/regenerate` **one at a time** with a shared `AbortController`.
  - Track `bulkRegenProgress: { completed: number; failed: Array<{ id: string; message: string }>; total: number } | null`.
  - Update each regenerated question in `questions` state **immediately** as it completes (so partial successes are never lost if item #4 fails or user cancels!).
- **Regeneration race & UX fixes (`useQuestionsBank.ts`):**
  - Guard `setIsRegenerating(false)` with `if (tweakAbortRef.current === controller) { tweakAbortRef.current = null; setIsRegenerating(false); }` (same for `bulkRegenAbortRef` / `setIsBulkRegenerating`).
  - Detect abort via `(err as { name?: string })?.name === 'AbortError'` (works for both `DOMException` and plain `Error`).
  - **Remember last-used engine:** initialize `tweakEngine` and `bulkRegenEngine` from a `lastUsedEngineRef` / `sessionStorage` key (default `'ollama:mistral:latest'`), **never** resetting back to Mistral 7B every time the drawer opens!
  - Include `gemini:gemini-flash-latest` alongside `ollama:mistral:latest`, `ollama:phi3:latest`, `gemini:gemini-flash-lite-latest`, `groq:llama-3.3-70b-versatile` (matching Generation Studio's 5 options).
  - Clear `bulkRegenError` when opening `BulkRegenerateModal`.
  - Add `maxLength={1000}` + live `{len}/1000` counter on both guidance textareas.
  - Disable Bloom buttons, Difficulty buttons, Engine `<select>`, and Guidance `<textarea>` while `isRegenerating` is `true`!
- **Null-topic sentinel:** Export constant `UNASSIGNED_TOPIC_LABEL = 'Curriculum Subject Area'` and use it identically in both `distinctTopics` and `filteredQuestions`!
- **`Bulk Accept` safety:** If `bulkSelectedIds.size === 0`, disable `"Bulk Accept"` (or show confirmation dialog explicitly stating `"Accept & lock all N filtered questions (including M flagged/rejected)?"` — **preferred: require explicit selection OR confirmation modal before accepting >1 question**).
- **`Edit Version` guards:** Disable `"Edit Version"` on `ACCEPTED` questions with explanatory tooltip (matching `"Regenerate"` lock, or require unlocking first), enforce `stem.trim().length >= 3` and non-empty MCQ option text matching `createQuestionVersionSchema`, disable Close/Cancel while `isSavingEdit`, and show `"Needs Revalidation"` badge (never green `"Corpus Verified"`) when `current_version.validation_runs` is empty!
- **Real `100% Grounded` / `Verified Citations Only`:** Replace hardcoded `"100% Grounded"` header badge in `ProjectQuestionsPage.tsx` with actual verified percentage (`PASS`/`REVIEW` count of `questions.length`). In `Verified Citations Only` filter, require `refs.length > 0` AND latest `GROUNDING` check `result !== 'FAIL'`.

## 6. Step-by-step implementation instructions

1. `useQuestionsBank.ts`:
   - Add `loadError` + `handleRetryLoad` instead of silently swallowing initial fetch failures.
   - Read optional `?runId=` search param from URL to pre-select batch filter (nice cross-link from `CockpitSidebar`).
   - Support cursor pagination / `"Load more"` if backend returns `meta.has_more`.
   - Avoid duplicate `GET /questions` inside `generationManager.subscribe` when initial run state on mount is already terminal.
   - Fix `UNASSIGNED_TOPIC_LABEL` in `distinctTopics` & `filteredQuestions`.
   - Prune `bulkSelectedIds` whenever `handleArchiveQuestion` removes an item or when filters change (or scope `Select All` strictly to visible `filteredQuestions`).
   - Fix `activeQuestion` so when `filteredQuestions.length === 0`, Inspector shows empty-filter message instead of an unfiltered question.
   - Use per-ID functional state updates for optimistic status rollback (no stale full-array snapshot races).
   - Add `AbortController` to `handleOpenVersionHistory` and `handleRevalidate`.
   - Implement `lastUsedEngineRef`, clear `bulkRegenError` on open, fix `finally` & `AbortError` guards, and replace single-call bulk regen with sequential per-question loop + `bulkRegenProgress`.
   - Catch `sessionStorage` quota errors cleanly when caching slimmed questions.
2. `RegenerateTweakDrawer.tsx` & `BulkRegenerateModal.tsx`:
   - Add `gemini:gemini-flash-latest` option (5 total matching Generation Studio).
   - Add `maxLength={1000}` + counter on guidance textarea; clearly note guidance steers focus within the active topic/source documents.
   - Disable all inputs/selects/buttons while `isRegenerating` (keeping ONLY `"Cancel Request"` clickable!).
   - In `BulkRegenerateModal`, add elapsed timer, live `i/N` progress bar, per-item failure list, and 25-item cap warning.
3. `EditQuestionVersionModal.tsx`:
   - Validate min stem length (`>= 3`), non-empty MCQ option texts, and exactly 1 correct MCQ option before submit; disable Close/Cancel while saving.
4. `QuestionFiltersSidebar.tsx`:
   - Update search placeholder to `"Search stems, answers, explanations..."` matching actual search fields (or extend client search to include `chunk_id`, `evidence_text`, and `original_filename` — **chosen: also include `evidence_text` and `original_filename` in search!**).
   - Add `"Clear Filters"` button when any filter is active.
5. `QuestionFeedList.tsx` & `QuestionFeedCard.tsx`:
   - Show exact selected count on `Bulk Accept` / disable when 0 selected (or confirm dialog); fix `Select All` checked check against `filteredQuestions`; make cards keyboard-focusable (`tabIndex={0}`, `Enter`/`Space` select).
6. `QuestionInspectorPane.tsx`:
   - Render overall `version.explanation` for MCQ items (not just subjective items!).
   - Show real origin label (`AI-Regenerated`, `Instructor Edited`, `AI-Generated`).
   - Show honest `"Needs Revalidation"` badge when latest version has no `validation_runs` (e.g., right after manual edit).
   - Display `ANSWER_KEY_VERIFICATION` check pill cleanly alongside existing check types.
   - Disable `Edit Version` when `status === 'ACCEPTED'` (with tooltip); add confirmation before `Archive`; disable status buttons that already match current status.
7. `ProjectQuestionsPage.tsx`:
   - Replace hardcoded `"100% Grounded"` badge with real computed verified/grounded count; render `loadError` banner with Retry when fetch fails; add responsive overflow safety below `lg` (`overflow-x-auto` / collapsible layout).

## 7. Edge cases, security constraints, and boundaries

- Keep `h-dvh` independent scrolling layout test passing (existing uncommitted test in `questions.test.tsx`).
- Keep unit test `initialQuestions` prop working smoothly without needing network mocks.
- Do NOT touch backend files or protected `docs/`.

## 8. Exact tests and verification commands

- Update/add tests in `apps/web/test/questions.test.tsx`:
  - Null-topic filter matches questions with `topic: null`.
  - `Bulk Accept` does not silently accept all unchecked questions without selection/confirmation.
  - `RegenerateTweakDrawer` enforces `maxLength={1000}`, disables inputs during `isRegenerating`, keeps `Cancel Request` enabled, and preserves chosen engine across reopen.
  - Cancel-then-retry race does NOT clear `isRegenerating` early when first aborted promise settles.
  - Sequential bulk regeneration updates succeeded items immediately and reports partial failures.
  - `QuestionInspectorPane` renders `version.explanation` on MCQs, displays `'AI-Regenerated'`, and shows `'Needs Revalidation'` when `validation_runs` is empty.
- Run:
  - `corepack pnpm --filter @groundq/web test`
  - `corepack pnpm --filter @groundq/web typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- All Question Bank & Regeneration controls match real backend contracts and handle errors/cancellations/partial failures cleanly.
- Zero hardcoded `"100% Grounded"`, zero silent mass acceptance, zero bulk-regen 10-min single-request timeouts.
- All web tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files modified, regeneration/cancel/bulk fixes, tests run and exact results.
