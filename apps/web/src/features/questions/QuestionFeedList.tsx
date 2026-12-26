import { Link } from 'react-router-dom';
import type { QuestionStatus } from '@groundq/contracts';
import { Icon } from '../../app/components/ui';
import type { QuestionItem } from '../../types/domain';
import { QuestionFeedCard } from './QuestionFeedCard';
import type { QuestionSortOrder } from './useQuestionsBank';

export interface QuestionFeedListProps {
  activeQuestionId: string | null;
  bulkSelectedIds: Set<string>;
  filteredQuestions: QuestionItem[];
  hasDuplicateSortOrders: boolean;
  isLoading: boolean;
  onBulkAccept: () => void;
  onOpenBulkRegen: () => void;
  onOpenTweak: (q: QuestionItem) => void;
  onSelectAll: (checked: boolean) => void;
  onSelectQuestion: (id: string) => void;
  onSortOrderChange: (order: QuestionSortOrder) => void;
  onToggleBulkSelect: (id: string) => void;
  onUpdateStatus: (id: string, status: QuestionStatus) => void;
  projectId: string;
  sortOrder: QuestionSortOrder;
  totalQuestions: number;
}

export function QuestionFeedList({
  activeQuestionId,
  bulkSelectedIds,
  filteredQuestions,
  hasDuplicateSortOrders,
  isLoading,
  onBulkAccept,
  onOpenBulkRegen,
  onOpenTweak,
  onSelectAll,
  onSelectQuestion,
  onSortOrderChange,
  onToggleBulkSelect,
  onUpdateStatus,
  projectId,
  sortOrder,
  totalQuestions,
}: QuestionFeedListProps) {
  return (
    <section className="w-[360px] lg:w-[420px] xl:w-[480px] h-full min-h-0 border-r border-[#e2e8f0] bg-[#fbf8fc] flex flex-col shrink-0 overflow-hidden">
      <div className="h-11 px-3.5 border-b border-[#e2e8f0] bg-white flex items-center justify-between shrink-0 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div className="flex items-center space-x-2.5">
          <input
            aria-label="Select all questions"
            checked={
              filteredQuestions.length > 0 &&
              bulkSelectedIds.size === filteredQuestions.length
            }
            className="rounded border-[#cbd5e1] text-[#3157d5] focus:ring-0"
            onChange={(e) => onSelectAll(e.target.checked)}
            type="checkbox"
          />
          <span className="font-mono text-[#0f172a] font-semibold text-xs">
            {filteredQuestions.length} Questions Found
          </span>
        </div>
        <div className="flex items-center space-x-2 font-mono text-[11px]">
          <span className="text-[#64748b]">Sort:</span>
          <select
            aria-label="Sort questions"
            className="bg-[#f8fafc] border border-[#e2e8f0] rounded px-2 py-0.5 text-[11px] font-mono text-[#0f172a] focus:outline-none focus:border-[#3157d5]"
            onChange={(e) =>
              onSortOrderChange(e.target.value as QuestionSortOrder)
            }
            value={sortOrder}
          >
            <option value="sequence">
              Sequence (#01 - #
              {String(totalQuestions > 0 ? totalQuestions : 1).padStart(2, '0')}
              )
            </option>
            <option value="bloom">Bloom Level (High-Low)</option>
            <option value="grounding">Grounding Score (% Match)</option>
            <option value="difficulty">Difficulty Rating</option>
          </select>
          <button
            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-700 rounded font-semibold text-[10px] transition-colors flex items-center space-x-1 shadow-sm"
            onClick={onBulkAccept}
            type="button"
          >
            <Icon name="verified" size={12} />
            <span>Bulk Accept</span>
          </button>

          {bulkSelectedIds.size > 0 && (
            <button
              className="px-2.5 py-1 bg-[#3157d5] hover:bg-[#2544ab] text-white rounded font-semibold text-[10px] transition-colors flex items-center space-x-1 shadow-sm"
              onClick={onOpenBulkRegen}
              type="button"
            >
              <Icon name="spark" size={12} />
              <span>Bulk Regenerate ({bulkSelectedIds.size})</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2.5">
        {isLoading ? (
          <div className="p-8 text-center text-[#64748b] font-mono text-xs">
            Loading questions from knowledge bank...
          </div>
        ) : filteredQuestions.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center gap-3">
            <p className="text-[#64748b] font-mono text-xs">
              {totalQuestions === 0
                ? 'No questions have been generated for this project yet.'
                : 'No questions match current filter criteria.'}
            </p>
            {totalQuestions === 0 && (
              <Link
                className="px-4 py-2 rounded bg-[#3157d5] text-white font-mono text-xs hover:bg-[#2544ab] transition-colors"
                to={`/app/projects/${projectId}/generation`}
              >
                Synthesize Questions Now
              </Link>
            )}
          </div>
        ) : (
          filteredQuestions.map((q, idx) => (
            <QuestionFeedCard
              displayNumber={
                hasDuplicateSortOrders ? idx + 1 : q.sort_order || idx + 1
              }
              isChecked={bulkSelectedIds.has(q.id)}
              isSelected={activeQuestionId === q.id}
              key={q.id}
              onOpenTweak={onOpenTweak}
              onSelect={onSelectQuestion}
              onToggleCheck={onToggleBulkSelect}
              onUpdateStatus={onUpdateStatus}
              question={q}
            />
          ))
        )}
      </div>
    </section>
  );
}
