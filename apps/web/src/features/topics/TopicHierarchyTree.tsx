import { Icon } from '../../app/components/ui';
import type { TopicWithSubtopics } from '../../types/domain';
import type { SelectedSubtopicRef } from './useProjectTopics';

export interface TopicHierarchyTreeProps {
  collapsedModuleIds: Record<string, boolean>;
  filteredModules: TopicWithSubtopics[];
  modules: TopicWithSubtopics[];
  onArchiveTopic: (topicId: string, e: React.MouseEvent) => void;
  onCollapseAll: () => void;
  onExpandAll: () => void;
  onOpenAddSubtopic: (parentId: string) => void;
  onSearchChange: (val: string) => void;
  onSelectSubtopic: (
    moduleName: string,
    sub: TopicWithSubtopics['subtopics'][number],
  ) => void;
  onToggleCollapse: (moduleId: string) => void;
  searchFilter: string;
  selectedSubtopic: SelectedSubtopicRef | null;
}

export function TopicHierarchyTree({
  collapsedModuleIds,
  filteredModules,
  onArchiveTopic,
  onCollapseAll,
  onExpandAll,
  onOpenAddSubtopic,
  onSearchChange,
  onSelectSubtopic,
  onToggleCollapse,
  searchFilter,
  selectedSubtopic,
}: TopicHierarchyTreeProps) {
  return (
    <div className="lg:col-span-7 flex flex-col gap-4">
      <div className="p-3 rounded-lg bg-surface-container-lowest shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 border border-outline-variant/30">
        <div className="relative w-full sm:w-auto flex-1 max-w-md">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-outline">
            <Icon name="search" size={16} />
          </span>
          <input
            aria-label="Filter topics by concept or chunk keyword"
            className="w-full pl-9 pr-3 py-1.5 rounded bg-surface-container-low text-body-sm font-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/20 border border-outline-variant/20"
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter topics by concept or chunk keyword..."
            type="text"
            value={searchFilter}
          />
        </div>
        <div className="flex items-center gap-1 shrink-0 self-end sm:self-auto text-label-sm font-label-sm text-on-surface-variant">
          <button
            className="px-2 py-1 rounded hover:bg-surface-container hover:text-on-surface transition-colors"
            onClick={onExpandAll}
            type="button"
          >
            Expand All
          </button>
          <span className="text-outline-variant font-label-md">/</span>
          <button
            className="px-2 py-1 rounded hover:bg-surface-container hover:text-on-surface transition-colors"
            onClick={onCollapseAll}
            type="button"
          >
            Collapse All
          </button>
        </div>
      </div>

      {filteredModules.map((module) => {
        const isCollapsed = Boolean(collapsedModuleIds[module.id]);

        return (
          <div
            className="rounded-xl bg-surface-container-lowest shadow-sm overflow-hidden border border-outline-variant/30 transition-all"
            key={module.id}
          >
            <div className="p-4 bg-surface-container-low flex items-start justify-between gap-4 border-b border-outline-variant/20">
              <div className="flex items-start gap-2">
                <button
                  aria-label="Toggle Module Collapse"
                  className="mt-0.5 text-on-surface-variant hover:text-on-surface"
                  onClick={() => onToggleCollapse(module.id)}
                  type="button"
                >
                  <span
                    className={`inline-block transition-transform duration-200 ${
                      isCollapsed ? '-rotate-90' : 'rotate-0'
                    }`}
                  >
                    <Icon name="chevron" size={18} />
                  </span>
                </button>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                      {module.name}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-medium ${
                        module.source === 'INFERRED'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {module.source === 'INFERRED'
                        ? 'AI INFERRED'
                        : 'USER DEFINED'}
                    </span>
                  </div>
                  <p className="font-label-sm text-label-sm text-on-surface-variant mt-1">
                    {module.subtopics.length} Subtopics ·{' '}
                    {module.chunk_count ?? 0} text chunks locked · Coverage{' '}
                    {Math.round((module.confidence_avg ?? 0.98) * 100)}%
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  className="px-2 py-1 rounded text-label-sm font-label-sm hover:bg-surface text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-1 border border-outline-variant/30"
                  onClick={() => onOpenAddSubtopic(module.id)}
                  type="button"
                >
                  <span>+</span>
                  <span>Subtopic</span>
                </button>
                <button
                  aria-label={`Archive ${module.name}`}
                  className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-surface"
                  onClick={(e) => onArchiveTopic(module.id, e)}
                  title="Archive Module"
                  type="button"
                >
                  <Icon name="archive" size={16} />
                </button>
              </div>
            </div>

            {!isCollapsed && (
              <div className="divide-y divide-surface-container-low flex flex-col">
                {module.subtopics.map((sub, sIdx) => {
                  const isSelected = selectedSubtopic?.subtopic.id === sub.id;

                  return (
                    <div
                      className={`p-4 pl-10 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-primary/5 shadow-[inset_3px_0_0_0] shadow-primary hover:bg-primary/10'
                          : 'hover:bg-surface-container-low/60'
                      }`}
                      key={sub.id}
                      onClick={() => onSelectSubtopic(module.name, sub)}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-label-md text-label-md font-bold ${
                              isSelected ? 'text-primary' : 'text-outline'
                            }`}
                          >
                            {module.sort_order}.{sIdx + 1}
                          </span>
                          <span
                            className={`font-headline-sm text-headline-sm text-on-surface ${
                              isSelected ? 'font-semibold' : ''
                            }`}
                          >
                            {sub.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-label-sm text-label-sm flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-secondary-container/40 text-on-secondary-container font-medium">
                            {sub.chunk_count ?? 0} chunks locked
                          </span>
                          <span className="text-secondary font-medium">
                            {sub.confidence_avg !== undefined &&
                            sub.confidence_avg !== null
                              ? `${Math.round(sub.confidence_avg * 1000) / 10}% deterministic fit`
                              : 'User defined'}
                          </span>
                          <span className="text-outline">
                            {sub.description?.slice(0, 35) ??
                              'Verified Concept'}
                            ...
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isSelected ? (
                          <span className="text-primary font-bold">→</span>
                        ) : (
                          <button
                            aria-label={`Archive ${sub.name}`}
                            className="p-1 rounded text-outline-variant hover:text-error transition-colors"
                            onClick={(e) => onArchiveTopic(sub.id, e)}
                            title="Archive Subtopic"
                            type="button"
                          >
                            <Icon name="archive" size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
