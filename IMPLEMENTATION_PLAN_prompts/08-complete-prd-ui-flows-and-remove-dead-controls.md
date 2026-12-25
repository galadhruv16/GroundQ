# TASK-08 — Complete Missing PRD UI Flows & Remove Dead UI Controls

## 1. Task ID and title

`TASK-08` — Complete Missing PRD UI Flows & Remove Dead UI Controls (`REV-017`, `REV-018`)

## 2. Objective and expected outcome

Remove misleading/unwired controls (`AddTopicDrawer` unused Bloom & Source dropdowns, `QualityInvariantsSection` unwired `requireCitationAnchors` checkbox, `TopicTargetsSection` fake `?? 12` chunk count, misleading local-only processing "Cancel"), and wire the core PRD-promised UI flows whose backend endpoints already exist: Question Version History viewer, Question Archive action, Topic Rename/Edit, and Custom Preset Archive.

## 3. Prerequisites and dependency order

- **Prerequisites:** `TASK-03` (topic backend fixes) and `TASK-04` (frontend resource/topic/generation hooks updated) must be completed first.
- **Parallel-safe:** No (modifies frontend feature modules touched by `TASK-04`).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/web/src/features/topics/AddTopicDrawer.tsx`
- **Modify:** `apps/web/src/features/topics/TopicHierarchyTree.tsx`
- **Modify:** `apps/web/src/features/topics/useProjectTopics.ts`
- **Modify:** `apps/web/src/features/generation/QualityInvariantsSection.tsx`
- **Modify:** `apps/web/src/features/generation/TopicTargetsSection.tsx`
- **Modify:** `apps/web/src/features/generation/PresetArchetypeGrid.tsx`
- **Modify:** `apps/web/src/features/generation/useGenerationStudio.ts`
- **Modify:** `apps/web/src/features/resources/ResourcesTable.tsx`
- **Modify:** `apps/web/src/features/resources/useProjectResources.ts`
- **Create:** `apps/web/src/features/questions/QuestionVersionHistoryModal.tsx`
- **Modify:** `apps/web/src/features/questions/QuestionInspectorPane.tsx`
- **Modify:** `apps/web/src/features/questions/useQuestionsBank.ts`
- **Inspect / wire props:** `apps/web/src/app/pages/{ProjectTopicsPage,ProjectGenerationPage,ProjectResourcesPage,ProjectQuestionsPage}.tsx`
- **Modify:** `apps/web/test/{topics,generation,questions,resources}.test.tsx` (update/add tests)

## 5. Existing symbols, contracts, and final design decisions

- **Remove dead controls:**
  - `AddTopicDrawer.tsx`: remove unwired `Pedagogical Depth (Bloom's Taxonomy)` and `Primary Corroborating Source` `<select>` controls (and associated unused props/state if no longer needed).
  - `QualityInvariantsSection.tsx`: remove unwired `requireCitationAnchors` checkbox (citations are always persisted unconditionally).
  - `TopicTargetsSection.tsx`: replace `module.chunk_count ?? 12` with `module.chunk_count ?? 0`.
  - `ResourcesTable.tsx` / `useProjectResources.ts`: replace the misleading `"Cancel"` processing button (which only flipped local React state while the backend kept running) with a non-mutating `"Running..."` status indicator or `"Dismiss"` label that clearly does not pretend to stop the backend pipeline.
  - `PresetArchetypeGrid.tsx`: fix stale `"PRD §11 & §25"` text to `"Grounding Subordination Rule"`.
- **Add missing PRD-promised UI (backed by existing endpoints):**
  1. **Question Version History Modal (`QuestionVersionHistoryModal.tsx` + `QuestionInspectorPane.tsx`):**
     - Add a `"History"` button in `QuestionInspectorPane` header next to `"Edit Version"`.
     - Opening it fetches `GET /api/v1/projects/:projectId/questions/:questionId/versions` and renders each version (`version_number`, `origin`, `created_at`, `question_text`, `model_answer`, options summary) newest-first using existing `Modal` + `Icon` components.
  2. **Question Archive Action (`QuestionInspectorPane.tsx` + `useQuestionsBank.ts`):**
     - Add an `"Archive"` icon/button calling `PATCH /api/v1/projects/:projectId/questions/:questionId` with `{ archived_at: new Date().toISOString() }`, removing the question from the active list and showing a confirmation toast (with rollback on error).
  3. **Topic Rename / Edit (`TopicHierarchyTree.tsx` + `useProjectTopics.ts`):**
     - Add an `"Edit"` (`edit` icon) button on module and subtopic rows that opens a compact inline input or existing `Modal` allowing name/description updates saved via `PATCH /api/v1/projects/:projectId/topics/:topicId`.
  4. **Custom Preset Archive (`PresetArchetypeGrid.tsx` + `useGenerationStudio.ts`):**
     - Add a subtle `"Archive"` (`archive` icon) button on non-system preset cards calling `POST /api/v1/projects/:projectId/presets/:presetId/archive` and removing the preset from state with toast feedback.

## 6. Step-by-step implementation instructions

1. Clean dead controls in `AddTopicDrawer.tsx`, `QualityInvariantsSection.tsx`, `TopicTargetsSection.tsx`, `ResourcesTable.tsx`, and `PresetArchetypeGrid.tsx`; keep prop types aligned across pages and hooks.
2. Create `QuestionVersionHistoryModal.tsx` using `../../components/ui/Modal` and `../../app/components/ui` (`Icon`). Handle loading, error, and empty states cleanly.
3. Wire `handleOpenVersionHistory` and `handleArchiveQuestion` in `useQuestionsBank.ts`, render triggers in `QuestionInspectorPane.tsx`, and mount `QuestionVersionHistoryModal` in `ProjectQuestionsPage.tsx`.
4. Wire `handleRenameTopic` (`PATCH /topics/:topicId`) in `useProjectTopics.ts` and render edit button/modal in `TopicHierarchyTree.tsx`.
5. Wire `handleArchivePreset` (`POST /presets/:presetId/archive`) in `useGenerationStudio.ts` and render archive icon in `PresetArchetypeGrid.tsx`.
6. Update and add component tests covering:
   - Version History modal fetches and renders versions newest-first.
   - Archiving a question removes it from the list (with rollback on API error).
   - Renaming a topic calls `PATCH /topics/:id` and updates the tree.
   - Archiving a custom preset calls `POST /presets/:id/archive`.
   - Dead controls (`requireCitationAnchors`, `chunk_count ?? 12`) are absent.

## 7. Edge cases, security constraints, and boundaries

- Do not use `lucide-react` or `shadcn/ui`.
- Keep all modals accessible (`aria-modal`, `aria-labelledby`, Escape key dismissal via shared `Modal`).
- Never hard-delete topics, questions, or presets (archive-first invariant).
- Do not modify `apps/api/` or `docs/`.

## 8. Exact tests and verification commands

Run from `D:\QuestionGeneration`:

- `corepack pnpm --filter @groundq/web test`
- `corepack pnpm --filter @groundq/web typecheck`
- `corepack pnpm --filter @groundq/web build`
- `corepack pnpm lint`
- `corepack pnpm format:check`

## 9. Acceptance criteria

- Zero unwired controls remain in `AddTopicDrawer`, `QualityInvariantsSection`, or `ResourcesTable`.
- `TopicTargetsSection` shows `0` (not `12`) when `chunk_count` is undefined.
- Users can view immutable Question Version History, archive questions, rename topics, and archive custom presets.
- All web tests, typecheck, build, lint, and format checks pass with exit code `0`.

## 10. Required completion note

Append a `TASK-08` section to `IMPLEMENTATION_REPORT.md` with files created/modified, behavior implemented, commands/results, and any deviations or blockers.
