# TASK-04 — Fix PYQ Frontend Wiring, Ollama Defaults & Upload Contracts

## 1. Task ID and title

`TASK-04` — Fix PYQ Frontend Wiring, Ollama Defaults & Upload Contracts (`REV-002`, `REV-004`, `REV-007`, `REV-012`)

## 2. Objective and expected outcome

Align upload contracts and UI strictly with supported digital formats (PDF, DOCX, PPTX), remove dead Vision OCR/image badges, fix frontend AI provider defaults (`ollama` / `mistral:latest` instead of `gemini` / uninstalled `qwen2.5:7b`), surface topic-inference and PYQ `is_fallback` warnings, pass selected provider/model to `analyze-pyq`, and map PYQ `topic_distribution` into Generation Studio without phantom subtopic weights.

## 3. Prerequisites and dependency order

- **Prerequisites:** `TASK-02` (PYQ `is_fallback`/`bypass_cache` contract) and `TASK-03` (PYQ-free idempotent topic inference) must be completed first.
- **Parallel-safe:** No (touches shared frontend files and `@groundq/contracts`).

## 4. Exact files to inspect and create/modify

- **Modify:** `packages/contracts/src/resources/index.ts`
- **Modify:** `packages/contracts/test/contracts.test.ts` (update only if any test asserts removed `.doc`/`.ppt`/image extensions)
- **Modify:** `apps/web/src/types/domain.ts`
- **Modify:** `apps/web/src/features/resources/UploadResourceModal.tsx`
- **Modify:** `apps/web/src/features/resources/ResourcesTable.tsx`
- **Modify:** `apps/web/src/features/resources/useProjectResources.ts`
- **Modify:** `apps/web/src/features/topics/useProjectTopics.ts`
- **Modify:** `apps/web/src/features/generation/useGenerationStudio.ts`
- **Modify:** `apps/web/test/resources.test.tsx`, `apps/web/test/topics.test.tsx`, `apps/web/test/generation.test.tsx` (add/update assertions)

## 5. Existing symbols, contracts, and final design decisions

- **Supported upload formats:** Strictly `['pdf', 'docx', 'pptx']` and their 3 OOXML/PDF MIME types across `packages/contracts/src/resources/index.ts`, `UploadResourceModal.tsx` (`accept=".pdf,.docx,.pptx"`), and `useProjectResources.ts` (`ACCEPTED_EXTENSIONS`).
- **Dead OCR badges:** Remove `isImage` / `isVisionOcr` / `VISION OCR` / `IMAGE` badge branches from `ResourcesTable.tsx`.
- **Local-first Ollama defaults (`apps/web/src/types/domain.ts`):**
  - Order `INFERENCE_ENGINE_OPTIONS` with `ollama` FIRST using model `'mistral:latest'` (label `"Local Ollama (Mistral 7B)"`), followed by `gemini` (`'gemini-flash-lite-latest'`) and `groq` (`'llama-3.3-70b-versatile'`).
  - Initialize `inferProvider` to `'ollama'` in both `useProjectResources.ts` and `useProjectTopics.ts`.
- **Fallback transparency:**
  - In `handleStartTopicInference` (both `useProjectResources.ts` and `useProjectTopics.ts`), read `{ data: { is_fallback, fallback_reason, model_used } }` and show a warning toast/notice when `is_fallback === true` (e.g., `"Topic extraction used heuristic fallback (${fallback_reason || 'model unavailable'})."`).
- **PYQ analysis request & blueprint mapping:**
  - In `useProjectResources.ts` `handleAnalyzePyq`, send `{ provider: inferProvider, model: engine.model, bypass_cache: true }` in the POST JSON body; surface `is_fallback` inside `PyqBlueprintModal` (or toast if modal file is not modified).
  - In `useGenerationStudio.ts`:
    - In `applyPyqPattern`, match keys of `pattern.topic_distribution` case-insensitively (substring/normalized token overlap) against loaded project `topics` (modules and subtopics). If at least 1 topic matches, normalize matched weights to sum to 100 and update `topicWeights` and `selectedTopicIds`. If none match, preserve existing `topicWeights`/`selectedTopicIds` and notify the user.
    - Fix `buildActiveTopicMap()` so it does NOT assign a phantom `25` weight to selected subtopics when the user only weighted parent modules: if a module is checked and its subtopics are checked, allocate weight using the explicit `topicWeights[id]` value (`> 0`), or split the parent module's weight evenly across its selected subtopics (or send parent module weight only when subtopics have no explicit weights). Ensure total positive weights reflect user intent.

## 6. Step-by-step implementation instructions

1. Restrict `supportedFileExtensions`, `supportedMimeTypes`, and `uploadInitRequestSchema` regex/message in `packages/contracts/src/resources/index.ts` to `pdf`, `docx`, `pptx`. Rebuild `@groundq/contracts`.
2. Update `INFERENCE_ENGINE_OPTIONS` in `apps/web/src/types/domain.ts`: place `ollama` first with `model: 'mistral:latest'`.
3. Update `UploadResourceModal.tsx` and `useProjectResources.ts` to accept only `.pdf`, `.docx`, `.pptx` (no `.doc`, `.ppt`, images) and clean legacy `.doc`/`.ppt` wording.
4. Remove dead `isImage`/`isVisionOcr`/`VISION OCR`/`IMAGE` UI logic from `ResourcesTable.tsx`.
5. Update `useProjectResources.ts` and `useProjectTopics.ts`:
   - Default `inferProvider` to `'ollama'`.
   - Pass `{ provider, model, bypass_cache: true }` in `handleAnalyzePyq`.
   - Check `res?.data?.is_fallback` on topic inference and PYQ analysis and show an informative warning toast rather than silently navigating on fallback.
6. Update `useGenerationStudio.ts`:
   - Enhance `applyPyqPattern` to map `pattern.topic_distribution` onto matching project topics when available.
   - Fix `buildActiveTopicMap()` to eliminate the phantom `?? 25` fallback on subtopics.
7. Add/update unit & component tests in `contracts.test.ts`, `resources.test.tsx`, `topics.test.tsx`, and `generation.test.tsx`.

## 7. Edge cases, security constraints, and boundaries

- Do not add `lucide-react` or `shadcn/ui`; reuse existing `Icon` and Tailwind tokens.
- Keep `useProjectResources` upload flow using `storage_path` from `upload-init` (compatible with `TASK-01`).
- Do not touch backend files in `apps/api/` in this task.

## 8. Exact tests and verification commands

Run from `D:\QuestionGeneration`:

- `corepack pnpm --filter @groundq/contracts build`
- `corepack pnpm test`
- `corepack pnpm typecheck`
- `corepack pnpm build`
- `corepack pnpm lint`

## 9. Acceptance criteria

- `uploadInitRequestSchema` rejects `.doc`, `.ppt`, `.png`, `.jpg`, `.jpeg`, `.webp` and accepts `.pdf`, `.docx`, `.pptx`.
- `ResourcesTable.tsx` contains zero `VISION OCR` / `isVisionOcr` references.
- `INFERENCE_ENGINE_OPTIONS` contains `'mistral:latest'` (zero `'qwen2.5:7b'` references), and `inferProvider` defaults to `'ollama'`.
- Topic inference and PYQ analysis surface `is_fallback` warnings cleanly.
- `buildActiveTopicMap()` never assigns phantom `25` weight to un-weighted subtopics.
- Full workspace tests, typecheck, build, and lint pass with exit code `0`.

## 10. Required completion note

Append a `TASK-04` section to `IMPLEMENTATION_REPORT.md` with files modified, behavior implemented, commands/results, and any deviations or blockers.
