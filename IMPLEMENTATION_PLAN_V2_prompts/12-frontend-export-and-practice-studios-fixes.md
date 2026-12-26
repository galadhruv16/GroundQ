# TASK-12 — Frontend Export Studio & Practice Studio Fixes

## 1. Task ID and title

`TASK-12` — Frontend Export Studio & Practice Studio Fixes (`UI-EXP`, `UI-PRAC`)

## 2. Objective and expected outcome

Make Export Studio's printed PDFs, Word `.doc`, IMS QTI 1.2 XML, and JSON exports faithfully honor every configured UI option (margins, font size, grid layout, candidate box, Booklet A/B labels, rubrics, option explanations, real marks), and fix Practice Studio's broken Short/Long Answer written flow, post-mock review feedback, Mock Exam integrity lock, global `Enter` key hijacking, timer persistence, stale `sessionStorage` counts, and calculator ergonomics.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-07`.
- **Parallel-safe:** Yes (with `TASK-04`, `TASK-05`, `TASK-08`, `TASK-10`).

## 4. Exact files to inspect and modify

- **Modify:** `apps/web/src/features/export/export-serializers.ts`
- **Modify:** `apps/web/src/features/export/ExamPaperPreview.tsx`
- **Modify:** `apps/web/src/features/export/AnswerKeyPreview.tsx`
- **Modify:** `apps/web/src/features/export/ExportConfigSidebar.tsx`
- **Modify:** `apps/web/src/features/export/useExportStudio.ts`
- **Modify:** `apps/web/src/app/pages/ProjectExportStudioPage.tsx`
- **Modify:** `apps/web/src/features/practice/PracticeQuestionCard.tsx`
- **Modify:** `apps/web/src/features/practice/PracticeQuestionMatrix.tsx`
- **Modify:** `apps/web/src/features/practice/PracticeScorecardView.tsx`
- **Modify:** `apps/web/src/features/practice/ScientificCalculatorModal.tsx`
- **Modify:** `apps/web/src/features/practice/usePracticeSession.ts`
- **Modify:** `apps/web/src/features/practice/practice-utils.ts`
- **Modify:** `apps/web/src/app/pages/ProjectPracticeStudioPage.tsx`
- **Modify:** `apps/web/test/export.test.tsx`, `apps/web/test/export-serializers.test.ts`, `apps/web/test/practice.test.tsx`, `apps/web/test/practice-utils.test.ts`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Export Studio parity:**
  - `buildWordHtml()` must accept and honor `fontSize` (`10pt`/`11pt`/`12pt`), `gridFormat` (`single`/`two-col`/`ruled` — CSS table/column layout + ruled answer lines for subjective questions), `printMargin` (`@page` CSS + body padding), and `renderCandidateBox` (student name/ID/signature HTML table).
  - Word Answer Key export must include `correctOpt.explanation` AND `rubric_criteria` list (when present).
  - `ExamPaperPreview.tsx` & `AnswerKeyPreview.tsx`: inject dynamic `<style media="print">@page { margin: ...; }</style>`, remove `print:p-0` stripping margins, add `print:overflow-visible` on `ProjectExportStudioPage` root, and render clear `EXAM BOOKLET B (SHUFFLED)` / `EXAM BOOKLET A` banner on `AnswerKeyPreview`!
  - `buildQtiXml()`: set `maxvalue` and `<setvar>` score to actual item `marks` (not hardcoded `100`), emit `<itemfeedback>` for `explanation`/`model_answer`/`rubric_criteria`, and emit Bloom level in `<qtimetadata>`.
  - `buildAssessmentJson()`: include `rubricCriteria`, per-option `explanation`, `versionNumber`, and layout metadata.
  - Honest labels: never fabricate `page_number ?? 1` (omit page number if null), never print `"SHA-256: <projectId>"` (label `"Document ID: <short-id>"`), replace hardcoded `"100% Grounded"` with actual grounded-item ratio, replace hardcoded `'Oct 24, 2026'` default `examDate` with formatted current date (`new Date().toLocaleDateString(...)`), disable all export buttons when `includedQuestions.length === 0`.
  - `Reset to Accepted`: if 0 questions are `ACCEPTED`, select none and show toast/notice (do NOT select `REJECTED` questions!).
  - `Reset Layout`: reset all 14 configurable fields to defaults.
- **Practice Studio fixes:**
  - Short/Long Answer questions: replace collapsed `<details>` `"Student Scratchpad"` with a prominent, always-visible `"Your Written Answer"` `<textarea>` (keeping optional scratchpad only for MCQs).
  - `PracticeQuestionMatrix.tsx`: accept `freeResponseAnswers: Record<string, string>` and mark subjective items as answered (blue) when `freeResponseAnswers[q.id]?.trim().length > 0`.
  - `handleClearResponse`: clear `freeResponseAnswers[q.id]` in addition to `selectedAnswers[q.id]` and `verifiedIds`.
  - `PracticeScorecardView.tsx`: accept `freeResponseAnswers` and render each subjective question's submitted text alongside `model_answer` AND `rubric_criteria` for honest self-review.
  - `"Review in Practice Studio"`: when entering review mode from Scorecard, populate `verifiedIds` with **every** answered question ID so feedback/rationales render immediately!
  - **Mock Exam integrity lock:** Disable switching from `'mock'` → `'practice'` while exam is active and unsubmitted (or require explicit `"End mock exam & switch to Practice?"` confirmation).
  - Marks: compute per-question marks via `getDefaultMarks(qType)` (remove hardcoded `"4 Marks"`).
  - Practice feedback: render per-option distractor `explanation` on MCQs alongside overall rationale; omit fabricated `page_number ?? 1`.
  - Global `Enter` shortcut: ignore `Enter` when `e.target` is inside `button, a, summary, select, input, textarea, [role="button"]`.
  - Timer persistence: persist `timeRemaining` periodically (every 10s) and on `beforeunload`/`pagehide`.
  - Stale `sessionStorage` hygiene: intersect restored `flaggedIds`, `visitedIds`, `selectedAnswers`, `freeResponseAnswers`, `verifiedIds` with currently loaded `questionIds`.
  - `ScientificCalculatorModal.tsx`: add backspace (`⌫`), keyboard digit/operator/Enter/Escape input, and scientific buttons supported by parser (`^` plus safe `sin`/`cos`/`tan`/`log`/`ln`/`sqrt` in `practice-utils.ts` without `eval`/`Function`).
  - Surface `loadError` + Retry instead of swallowing initial fetch errors in both Export and Practice Studios (add `ToastBanner` to Export Studio).

## 6. Step-by-step implementation instructions

1. Update `export-serializers.ts` with full Word/QTI/JSON parity and honest metadata.
2. Update `useExportStudio.ts` (`loadError`, full `Reset Layout`, safe `Reset to Accepted`, dynamic default `examDate`, `hasEditedCourseCodeRef` guard so async fetch never clobbers edits, layout options passed into `buildWordHtml`, toast support).
3. Update `ExportConfigSidebar.tsx` (draft string state on Marks `<input>`, disabled hint when 0 accepted).
4. Update `ExamPaperPreview.tsx`, `AnswerKeyPreview.tsx`, and `ProjectExportStudioPage.tsx` (`@page` print margins, `print:overflow-visible`, Booklet A/B label on Answer Key, disable exports when 0 selected, honest Document ID & grounding %, zoom container sizing without clipping).
5. Update `usePracticeSession.ts` (`loadError`, clear `freeResponseAnswers`, `verifiedIds` on Review, Mock mode switch guard, `Enter` target filter, 10s + `beforeunload` timer save, intersect restored IDs with active questions).
6. Update `PracticeQuestionCard.tsx`, `PracticeQuestionMatrix.tsx`, `PracticeScorecardView.tsx`, and `ProjectPracticeStudioPage.tsx` per Section 5.
7. Update `practice-utils.ts` and `ScientificCalculatorModal.tsx` (backspace, keyboard support, safe trig/log functions — never `eval` or `new Function`).

## 7. Edge cases, security constraints, and boundaries

- Practice state remains strictly client-side (`sessionStorage` via user-scoped `session-store`); NEVER persist student exam submissions or analytics to backend (per V1 PRD).
- Never use `eval` or `new Function` in calculator parser.
- Do NOT touch backend files or protected `docs/`.

## 8. Exact tests and verification commands

- Update/add tests in:
  - `apps/web/test/export-serializers.test.ts` (Word includes `fontSize`, `two-col`, `ruled`, candidate box, rubric criteria, option explanation; QTI uses exact `marks` & metadata; Booklet B label).
  - `apps/web/test/export.test.tsx` (0-question disables exports, `Reset to Accepted` handles 0 accepted safely, `Reset Layout` resets all fields, honest Document ID label).
  - `apps/web/test/practice-utils.test.ts` (calculator `sin`/`cos`/`log`/`^` safe evaluation, invalid input handling).
  - `apps/web/test/practice.test.tsx` (written answer textarea visible & counted in Matrix, `Clear Response` clears written answer, Scorecard displays `rubric_criteria`, `Review in Practice` shows feedback immediately, `Enter` ignored on focused button, Mock switch locked/confirmed).
- Run:
  - `corepack pnpm --filter @groundq/web test`
  - `corepack pnpm --filter @groundq/web typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- Export Studio Word/Print/QTI/JSON faithfully match configured UI options.
- Practice Studio written questions, review feedback, Mock lock, keyboard nav, and timer persistence work cleanly end-to-end.
- All web tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files modified, export/practice parity fixes, tests run and exact results.
