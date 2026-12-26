# TASK-09 — Frontend Topics Studio: Archive Fix, Real Badges & Multi-PDF Inference Selection

## 1. Task ID and title

`TASK-09` — Frontend Topics Studio: Archive Fix, Real Badges & Multi-PDF Inference Selection (`UI-TOP`)

## 2. Objective and expected outcome

Fix all Topics Studio defects: restore the Archive button on the currently selected subtopic, replace fake `"Coverage 98%"` and `"User defined"` badges with real `source` and `confidence_avg` data, make parent modules clickable for evidence inspection, add proper `isLoading`/`isCreatingTopic`/`isLoadingEvidence` (+ `AbortController`) states, keep the Edit Topic modal open with inline error on `PATCH` failure, prevent stale/archived inspector data, and allow selecting specific PDFs (`resource_ids`) when inferring topics.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-04`, `TASK-07`.
- **Parallel-safe:** Yes (with `TASK-06`, `TASK-11`).

## 4. Exact files to inspect and modify

- **Modify:** `apps/web/src/features/topics/TopicHierarchyTree.tsx`
- **Modify:** `apps/web/src/features/topics/TopicEvidenceInspector.tsx`
- **Modify:** `apps/web/src/features/topics/AddTopicDrawer.tsx`
- **Modify:** `apps/web/src/features/topics/useProjectTopics.ts`
- **Modify:** `apps/web/src/app/pages/ProjectTopicsPage.tsx`
- **Modify:** `apps/web/test/topics.test.tsx`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Real badges (no fabrications):**
  - Subtopic source badge checks `sub.source === 'INFERRED'` (`'AI Inferred'` vs `'User Defined'`), **never** `confidence_avg != null`.
  - Module coverage & subtopic confidence display `Math.round(confidence_avg * 100)%` ONLY when `typeof confidence_avg === 'number'`, otherwise show `'Unscored'` / omit fake `%`.
  - `TopicEvidenceInspector.tsx`: label chunk ID as `Chunk #${chunk.chunk_index} (${chunk.chunk_id.slice(0, 8)})`, **never** `sha256:`; remove hardcoded `"100% Locked"` / `"0 Detected / Zero drift"` claims when 0 chunks exist.
- **Selected subtopic Archive fix:** Keep `<button aria-label="Archive ...">` **always visible** alongside the `→` active indicator in `TopicHierarchyTree.tsx`!
- **Multi-PDF `resource_ids` inference:** Load project's active non-PYQ `READY` resources in `useProjectTopics`, pass optional selectable resource list into `InferenceEngineModal` (or compact selector panel above confirm) so users can infer from all PDFs or a selected subset (`resource_ids`). Gate `"Infer Topics"` strictly on non-PYQ `READY` count > 0.
- **Fallback banner:** If navigated from Resources with `location.state?.fallbackWarning` (or `is_fallback: true` on topics page infer), display a dismissible warning banner explaining extractive fallback was used.

## 6. Step-by-step implementation instructions

1. `useProjectTopics.ts`:
   - Add `isLoading`, `isCreatingTopic`, `isLoadingEvidence`, `loadError`, `archivingTopicId` states.
   - Fetch resources with `limit=100` (cursor loop) and count non-PYQ `READY` resources for `'zero'` mode gating.
   - Reset `selectedSubtopic`, `evidenceList`, `collapsedModuleIds`, `searchFilter` on `projectId` change.
   - Add `AbortController` to `loadEvidence` so switching topics rapidly never displays stale chunks from an earlier request.
   - Support selecting **parent modules** (not just subtopics) in `selectedTopic` / evidence inspection.
   - Fix `handleRenameTopic` to **rethrow** errors after toast so `TopicHierarchyTree` keeps the Edit modal open with inline error, and update `selectedSubtopic.moduleName` when its parent module is renamed.
   - After `handleArchiveTopic`, clear `selectedSubtopic`/`evidenceList` if the archived topic or its parent was selected, and flip `viewMode` to `'empty'` when remaining modules === 0.
   - After `handleInferTopics`, clear/refresh `selectedSubtopic` from newly loaded modules (never keep an archived pre-inference topic selected!) and forward optional `resource_ids`.
   - When adding a topic in `'zero'` mode, keep the zero-resources alert visible instead of hiding it.
   - Keep `fallbackWarning` notice visible when `is_fallback === true`.
2. `TopicHierarchyTree.tsx`:
   - Fix Archive button visibility on selected subtopics (render Archive button + `→` side by side).
   - Add confirmation step/modal before archiving a parent module that has active child subtopics (explaining cascade archive).
   - Make module header title & subtopic rows keyboard-accessible (`role="button"`, `tabIndex={0}`, `Enter`/`Space` handler).
   - Fix Edit Topic Modal: inline `editError`, `maxLength={255}` on name, `maxLength={1000}` on description, disable Close/Cancel while saving.
   - Fix unconditional `"..."` ellipsis on short subtopic descriptions (truncate only if `description.length > 35`).
   - Update search placeholder to `"Filter topics by name or description..."` and display empty-filter message when search matches 0 items.
   - Fix subtopic numbering to respect `sort_order` consistently.
   - Fix real `source` and `confidence_avg` rendering.
3. `AddTopicDrawer.tsx`:
   - Add `isSaving` prop disabling Close/Cancel/`Save Topic & Lock` during submit (prevents double-submit duplicates).
   - Add `maxLength={255}` on title, `maxLength={1000}` on description.
   - Unmount / return `null` when `!isOpen` instead of keeping hidden dialog in DOM.
4. `TopicEvidenceInspector.tsx`:
   - Add loading spinner state while `isLoadingEvidence` is true.
   - Replace `sha256:` label with honest chunk ID label; remove hardcoded `"100% Locked"` / `"Zero drift"` when empty.
5. `ProjectTopicsPage.tsx`:
   - Render skeleton/loading state while `isLoading` is true (eliminate empty-tree flash).
   - Render `loadError` banner with Retry on `404`/`500`.
   - Disable `"Infer Topics"` when `readyStudyResourceCount === 0` (non-PYQ).
   - Label Sort toggle honestly as `"Sort A–Z (View only)"` or call `POST /topics/reorder` cleanly when toggled (keep view-only label if not mutating DB order!).
   - Display dismissible fallback warning banner when `fallbackWarning` is set.

## 7. Edge cases, security constraints, and boundaries

- Do NOT modify backend files or protected `docs/`.
- Maintain strict 2-level hierarchy (`Module → Subtopic`) in `AddTopicDrawer` parent dropdown.
- Use existing `Modal` and `Icon` primitives.

## 8. Exact tests and verification commands

- Update/add tests in `apps/web/test/topics.test.tsx`:
  - Archive button remains clickable on the currently selected subtopic.
  - AI-inferred subtopic with `confidence_avg: null` renders `'AI Inferred'` (never `'User defined'`) and omits fake `'98%'`.
  - Clicking a parent module loads its evidence chunks.
  - Edit Topic modal stays open and displays inline error when `PATCH` rejects.
  - `AddTopicDrawer` disables submit while `isSaving` is true and unmounts when closed.
  - `"Infer Topics"` is disabled when only PYQ resources are `READY`.
- Run:
  - `corepack pnpm --filter @groundq/web test`
  - `corepack pnpm --filter @groundq/web typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- Selected subtopics can be archived cleanly; parent modules show evidence.
- Zero fake `98%`, `User defined`, or `sha256:` labels remain.
- All web tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files modified, controls fixed, tests run and exact results.
