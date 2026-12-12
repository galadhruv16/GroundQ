import { Icon } from '../../app/components/ui';
import type { QuestionItem } from '../../types/domain';

export interface PracticeQuestionMatrixProps {
  answeredCount: number;
  completionPercentage: number;
  currentIndex: number;
  flaggedCount: number;
  flaggedIds: Set<string>;
  flaggedUnansweredCount: number;
  onOpenSubmitModal: () => void;
  onSelectQuestion: (index: number) => void;
  questions: QuestionItem[];
  selectedAnswers: Record<string, string>;
  unvisitedCount: number;
}

export function PracticeQuestionMatrix({
  answeredCount,
  completionPercentage,
  currentIndex,
  flaggedCount,
  flaggedIds,
  flaggedUnansweredCount,
  onOpenSubmitModal,
  onSelectQuestion,
  questions,
  selectedAnswers,
  unvisitedCount,
}: PracticeQuestionMatrixProps) {
  const totalCount = questions.length;
  const flaggedBarPct =
    totalCount > 0
      ? Math.min(
          100 - completionPercentage,
          Math.round((flaggedUnansweredCount / totalCount) * 100),
        )
      : 0;

  return (
    <aside className="w-full lg:w-[35%] flex flex-col gap-5 lg:sticky lg:top-20">
      {/* Assessment Progress Box */}
      <div className="w-full bg-white rounded-xl border border-[#e2e8f0] p-5 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-1.5">
            <Icon name="chart" size={15} />
            <span className="font-serif font-bold text-sm text-[#0f172a]">
              Assessment Progress
            </span>
          </div>
          <span className="font-mono text-xs font-bold text-[#3157d5]">
            {completionPercentage}% Complete
          </span>
        </div>

        {/* Segmented Dual Tone Progress Bar (never exceeds 100%) */}
        <div className="w-full h-2 rounded-full bg-[#f1f5f9] overflow-hidden flex">
          <div
            className="bg-[#3157d5] h-full transition-all duration-300"
            style={{ width: `${completionPercentage}%` }}
          />
          <div
            className="bg-[#ef4444] h-full transition-all duration-300"
            style={{ width: `${flaggedBarPct}%` }}
          />
        </div>

        {/* Status Grid */}
        <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono text-xs">
          <div className="flex flex-col items-center p-2 rounded-lg bg-[#f8fafc] border border-[#e2e8f0]">
            <span className="font-bold text-base text-[#3157d5]">
              {answeredCount}
            </span>
            <span className="text-[#64748b] text-[10px]">Answered</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-lg bg-[#f8fafc] border border-[#e2e8f0]">
            <span className="font-bold text-base text-[#ef4444]">
              {flaggedCount}
            </span>
            <span className="text-[#64748b] text-[10px]">Flagged</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-lg bg-[#f8fafc] border border-[#e2e8f0]">
            <span className="font-bold text-base text-[#64748b]">
              {unvisitedCount}
            </span>
            <span className="text-[#64748b] text-[10px]">Unvisited</span>
          </div>
        </div>
      </div>

      {/* Question Matrix Grid Palette */}
      <div className="w-full bg-white rounded-xl border border-[#e2e8f0] p-5 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif font-bold text-sm text-[#0f172a]">
            Question Matrix
          </h2>
          <span className="font-mono text-xs text-[#64748b]">
            {totalCount} Questions Total
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2 font-mono text-xs font-semibold select-none">
          {questions.map((q, idx) => {
            const isCurrent = idx === currentIndex;
            const isAnswered = Boolean(selectedAnswers[q.id]);
            const isFlagged = flaggedIds.has(q.id);

            let btnClass = 'bg-[#f1f5f9] text-[#64748b] hover:bg-[#e2e8f0]';
            if (isCurrent) {
              btnClass =
                'bg-white text-[#3157d5] ring-2 ring-[#3157d5] shadow-sm font-bold';
            } else if (isFlagged) {
              btnClass =
                'bg-[#fee2e2] text-[#991b1b] border border-[#fca5a5] hover:bg-[#fecaca]';
            } else if (isAnswered) {
              btnClass = 'bg-[#3157d5] text-white hover:bg-[#2544ab] shadow-sm';
            }

            return (
              <button
                className={`h-9 rounded-lg flex items-center justify-center transition-all relative ${btnClass}`}
                key={q.id}
                onClick={() => onSelectQuestion(idx)}
                type="button"
              >
                <span>{idx + 1}</span>
                {isFlagged && !isCurrent && (
                  <span className="absolute top-1 right-1 text-[8px] text-[#ef4444]">
                    ⚑
                  </span>
                )}
                {isCurrent && (
                  <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[#3157d5]" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1 pt-2 font-mono text-[10px] text-[#64748b] border-t border-[#f1f5f9]">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#3157d5]" />
            <span>Answered</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded bg-[#fee2e2] border border-[#ef4444] text-[#ef4444] flex items-center justify-center text-[7px]">
              ⚑
            </span>
            <span>Flagged</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-white ring-1 ring-[#3157d5]" />
            <span>Current</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded bg-[#f1f5f9]" />
            <span>Unvisited</span>
          </span>
        </div>
      </div>

      {/* Academic Honor Safeguards Box */}
      <div className="w-full bg-[#f8fafc] rounded-xl border border-[#e2e8f0] p-4 shadow-sm">
        <details className="group cursor-pointer">
          <summary className="flex items-center justify-between font-mono text-xs font-semibold text-[#0f172a] select-none list-none">
            <div className="flex items-center space-x-1.5">
              <Icon name="shield" size={14} />
              <span>Honor Safeguards &amp; Exam Protocol</span>
            </div>
            <span className="text-[#64748b] group-open:rotate-180 transition-transform">
              ▼
            </span>
          </summary>
          <ul className="mt-2.5 pt-2 flex flex-col gap-1.5 font-mono text-[11px] text-[#64748b] list-disc pl-4 border-t border-[#e2e8f0]/60">
            <li>
              Scientific calculator: accessible via the built-in toolbar
              utility.
            </li>
            <li>
              Session persistence: progress and scratchpad notes are saved
              automatically in this browser session.
            </li>
            <li>
              Cryptographic provenance: questions are grounded in source
              textbooks.
            </li>
          </ul>
        </details>
      </div>

      {/* Paper Submission Readiness Card */}
      <div className="w-full bg-white rounded-xl border border-[#e2e8f0] p-5 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-[#64748b] font-medium">
            Paper Submission Readiness
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#f1f5f9] text-[#0f172a] font-mono text-[11px] font-semibold">
            {Math.max(0, totalCount - answeredCount)} Remaining
          </span>
        </div>

        <button
          className="w-full flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-lg bg-[#006a61] text-white hover:bg-[#005049] transition-all font-mono text-xs font-semibold shadow-sm active:scale-[0.98]"
          onClick={onOpenSubmitModal}
          type="button"
        >
          <Icon name="lock" size={14} />
          <span>Review All &amp; Submit Paper</span>
        </button>
      </div>
    </aside>
  );
}
