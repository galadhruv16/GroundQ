import { useState, type FormEvent } from 'react';
import { Icon } from '../../app/components/ui';
import { Modal } from '../../components/ui/Modal';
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
  onRenameTopic: (
    topicId: string,
    name: string,
    description: string | null,
  ) => Promise<void> | void;
  onSearchChange: (val: string) => void;
  onSelectSubtopic: (
    moduleName: string,
    sub: TopicWithSubtopics['subtopics'][number],
  ) => void;
  onToggleCollapse: (moduleId: string) => void;
  searchFilter: string;
  selectedSubtopic: SelectedSubtopicRef | null;
}

interface EditTarget {
  description: string;
  id: string;
  name: string;
}

export function TopicHierarchyTree({
  collapsedModuleIds,
  filteredModules,
  onArchiveTopic,
  onCollapseAll,
  onExpandAll,
  onOpenAddSubtopic,
  onRenameTopic,
  onSearchChange,
  onSelectSubtopic,
  onToggleCollapse,
  searchFilter,
  selectedSubtopic,
}: TopicHierarchyTreeProps) {
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const openEdit = (
    item: { description?: string | null; id: string; name: string },
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    setEditTarget({
      description: item.description ?? '',
      id: item.id,
      name: item.name,
    });
  };

  const handleSubmitEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const trimmedName = editTarget.name.trim();
    if (!trimmedName) return;
    setIsSaving(true);
    try {
      await onRenameTopic(
        editTarget.id,
        trimmedName,
        editTarget.description.trim() || null,
      );
      setEditTarget(null);
    } finally {
      setIsSaving(false);
    }
  };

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
                  aria-label={`Edit ${module.name}`}
                  className="p-1 rounded text-on-surface-variant hover:text-primary hover:bg-surface"
                  onClick={(e) => openEdit(module, e)}
                  title="Edit Module"
                  type="button"
                >
                  <Icon name="edit" size={16} />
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
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          aria-label={`Edit ${sub.name}`}
                          className="p-1 rounded text-outline-variant hover:text-primary transition-colors"
                          onClick={(e) => openEdit(sub, e)}
                          title="Edit Subtopic"
                          type="button"
                        >
                          <Icon name="edit" size={14} />
                        </button>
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

      <Modal
        ariaLabelledBy="edit-topic-modal-title"
        containerClassName="w-full max-w-md p-6 flex flex-col gap-4"
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
      >
        <div className="flex items-center justify-between border-b border-outline-variant/30 pb-3">
          <h3
            className="font-headline-md text-headline-md text-on-surface font-semibold"
            id="edit-topic-modal-title"
          >
            Edit Topic
          </h3>
          <button
            aria-label="Close edit topic modal"
            className="p-1 rounded text-on-surface-variant hover:text-on-surface"
            onClick={() => setEditTarget(null)}
            type="button"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => void handleSubmitEdit(e)}
        >
          <div className="space-y-1">
            <label
              className="block font-label-md text-label-md text-on-surface font-medium uppercase"
              htmlFor="edit-topic-name"
            >
              Topic Name
            </label>
            <input
              autoFocus
              className="w-full px-3 py-2 rounded bg-surface text-on-surface font-body-md text-body-md border border-outline-variant/30 focus:outline-none focus:ring-2 focus:ring-primary/20"
              id="edit-topic-name"
              onChange={(e) =>
                setEditTarget((prev) =>
                  prev ? { ...prev, name: e.target.value } : null,
                )
              }
              required
              type="text"
              value={editTarget?.name ?? ''}
            />
          </div>

          <div className="space-y-1">
            <label
              className="block font-label-md text-label-md text-on-surface font-medium uppercase"
              htmlFor="edit-topic-description"
            >
              Description
            </label>
            <textarea
              className="w-full px-3 py-2 rounded bg-surface text-on-surface font-body-md text-body-md border border-outline-variant/30 focus:outline-none focus:ring-2 focus:ring-primary/20"
              id="edit-topic-description"
              onChange={(e) =>
                setEditTarget((prev) =>
                  prev ? { ...prev, description: e.target.value } : null,
                )
              }
              rows={3}
              value={editTarget?.description ?? ''}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/20">
            <button
              className="px-4 py-2 rounded bg-surface-container text-on-surface text-body-sm hover:bg-surface-container-high"
              onClick={() => setEditTarget(null)}
              type="button"
            >
              Cancel
            </button>
            <button
              className="px-4 py-2 rounded bg-primary text-on-primary text-body-sm font-medium hover:bg-primary/90 disabled:opacity-50"
              disabled={isSaving || !editTarget?.name.trim()}
              type="submit"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
