# TASK-07 — Fix Export Studio Numbering, Variant B Shuffle & Practice Subjective Scoring

## 1. Task ID and title

`TASK-07` — Fix Export Studio Numbering, Variant B Shuffle & Practice Subjective Scoring (`REV-011`, `REV-016`, `REV-018`)

## 2. Objective and expected outcome

Guarantee identical question numbering (`Q1..Qn`) between Student Paper and Instructor Answer Key across Preview, Word `.doc`, QTI 1.2 XML, and JSON; implement real deterministic LCG MCQ option shuffling when Variant B is enabled; remove hardcoded `ABET ACCREDITED`, `SEMESTER I`, and `Page 1 of 1` strings in `ExamPaperPreview`; and fix Practice Studio so subjective `freeResponseAnswers` count toward progress and are separated from auto-graded MCQ scoring.

## 3. Prerequisites and dependency order

- **Prerequisites:** None.
- **Parallel-safe:** Yes (independent of `TASK-01`, `TASK-02`, `TASK-03`).

## 4. Exact files to inspect and create/modify

- **Modify:** `apps/web/src/features/export/export-serializers.ts`
- **Modify:** `apps/web/src/features/export/useExportStudio.ts`
- **Modify:** `apps/web/src/features/export/AnswerKeyPreview.tsx`
- **Modify:** `apps/web/src/features/export/ExamPaperPreview.tsx`
- **Modify:** `apps/web/src/features/practice/practice-utils.ts`
- **Modify:** `apps/web/src/features/practice/usePracticeSession.ts`
- **Modify:** `apps/web/src/features/practice/PracticeScorecardView.tsx`
- **Modify:** `apps/web/test/export-serializers.test.ts`, `apps/web/test/export.test.tsx`, `apps/web/test/practice-utils.test.ts`, `apps/web/test/practice.test.tsx`

## 5. Existing symbols, contracts, and final design decisions

- **Unified Export ordering (`export-serializers.ts` + `useExportStudio.ts`):**
  - Derive `orderedQuestions = [...sections.sectionA, ...sections.sectionB]`.
  - Pass `orderedQuestions` to `AnswerKeyPreview`, `buildWordHtml` (answer-key mode), `buildQtiXml`, and `buildAssessmentJson` so `Q1..Qn` match Student Paper strictly even when raw DB items interleave MCQs and subjective questions.
- **Deterministic Variant B MCQ option shuffle (`export-serializers.ts` + `useExportStudio.ts`):**
  - Add a deterministic LCG helper `shuffleVariantBOptions(options, seedString)` using the question ID as seed.
  - When `shuffleVariantB === true`, both reverse question ordering AND shuffle each MCQ's `question_options` identically inside `useExportStudio` BEFORE building `sections` and `orderedQuestions`, so Student Paper, Answer Key, Word `.doc`, QTI, and JSON all show the exact same shuffled option order and correct letter.
- **ExamPaperPreview label cleanup (`ExamPaperPreview.tsx`):**
  - Remove hardcoded `"ABET ACCREDITED • "` (display `"EXAM BOOKLET ${shuffleVariantB ? 'B' : 'A'}"`).
  - Remove hardcoded `"SEMESTER I "` (display `${examDate.toUpperCase()} • TIME ALLOWED: ...`).
  - Remove hardcoded `" • Page 1 of 1"` from the footer (display `${courseCode} — ${assessmentTitle}`).
- **Practice Studio subjective handling (`practice-utils.ts` + `usePracticeSession.ts` + `PracticeScorecardView.tsx`):**
  - In `usePracticeSession.ts`, count a question as answered if either `Boolean(selectedAnswers[q.id])` OR `Boolean(freeResponseAnswers[q.id]?.trim())`.
  - In `evaluatePracticeAttempt`, distinguish auto-gradable items (`normalizeQuestionOptions(q).length > 0`) from subjective items (0 options):
    - Calculate `correctCount`, `earnedMarks`, `totalMarks`, and `percent` strictly over auto-gradable MCQ items.
    - Track and return `pendingSelfReviewCount` (number of subjective items excluded from auto-grading) and `autoGradableCount`.
    - When `autoGradableCount === 0`, set `gradeLabel = 'Pending Self-Review'`.
  - Render a clean note in `PracticeScorecardView.tsx` when `evaluation.pendingSelfReviewCount > 0` showing how many written responses require self-review against the model answer/rubric.

## 6. Step-by-step implementation instructions

1. Add `shuffleVariantBOptions` in `apps/web/src/features/export/export-serializers.ts` and ensure `buildWordHtml` answer-key mode iterates `[...sections.sectionA, ...sections.sectionB]`.
2. Update `apps/web/src/features/export/useExportStudio.ts` to apply deterministic LCG option shuffling when `shuffleVariantB` is true, and expose `orderedQuestions = [...sections.sectionA, ...sections.sectionB]` for Answer Key preview and QTI/JSON serializers.
3. Update `apps/web/src/features/export/AnswerKeyPreview.tsx` to render `orderedQuestions` (update prop usage in `ProjectExportStudioPage.tsx` ONLY if prop name changes — even cleaner, pass `studio.orderedQuestions` to existing `includedQuestions` prop in `AnswerKeyPreview` or update the one call site).
4. Clean up hardcoded `ABET ACCREDITED`, `SEMESTER I`, and `Page 1 of 1` strings in `ExamPaperPreview.tsx`.
5. Update `evaluatePracticeAttempt` in `apps/web/src/features/practice/practice-utils.ts`, `answeredCount` in `usePracticeSession.ts`, and render `pendingSelfReviewCount` in `PracticeScorecardView.tsx`.
6. Update and add tests in `export-serializers.test.ts`, `export.test.tsx`, `practice-utils.test.ts`, and `practice.test.tsx` covering:
   - Interleaved `[ShortAnswer, MCQ, ShortAnswer, MCQ]` paper produces identical `Q1..Q4` order in Paper and Answer Key.
   - Variant B deterministically shuffles MCQ options and keeps Answer Key letter pointing to the exact same `is_correct` option text.
   - `ExamPaperPreview` contains no `ABET ACCREDITED` or `Page 1 of 1`.
   - Mixed MCQ + Short Answer practice session counts non-empty `freeResponseAnswers` in `answeredCount` and does not penalize `percent` for subjective items.

## 7. Edge cases, security constraints, and boundaries

- Keep Practice Studio strictly client-side (zero backend submission persistence).
- Escape all HTML/XML entities cleanly in Word `.doc` and QTI 1.2 outputs.
- Do not touch `apps/api/` or `docs/`.

## 8. Exact tests and verification commands

Run from `D:\QuestionGeneration`:

- `corepack pnpm --filter @groundq/web test`
- `corepack pnpm --filter @groundq/web typecheck`
- `corepack pnpm --filter @groundq/web build`
- `corepack pnpm lint`

## 9. Acceptance criteria

- Mixed papers yield identical `Q1..Qn` mapping across Student Paper and Answer Key in Preview, Word `.doc`, QTI, and JSON.
- Variant B shuffles MCQ option order deterministically while preserving correct Answer Key letters.
- Hardcoded `ABET ACCREDITED`, `SEMESTER I`, and `Page 1 of 1` labels are removed.
- Practice Studio counts written answers in progress and excludes subjective questions from auto-graded MCQ percentage.
- All web tests, typecheck, build, and lint pass with exit code `0`.

## 10. Required completion note

Append a `TASK-07` section to `IMPLEMENTATION_REPORT.md` with files modified, behavior implemented, commands/results, and any deviations or blockers.
