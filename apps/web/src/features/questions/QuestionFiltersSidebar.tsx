import { Icon } from '../../app/components/ui';
import { BLOOM_LEVELS } from '../../lib/domain-meta';

const BLOOM_DOT_COLORS: Record<string, string> = {
  analyze: 'bg-[#3157d5]',
  apply: 'bg-teal-600',
  create: 'bg-purple-600',
  evaluate: 'bg-amber-500',
  remember: 'bg-slate-400',
  understand: 'bg-sky-500',
};

export interface QuestionFiltersSidebarProps {
  counts: {
    accepted: number;
    available: number;
    flagged: number;
    rejected: number;
    total: number;
  };
  distinctRuns: Array<{ count: number; id: string; name: string }>;
  distinctTopics: Array<{ count: number; name: string }>;
  onSearchChange: (val: string) => void;
  onSelectBloomToggle: (slug: string, checked: boolean) => void;
  onSelectDifficulty: (diff: string | null) => void;
  onSelectRun: (runId: string | null) => void;
  onSelectTopicToggle: (topicName: string, checked: boolean) => void;
  onSelectType: (typeSlug: string | null) => void;
  onStatusChange: (status: string) => void;
  onVerifiedOnlyChange: (val: boolean) => void;
  onResetTopics: () => void;
  searchQuery: string;
  selectedBlooms: Set<string>;
  selectedDifficulty: string | null;
  selectedRunId: string | null;
  selectedTopics: Set<string>;
  selectedType: string | null;
  statusFilter: string;
  totalQuestions: number;
  verifiedOnly: boolean;
}

export function QuestionFiltersSidebar({
  counts,
  distinctRuns,
  distinctTopics,
  onResetTopics,
  onSearchChange,
  onSelectBloomToggle,
  onSelectDifficulty,
  onSelectRun,
  onSelectTopicToggle,
  onSelectType,
  onStatusChange,
  onVerifiedOnlyChange,
  searchQuery,
  selectedBlooms,
  selectedDifficulty,
  selectedRunId,
  selectedTopics,
  selectedType,
  statusFilter,
  totalQuestions,
  verifiedOnly,
}: QuestionFiltersSidebarProps) {
  return (
    <aside className="w-[230px] xl:w-[260px] h-full min-h-0 border-r border-[#e2e8f0] bg-white flex flex-col shrink-0 overflow-y-auto overscroll-contain">
      <div className="p-3 border-b border-[#e2e8f0]">
        <div className="relative">
          <input
            aria-label="Search stems, tags, chunks"
            className="w-full bg-[#f8fafc] border border-[#e2e8f0] rounded px-2.5 py-1.5 text-xs text-[#0f172a] placeholder-[#94a3b8] focus:outline-none focus:border-[#3157d5] focus:bg-white transition-colors font-sans pl-8 shadow-inner"
            id="question-search-input"
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search stems, tags, chunks..."
            type="text"
            value={searchQuery}
          />
          <span className="absolute left-2.5 top-2 text-[#94a3b8]">
            <Icon name="search" size={14} />
          </span>
          <span className="absolute right-2 top-2 text-[10px] font-mono bg-[#e2e8f0] text-[#64748b] px-1.5 py-0.5 rounded border border-[#cbd5e1]">
            Ctrl+K
          </span>
        </div>
      </div>

      <div className="p-3.5 space-y-5 text-xs">
        <div>
          <div className="text-[11px] font-mono text-[#64748b] uppercase tracking-wider font-semibold mb-2 flex items-center justify-between">
            <span>Review Status</span>
            <span className="text-[10px] text-[#94a3b8]">
              {counts.total} total
            </span>
          </div>
          <div className="flex flex-col space-y-1 font-mono text-[11px]">
            <button
              className={`w-full px-2.5 py-1.5 rounded flex items-center justify-between transition-colors ${
                statusFilter === 'ALL'
                  ? 'bg-[#eef2ff] border border-[#3157d5]/40 text-[#3157d5] font-semibold'
                  : 'bg-[#f8fafc] border border-[#e2e8f0] text-[#64748b] hover:bg-[#f1f5f9]'
              }`}
              onClick={() => onStatusChange('ALL')}
              type="button"
            >
              <span className="flex items-center space-x-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#3157d5]" />
                <span>All Items</span>
              </span>
              <span className="bg-[#3157d5]/15 text-[#3157d5] px-1.5 py-0.5 rounded text-[10px]">
                {counts.total}
              </span>
            </button>

            <button
              className={`w-full px-2.5 py-1.5 rounded flex items-center justify-between transition-colors ${
                statusFilter === 'AVAILABLE'
                  ? 'bg-amber-50 border border-amber-400 text-amber-800 font-semibold'
                  : 'bg-[#f8fafc] border border-[#e2e8f0] text-[#b45309] hover:bg-[#f1f5f9]'
              }`}
              onClick={() => onStatusChange('AVAILABLE')}
              type="button"
            >
              <span className="flex items-center space-x-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                <span>Available / Review</span>
              </span>
              <span className="bg-amber-100 border border-amber-300 text-amber-800 px-1.5 py-0.5 rounded text-[10px]">
                {counts.available}
              </span>
            </button>

            <button
              className={`w-full px-2.5 py-1.5 rounded flex items-center justify-between transition-colors ${
                statusFilter === 'ACCEPTED'
                  ? 'bg-emerald-50 border border-emerald-400 text-emerald-800 font-semibold'
                  : 'bg-[#f8fafc] border border-[#e2e8f0] text-[#065f46] hover:bg-[#f1f5f9]'
              }`}
              onClick={() => onStatusChange('ACCEPTED')}
              type="button"
            >
              <span className="flex items-center space-x-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                <span>Accepted</span>
              </span>
              <span className="bg-emerald-100 border border-emerald-300 text-emerald-800 px-1.5 py-0.5 rounded text-[10px]">
                {counts.accepted}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-1 pt-0.5">
              <button
                className={`px-2 py-1 rounded flex items-center justify-between transition-colors ${
                  statusFilter === 'FLAGGED'
                    ? 'bg-amber-100 border border-amber-400 text-amber-800 font-semibold'
                    : 'bg-[#f8fafc] border border-[#e2e8f0] text-[#64748b] hover:bg-[#f1f5f9]'
                }`}
                onClick={() => onStatusChange('FLAGGED')}
                type="button"
              >
                <span>Flagged</span>
                <span className="text-[#94a3b8] text-[10px]">
                  {counts.flagged}
                </span>
              </button>
              <button
                className={`px-2 py-1 rounded flex items-center justify-between transition-colors ${
                  statusFilter === 'REJECTED'
                    ? 'bg-rose-100 border border-rose-400 text-rose-800 font-semibold'
                    : 'bg-[#f8fafc] border border-[#e2e8f0] text-[#64748b] hover:bg-[#f1f5f9]'
                }`}
                onClick={() => onStatusChange('REJECTED')}
                type="button"
              >
                <span>Rejected</span>
                <span className="text-[#94a3b8] text-[10px]">
                  {counts.rejected}
                </span>
              </button>
            </div>
          </div>
        </div>

        {distinctRuns.length > 1 && (
          <div className="pt-1 border-t border-[#f1f5f9]">
            <div className="text-[11px] font-mono text-[#64748b] uppercase tracking-wider font-semibold mb-2 flex items-center justify-between">
              <span>Generation Batch</span>
              {selectedRunId && (
                <button
                  className="text-[10px] text-[#3157d5] hover:underline cursor-pointer"
                  onClick={() => onSelectRun(null)}
                  type="button"
                >
                  All Batches
                </button>
              )}
            </div>
            <div className="space-y-1 font-mono text-[11px]">
              <button
                className={`w-full text-left px-2 py-1.5 rounded transition-colors flex items-center justify-between ${
                  selectedRunId === null
                    ? 'bg-[#3157d5]/10 text-[#3157d5] font-semibold border border-[#3157d5]/30'
                    : 'bg-[#f8fafc] text-[#64748b] hover:bg-[#f1f5f9] border border-[#e2e8f0]'
                }`}
                onClick={() => onSelectRun(null)}
                type="button"
              >
                <span>All Batches</span>
                <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded">
                  {totalQuestions}
                </span>
              </button>
              {distinctRuns.map((r) => (
                <button
                  className={`w-full text-left px-2 py-1.5 rounded transition-colors flex items-center justify-between ${
                    selectedRunId === r.id
                      ? 'bg-[#3157d5]/10 text-[#3157d5] font-semibold border border-[#3157d5]/30'
                      : 'bg-[#f8fafc] text-[#64748b] hover:bg-[#f1f5f9] border border-[#e2e8f0]'
                  }`}
                  key={r.id}
                  onClick={() => onSelectRun(r.id)}
                  type="button"
                >
                  <span className="truncate">{r.name}</span>
                  <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded">
                    {r.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="pt-1 border-t border-[#f1f5f9]">
          <div className="text-[11px] font-mono text-[#64748b] uppercase tracking-wider font-semibold mb-2 flex items-center justify-between">
            <span>Curriculum Module</span>
            {selectedTopics.size > 0 && (
              <button
                className="text-[10px] text-[#3157d5] hover:underline cursor-pointer"
                onClick={onResetTopics}
                type="button"
              >
                Reset
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {distinctTopics.map((dt) => (
              <label
                className="flex items-start space-x-2 text-[#0f172a] cursor-pointer p-1 rounded hover:bg-[#f8fafc] transition-colors"
                key={dt.name}
              >
                <input
                  checked={selectedTopics.has(dt.name)}
                  className="mt-0.5 rounded border-[#cbd5e1] text-[#3157d5] focus:ring-0"
                  onChange={(e) =>
                    onSelectTopicToggle(dt.name, e.target.checked)
                  }
                  type="checkbox"
                />
                <div className="flex-1 min-w-0">
                  <div className="truncate text-xs font-medium">{dt.name}</div>
                  <div className="text-[10px] font-mono text-[#64748b]">
                    {dt.count} {dt.count === 1 ? 'item' : 'items'}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* All 6 Bloom Taxonomy Levels (L1–L6 including Create/Synthesize) */}
        <div className="pt-1 border-t border-[#f1f5f9]">
          <div className="text-[11px] font-mono text-[#64748b] uppercase tracking-wider font-semibold mb-2">
            <span>Cognitive Level (Bloom)</span>
          </div>
          <div className="space-y-1 font-mono text-[11px]">
            {BLOOM_LEVELS.map((b) => (
              <label
                className="flex items-center justify-between text-[#64748b] hover:text-[#0f172a] p-1 rounded hover:bg-[#f8fafc] cursor-pointer"
                key={b.slug}
              >
                <span className="flex items-center space-x-2">
                  <input
                    checked={selectedBlooms.has(b.slug)}
                    className="rounded border-[#cbd5e1] text-[#3157d5] focus:ring-0"
                    onChange={(e) =>
                      onSelectBloomToggle(b.slug, e.target.checked)
                    }
                    type="checkbox"
                  />
                  <span
                    className={`w-2 h-2 rounded-full ${BLOOM_DOT_COLORS[b.slug] || 'bg-slate-400'}`}
                  />
                  <span>{b.name}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="pt-1 border-t border-[#f1f5f9]">
          <div className="text-[11px] font-mono text-[#64748b] uppercase tracking-wider font-semibold mb-2">
            <span>Difficulty Rating</span>
          </div>
          <div className="grid grid-cols-3 gap-1 font-mono text-[10px] text-center">
            {['EASY', 'MEDIUM', 'HARD'].map((diff) => {
              const active = selectedDifficulty === diff;
              return (
                <button
                  className={`py-1 rounded border transition-colors ${
                    active
                      ? 'bg-rose-50 border-rose-300 text-rose-700 font-semibold'
                      : 'bg-[#f8fafc] border-[#e2e8f0] text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9]'
                  }`}
                  key={diff}
                  onClick={() => onSelectDifficulty(active ? null : diff)}
                  type="button"
                >
                  {diff.charAt(0) + diff.slice(1).toLowerCase()}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-1 border-t border-[#f1f5f9]">
          <div className="text-[11px] font-mono text-[#64748b] uppercase tracking-wider font-semibold mb-2">
            <span>Question Type</span>
          </div>
          <div className="flex flex-wrap gap-1 font-mono text-[10px]">
            {[
              { label: 'MCQ', slug: 'MCQ' },
              { label: 'Short Answer', slug: 'SHORT_ANSWER' },
              { label: 'Long Scenario', slug: 'LONG_ANSWER' },
            ].map((typeItem) => {
              const active = selectedType === typeItem.slug;
              return (
                <button
                  className={`px-2 py-1 rounded border transition-colors ${
                    active
                      ? 'bg-[#eef2ff] border-[#3157d5]/40 text-[#3157d5] font-semibold'
                      : 'bg-[#f8fafc] border-[#e2e8f0] text-[#64748b] hover:text-[#0f172a]'
                  }`}
                  key={typeItem.slug}
                  onClick={() => onSelectType(active ? null : typeItem.slug)}
                  type="button"
                >
                  {typeItem.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-[#e2e8f0]">
          <label className="flex items-start space-x-2 text-[#0f172a] cursor-pointer">
            <input
              checked={verifiedOnly}
              className="mt-0.5 rounded border-[#cbd5e1] text-emerald-600 focus:ring-0"
              onChange={(e) => onVerifiedOnlyChange(e.target.checked)}
              type="checkbox"
            />
            <div className="text-[11px]">
              <span className="font-semibold text-emerald-700 block font-mono">
                Verified Citations Only
              </span>
              <span className="text-[#64748b] text-[10px] leading-tight block mt-0.5">
                Show only questions with verified PDF citations (byte-span lock)
              </span>
            </div>
          </label>
        </div>
      </div>
    </aside>
  );
}
