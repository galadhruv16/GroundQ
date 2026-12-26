# TASK-08 — Frontend Resources Studio: Multi-File Upload, Real SHA-256 & Live Failure Status

## 1. Task ID and title

`TASK-08` — Frontend Resources Studio: Multi-File Upload, Real SHA-256 & Live Failure Status (`UI-RES`)

## 2. Objective and expected outcome

Upgrade the Resources Studio for real multi-PDF courses and fix every confirmed bug: multi-file upload staging & sequential upload queue with abort-on-close, `"Process all staged"` batch action, real WebCrypto SHA-256 checksums, explicit `UPLOADING` rows (no blank row / infinite poll), live `/status` polling for newly `FAILED` resources (making `ScannedDocumentAlert` and real errors appear immediately), cursor pagination beyond 20 resources, non-PYQ `Infer Topics` gating, fallback navigation to `/topics`, live `ResourceInspectorDrawer`, nested-Escape fix, and PYQ cache/concurrency fixes.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-02`, `TASK-07`.
- **Parallel-safe:** Yes (with `TASK-04`, `TASK-05`, `TASK-10`, `TASK-12`).

## 4. Exact files to inspect and modify

- **Modify:** `apps/web/src/features/resources/UploadResourceModal.tsx`
- **Modify:** `apps/web/src/features/resources/ResourcesTable.tsx`
- **Modify:** `apps/web/src/features/resources/ResourceInspectorDrawer.tsx`
- **Modify:** `apps/web/src/features/resources/ScannedDocumentAlert.tsx`
- **Modify:** `apps/web/src/features/resources/ResourceFiltersBar.tsx`
- **Modify:** `apps/web/src/features/resources/useProjectResources.ts`
- **Modify:** `apps/web/src/app/pages/ProjectResourcesPage.tsx`
- **Modify:** `apps/web/test/resources.test.tsx`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Multi-file upload:** Accept `multiple` on `<input type="file" accept=".pdf,.docx,.pptx">`; reject `file.size === 0` with clear message; reset `e.target.value = ''` after selection so re-picking the same file fires `onChange`; do NOT silently override user's radio selection on `.pptx` (only suggest default when file is added). Upload queued files sequentially with `AbortController` so closing/cancelling aborts the active transfer cleanly (and disable Close/Cancel or show `"Cancel Upload"` while active).
- **Real SHA-256:** Compute hex digest via `crypto.subtle.digest('SHA-256', await file.arrayBuffer())` when `crypto?.subtle` exists (gracefully omit if unavailable in insecure/test env) and pass `checksum_sha256` to finalize. In `ResourceInspectorDrawer`, show `"Not computed"` and disable `Copy Checksum` when `checksum_sha256` is absent — **never substitute or copy the resource UUID**.
- **Live `FAILED` polling:** Inside `fetchProcessingDetails`, fetch `/status` for any resource whose status is `'PROCESSING'` **OR** `'FAILED'` without a cached `failure_reason` (or that transitioned into `'FAILED'` since the prior poll). Use case-insensitive `/scanned|ocr|no extractable text/i` matching in `scannedFailedResource`, and store dismissed banner IDs in a `Set<string>` so a new scanned PDF still triggers the alert.
- **No blank `UPLOADING` rows & no infinite polling:** Render explicit `UPLOADING` badge + `Archive` button in `ResourcesTable`; exclude stale `UPLOADING` rows (older than 2 min) from `hasActiveProcessing` infinite 2.5s polling.
- **Non-PYQ gating & fallback navigation:** Show/enable `"Infer Topics"` only when at least one non-PYQ resource has `status === 'READY'`. When `POST /topics/infer` returns `is_fallback: true`, invalidate cached `topics` and **still navigate to `/app/projects/${projectId}/topics`** (passing `{ state: { fallbackWarning: ... } }` or toast).
- **PYQ fixes:** Default `bypass_cache: false` (add explicit `"Re-analyze"` button with `bypass_cache: true` inside `PyqBlueprintModal` or pass flag); lock all PYQ Analyze buttons while one runs (`analyzingPyqResourceId !== null`); let user pick provider or clearly display active provider.

## 6. Step-by-step implementation instructions

1. `useProjectResources.ts`:
   - Fetch resources with `limit=100` + cursor loop/`loadMore` so >20 PDFs are visible.
   - Surface non-auth load errors (display error state/toast instead of silently swallowing).
   - Store `selectedDrawerResourceId: string | null` and derive `selectedDrawerResource` via `useMemo` from `resources` so polling updates an open drawer live.
   - Fix `formatStageLabel` to cover `QUEUED`, `DOWNLOADING_FILE`, `EXTRACTING_TEXT`, `CHUNKING`, `EMBEDDING_PREFLIGHT`, `EMBEDDING`, `PERSISTING_CHUNKS`, `COMPLETED`, `FAILED` with accurate sequential stage numbers.
   - Track per-row busy IDs (`processingResourceIds`, `archivingResourceIds`) to prevent double-click `409` races.
   - Add `handleProcessAllStaged()` sequentially calling `POST .../process` on all `READY_TO_PROCESS` resources with toast progress.
   - Reset project-scoped state (`selectedDrawerResourceId`, `dismissedBannerIds`, `activePyqPattern`, `searchTerm`, etc.) when `projectId` changes.
   - Upgrade staging/upload queue to multiple files, `file.size > 0` check, WebCrypto SHA-256, `AbortController`, and sequential `upload-init` → `PUT` signed URL → finalize.
   - Fix live `FAILED` `/status` fetch, case-insensitive `scannedFailedResource`, `Set<string>` dismissed banners, and `is_fallback` navigation to `/topics`.
2. `UploadResourceModal.tsx`:
   - Enable `multiple`, clear `e.target.value = ''`, show queued file list with per-file icon (PDF/DOCX/PPTX, not hardcoded PDF), drag-over visual state, remove button disabled during active upload, clear `"Upload N files"` button label (replacing `"Confirm & Staging"`), honest checksum note.
3. `ResourcesTable.tsx`:
   - Render `UPLOADING` status + Archive action; drive processing bar width from real `metadata.progress_percent` (remove hardcoded `w-[65%]`); make rows keyboard-accessible (`tabIndex={0}` / Enter or `View details` button on every status including `READY_TO_PROCESS` & `PROCESSING`); disable action buttons while row is busy; replace `"Delete staged resource"` / trash icon with `"Archive"` / archive icon + confirmation modal or inline confirm before archiving.
4. `ResourceInspectorDrawer.tsx`:
   - Disable `Copy Checksum` / show `"Not computed"` when `checksum_sha256` missing; show `'—'` instead of fabricated `240` for missing `avg_token_length`; disable `Reprocess Chunks` when `PROCESSING` or `UPLOADING`; suspend drawer `Escape` listener while `PyqBlueprintModal` is open; add `backdrop` click close.
5. `ResourceFiltersBar.tsx`:
   - Wire global `/` keydown shortcut to focus the search input (ignoring when typing inside inputs/textareas), add `UPLOADING` to status `<select>`, show empty-filter message + Clear Filters button when filtered list is empty.
6. `ProjectResourcesPage.tsx`:
   - Add `"Process All Staged (N)"` button when staged count > 1; gate `"Infer Topics"` on non-PYQ `READY` count; add loading indicator on `Refresh resources`; render explicit error state when project fails to load (`404`/`500`).

## 7. Edge cases, security constraints, and boundaries

- Keep direct browser-to-Supabase Storage signed URL upload (`method: 'PUT'` or `'POST'` per API response, preferring `signedUpload.url` with `PUT` matching `TASK-02`).
- Never call Ollama, Gemini, or Groq directly from browser.
- Do NOT touch backend files or protected `docs/`.

## 8. Exact tests and verification commands

- Update/add tests in `apps/web/test/resources.test.tsx`:
  - Multiple files can be staged, 0-byte files are rejected, and re-selecting the same file works.
  - `UPLOADING` row renders explicit status & Archive action.
  - Transitioning a resource to `FAILED` with scanned PDF error fetches `/status` and displays `ScannedDocumentAlert`.
  - `"Infer Topics"` stays hidden/disabled when only `PYQ` resources are `READY`.
  - `ResourceInspectorDrawer` shows `"Not computed"` (never UUID) when `checksum_sha256` is null and `'—'` (never `240`) when `avg_token_length` is missing.
  - `/` focuses the resource search input.
- Run:
  - `corepack pnpm --filter @groundq/web test`
  - `corepack pnpm --filter @groundq/web typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- Zero fabricated `240` token lengths, fake UUID checksums, or `w-[65%]` progress bars.
- Multi-PDF upload and `"Process All Staged"` work smoothly with clear per-file status and live errors.
- All web tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files modified, multi-file & polling improvements, tests run and exact results.
