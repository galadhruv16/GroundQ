import type { QuestionStatus } from '@groundq/contracts';
import { Icon } from '../../app/components/ui';
import type { QuestionItem } from '../../types/domain';

export interface QuestionFeedCardProps {
  displayNumber: number;
  isChecked: boolean;
  isSelected: boolean;
  onOpenTweak: (q: QuestionItem) => void;
  onSelect: (id: string) => void;
  onToggleCheck: (id: string) => void;
  onUpdateStatus: (id: string, status: QuestionStatus) => void;
  question: QuestionItem;
}

export function QuestionFeedCard({
  displayNumber,
  isChecked,
  isSelected,
  onOpenTweak,
  onSelect,
  onToggleCheck,
  onUpdateStatus,
  question: q,
}: QuestionFeedCardProps) {
  const sourceRef = q.current_version?.question_source_refs?.[0];
  const filename = sourceRef?.resource_chunks?.resources?.original_filename;
  const pageNum = sourceRef?.resource_chunks?.page_number;

  const bloomSlug = (
    q.current_version?.bloom_levels?.slug || 'analyze'
  ).toUpperCase();
  const diffSlug = (
    q.current_version?.difficulty_levels?.slug || 'MED'
  ).toUpperCase();
  const typeSlug = (
    q.current_version?.question_types?.slug || 'MCQ'
  ).toUpperCase();

  return (
    <article
      className={`p-3.5 rounded-lg border transition-all cursor-pointer relative group ${
        isSelected
          ? 'bg-white border-2 border-[#3157d5] shadow-[0_4px_12px_rgba(49,87,213,0.12)] ring-1 ring-[#3157d5]/20'
          : 'bg-white border border-[#e2e8f0] hover:border-[#cbd5e1] hover:shadow-sm'
      }`}
      onClick={() => onSelect(q.id)}
    >
      <div className="flex items-start justify-between mb-2">
        <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
          <input
            aria-label={`Select question ${q.sort_order}`}
            checked={isChecked}
            className="mr-1 rounded border-[#cbd5e1] text-[#3157d5] focus:ring-0"
            onChange={() => onToggleCheck(q.id)}
            onClick={(e) => e.stopPropagation()}
            type="checkbox"
          />
          <span
            className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
              isSelected
                ? 'bg-[#eef2ff] text-[#3157d5] border border-[#3157d5]/30'
                : 'bg-[#f1f5f9] text-[#475569]'
            }`}
          >
            #{String(displayNumber).padStart(2, '0')}
          </span>
          <span className="font-mono text-[10px] uppercase font-semibold bg-[#f8fafc] text-[#64748b] px-1.5 py-0.5 rounded border border-[#e2e8f0]">
            {typeSlug}
          </span>
          <span
            className={`font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
              bloomSlug === 'ANALYZE'
                ? 'bg-[#eef2ff] text-[#3157d5] border border-[#3157d5]/30'
                : bloomSlug === 'EVALUATE'
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : bloomSlug === 'CREATE'
                    ? 'bg-purple-50 text-purple-700 border border-purple-200'
                    : 'bg-sky-50 text-sky-700 border border-sky-200'
            }`}
          >
            {bloomSlug}
          </span>
          <span
            className={`font-mono text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded border ${
              diffSlug === 'HARD'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-[#f8fafc] text-[#64748b] border-[#e2e8f0]'
            }`}
          >
            {diffSlug}
          </span>
        </div>

        {q.status === 'ACCEPTED' ? (
          <span
            className="font-mono text-[10px] uppercase font-semibold bg-emerald-50 text-emerald-700 border border-emerald-300 px-2 py-0.5 rounded flex items-center space-x-1"
            title="Locked: Accepted questions cannot be regenerated"
          >
            <Icon name="lock" size={10} />
            <span>ACCEPTED</span>
          </span>
        ) : q.status === 'REJECTED' ? (
          <span className="font-mono text-[10px] uppercase font-semibold bg-rose-50 text-rose-700 border border-rose-300 px-2 py-0.5 rounded">
            REJECTED
          </span>
        ) : q.status === 'FLAGGED' ? (
          <span className="font-mono text-[10px] uppercase font-semibold bg-amber-50 text-amber-700 border border-amber-300 px-2 py-0.5 rounded">
            FLAGGED
          </span>
        ) : (
          <span className="font-mono text-[10px] uppercase font-semibold bg-amber-50 text-amber-700 border border-amber-300 px-2 py-0.5 rounded flex items-center space-x-1">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            <span>AVAILABLE</span>
          </span>
        )}
      </div>

      <h4 className="text-xs font-normal text-[#0f172a] line-clamp-2 leading-relaxed mb-2 font-sans">
        {q.current_version?.question_text || '(Generating question version...)'}
      </h4>

      <div className="text-[10px] font-mono text-[#64748b] mb-2 flex items-center space-x-1.5">
        <span className="text-[#94a3b8]">Topic:</span>
        <span className="text-[#334155] font-medium truncate">
          {q.current_version?.topics?.name || 'General Module'}
        </span>
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono pt-2 border-t border-[#f1f5f9] text-[#64748b]">
        <div
          className={`flex items-center space-x-1.5 truncate font-medium ${
            sourceRef ? 'text-emerald-700' : 'text-amber-700'
          }`}
        >
          <Icon name={sourceRef ? 'file' : 'alert'} size={12} />
          <span className="truncate">
            {sourceRef
              ? `${filename || 'Source Document'}${pageNum ? ` (p. ${pageNum})` : ''}`
              : 'Unverified / No source citation'}
          </span>
        </div>

        <div className="flex items-center space-x-1 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
          {q.status !== 'ACCEPTED' ? (
            <button
              aria-label="Regenerate Question in Place"
              className="p-1 rounded bg-[#eef2ff] hover:bg-[#3157d5] text-[#3157d5] hover:text-white border border-[#3157d5]/30 transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                onOpenTweak(q);
              }}
              title="Regenerate Question in Place"
              type="button"
            >
              <Icon name="spark" size={12} />
            </button>
          ) : (
            <span
              className="p-1 rounded text-slate-400 cursor-not-allowed"
              title="Accepted questions are locked from mutation"
            >
              <Icon name="lock" size={12} />
            </span>
          )}
          <button
            aria-label="Accept Question"
            className="p-1 rounded bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-300 transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateStatus(q.id, 'ACCEPTED');
            }}
            title="Accept Question"
            type="button"
          >
            <Icon name="verified" size={12} />
          </button>
          <button
            aria-label="Flag for Review"
            className="p-1 rounded bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-300 transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateStatus(q.id, 'FLAGGED');
            }}
            title="Flag for Review"
            type="button"
          >
            <Icon name="alert" size={12} />
          </button>
          <button
            aria-label="Reject Question"
            className="p-1 rounded bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-300 transition-colors"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateStatus(q.id, 'REJECTED');
            }}
            title="Reject Question"
            type="button"
          >
            <Icon name="delete" size={12} />
          </button>
        </div>
      </div>
    </article>
  );
}
