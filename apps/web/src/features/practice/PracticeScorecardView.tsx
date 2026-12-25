import { Icon } from '../../app/components/ui';
import type { QuestionItem } from '../../types/domain';
import {
  normalizeQuestionOptions,
  type PracticeEvaluation,
} from './practice-utils';

export interface PracticeScorecardViewProps {
  evaluation: PracticeEvaluation;
  mode: 'mock' | 'practice';
  onRetake: () => void;
  onReviewInPractice: () => void;
  questions: QuestionItem[];
  selectedAnswers: Record<string, string>;
}

export function PracticeScorecardView({
  evaluation,
  mode,
  onRetake,
  onReviewInPractice,
  questions,
  selectedAnswers,
}: PracticeScorecardViewProps) {
  return (
    <div className="w-full flex flex-col gap-6">
      {/* Scorecard Hero Banner */}
      <div className="w-full bg-white rounded-xl border border-[#e2e8f0] p-6 lg:p-8 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#065f46] border border-[#a7f3d0] font-mono text-xs font-semibold">
              Assessment Evaluation Complete
            </span>
            <span className="text-xs font-mono text-[#64748b]">
              {mode === 'mock'
                ? 'Timed Mock Exam Mode'
                : 'Self-Paced Practice Mode'}
            </span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-serif font-bold text-[#0f172a]">
            Assessment Performance &amp; Grounding Audit
          </h1>
          <p className="text-sm text-[#64748b] max-w-2xl">
            Your answers have been evaluated against verified model answers and
            textbook citations. Review your performance breakdown across
            Bloom&apos;s cognitive taxonomy below.
          </p>
        </div>

        {/* Big Score Callout */}
        <div className="flex items-center space-x-6 bg-[#f8fafc] border border-[#e2e8f0] rounded-xl p-4 lg:p-6 shrink-0">
          <div className="flex flex-col text-right">
            <span className="font-mono text-xs text-[#64748b] uppercase tracking-wider">
              {evaluation.pendingSelfReviewCount > 0
                ? 'Total Score (Auto-Graded)'
                : 'Total Score'}
            </span>
            <span className="text-3xl lg:text-4xl font-bold font-mono text-[#3157d5]">
              {evaluation.autoGradableCount > 0
                ? `${evaluation.percent}%`
                : '—'}
            </span>
            <span className="text-xs font-mono text-[#64748b]">
              {evaluation.autoGradableCount > 0
                ? `${evaluation.earnedMarks} / ${evaluation.totalMarks} Marks`
                : 'No MCQ items'}
            </span>
          </div>
          <div className="h-12 w-px bg-[#cbd5e1]" />
          <div className="flex flex-col">
            <span className="font-mono text-xs text-[#64748b] uppercase tracking-wider">
              Result
            </span>
            <span className="text-base font-semibold text-[#0f172a]">
              {evaluation.gradeLabel}
            </span>
            <span className="text-xs text-[#059669] font-mono font-medium">
              {evaluation.correctCount} of {evaluation.autoGradableCount}{' '}
              {evaluation.pendingSelfReviewCount > 0
                ? 'Auto-Graded Correct'
                : 'Correct'}
            </span>
          </div>
        </div>
      </div>

      {evaluation.pendingSelfReviewCount > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2.5 text-sm">
          <Icon name="alert" size={18} />
          <p>
            <strong>
              {evaluation.pendingSelfReviewCount} written response
              {evaluation.pendingSelfReviewCount === 1 ? '' : 's'}
            </strong>{' '}
            excluded from automated MCQ scoring and pending self-review against
            the model answer and rubric below.
          </p>
        </div>
      )}

      {/* Cognitive Taxonomy Mastery Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {evaluation.bloomStats.map((stat) => {
          const bPercent =
            stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0;
          return (
            <div
              className="bg-white rounded-xl border border-[#e2e8f0] p-4 shadow-sm flex flex-col gap-2"
              key={stat.name}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[#0f172a]">
                  {stat.name}
                </span>
                <span className="font-mono text-xs font-bold text-[#3157d5]">
                  {bPercent}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#f1f5f9] overflow-hidden">
                <div
                  className="h-full bg-[#3157d5] transition-all duration-500 rounded-full"
                  style={{ width: `${bPercent}%` }}
                />
              </div>
              <span className="text-[11px] font-mono text-[#64748b]">
                {stat.correct} / {stat.total} Solved Correctly
              </span>
            </div>
          );
        })}
      </div>

      {/* Detailed Question Review List */}
      <div className="bg-white rounded-xl border border-[#e2e8f0] shadow-sm p-6 lg:p-8 flex flex-col gap-6">
        <div className="flex items-center justify-between border-b border-[#e2e8f0] pb-4 flex-wrap gap-3">
          <h2 className="text-lg font-serif font-bold text-[#0f172a]">
            Comprehensive Answer Key &amp; Grounding Audit
          </h2>
          <div className="flex items-center space-x-2">
            <button
              className="px-3 py-1.5 rounded-lg border border-[#e2e8f0] hover:bg-[#f8fafc] text-xs font-mono text-[#334155] font-semibold transition-all"
              onClick={onReviewInPractice}
              type="button"
            >
              Review in Practice Studio
            </button>
            <button
              className="px-3 py-1.5 rounded-lg bg-[#3157d5] hover:bg-[#2544ab] text-white text-xs font-mono font-semibold shadow-sm transition-all"
              onClick={onRetake}
              type="button"
            >
              Retake Assessment
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {questions.map((q, idx) => {
            const opts = normalizeQuestionOptions(q);
            const isSubjective = opts.length === 0;
            const studentAnsId = selectedAnswers[q.id];
            const correctOpt = opts.find((o) => o.is_correct);
            const isCorrect =
              !isSubjective &&
              Boolean(correctOpt && studentAnsId === correctOpt.id);
            const sourceRef = q.current_version?.question_source_refs?.[0];

            return (
              <article
                className={`p-5 rounded-xl border transition-all ${
                  isSubjective
                    ? 'bg-amber-50/40 border-amber-200'
                    : isCorrect
                      ? 'bg-[#f0fdf4]/40 border-[#bbf7d0]'
                      : 'bg-[#fef2f2]/40 border-[#fecaca]'
                }`}
                key={q.id}
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-black/5">
                  <div className="flex items-center space-x-2">
                    <span className="font-mono font-bold text-xs text-[#0f172a]">
                      Q{idx + 1}.
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white text-[#475569] font-mono text-[11px] border border-[#e2e8f0]">
                      {q.current_version?.bloom_levels?.name || 'Cognitive'}
                    </span>
                    {!isSubjective && (
                      <span className="px-2 py-0.5 rounded bg-white text-[#475569] font-mono text-[11px] border border-[#e2e8f0]">
                        4 Marks
                      </span>
                    )}
                  </div>
                  {isSubjective ? (
                    <span className="flex items-center space-x-1 text-amber-800 font-mono text-xs font-semibold">
                      <Icon name="alert" size={14} />
                      <span>Pending Self-Review</span>
                    </span>
                  ) : isCorrect ? (
                    <span className="flex items-center space-x-1 text-[#059669] font-mono text-xs font-semibold">
                      <Icon name="checkCircle" size={14} />
                      <span>Correct (+4 Marks)</span>
                    </span>
                  ) : (
                    <span className="flex items-center space-x-1 text-[#dc2626] font-mono text-xs font-semibold">
                      <Icon name="crossCircle" size={14} />
                      <span>Incorrect (0 Marks)</span>
                    </span>
                  )}
                </div>

                <p className="font-serif text-base text-[#0f172a] leading-relaxed mb-4">
                  {q.current_version?.question_text ||
                    '(Draft question version)'}
                </p>

                {!isSubjective && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4 font-mono text-xs">
                    {opts.map((opt, oIdx) => {
                      const letter = String.fromCharCode(65 + oIdx);
                      const isSelected = opt.id === studentAnsId;
                      const isAnswer = opt.is_correct;

                      let badgeClass =
                        'bg-white border-[#e2e8f0] text-[#334155]';
                      if (isAnswer) {
                        badgeClass =
                          'bg-[#ecfdf5] border-[#10b981] text-[#065f46] font-semibold';
                      } else if (isSelected && !isAnswer) {
                        badgeClass =
                          'bg-[#fef2f2] border-[#ef4444] text-[#991b1b]';
                      }

                      return (
                        <div
                          className={`p-2.5 rounded-lg border flex items-start space-x-2 ${badgeClass}`}
                          key={opt.id}
                        >
                          <span className="font-bold shrink-0">[{letter}]</span>
                          <span className="flex-1 font-sans">
                            {opt.option_text}
                          </span>
                          {isAnswer && (
                            <span className="text-[10px] font-bold text-[#059669] uppercase tracking-wider shrink-0">
                              ✓ Correct
                            </span>
                          )}
                          {isSelected && !isAnswer && (
                            <span className="text-[10px] font-bold text-[#dc2626] uppercase tracking-wider shrink-0">
                              ✕ Your Choice
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="bg-white/80 rounded-lg p-3 border border-black/5 flex flex-col gap-1.5 text-xs">
                  {isSubjective && q.current_version?.model_answer && (
                    <div className="text-[#334155]">
                      <strong className="text-[#0f172a]">Model Answer:</strong>{' '}
                      {q.current_version.model_answer}
                    </div>
                  )}
                  {q.current_version?.explanation && (
                    <div className="text-[#334155]">
                      <strong className="text-[#0f172a]">
                        Pedagogical Rationale:
                      </strong>{' '}
                      {q.current_version.explanation}
                    </div>
                  )}
                  {sourceRef && (
                    <div className="flex items-center space-x-1.5 text-[#64748b] font-mono text-[11px]">
                      <Icon name="book" size={12} />
                      <span>
                        Source:{' '}
                        {sourceRef.resource_chunks?.resources
                          ?.original_filename || 'Course Reading'}
                        {sourceRef.resource_chunks?.page_number
                          ? `, p. ${sourceRef.resource_chunks.page_number}`
                          : ''}
                        , Chunk{' '}
                        <code className="bg-[#f1f5f9] px-1 py-0.5 rounded text-[#3157d5]">
                          #{sourceRef.chunk_id}
                        </code>
                      </span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
