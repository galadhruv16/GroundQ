import type { FormEvent } from 'react';
import { Icon } from '../../app/components/ui';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import type { TopicWithSubtopics } from '../../types/domain';
import type { ProjectResourceOption } from './useProjectTopics';

export interface AddTopicDrawerProps {
  bloomDepth: string;
  description: string;
  isOpen: boolean;
  modules: TopicWithSubtopics[];
  onBloomDepthChange: (val: string) => void;
  onClose: () => void;
  onDescriptionChange: (val: string) => void;
  onParentChange: (val: string) => void;
  onSourceChange: (val: string) => void;
  onSubmit: (e: FormEvent) => void;
  onTitleChange: (val: string) => void;
  parentId: string;
  projectResources: ProjectResourceOption[];
  sourceResource: string;
  title: string;
}

export function AddTopicDrawer({
  bloomDepth,
  description,
  isOpen,
  modules,
  onBloomDepthChange,
  onClose,
  onDescriptionChange,
  onParentChange,
  onSourceChange,
  onSubmit,
  onTitleChange,
  parentId,
  projectResources,
  sourceResource,
  title,
}: AddTopicDrawerProps) {
  useEscapeKey(isOpen, onClose);

  const readyResources = projectResources.filter((r) => r.status === 'READY');

  return (
    <div
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-50 transition-opacity duration-300 ${
        isOpen
          ? 'opacity-100 pointer-events-auto visible'
          : 'opacity-0 pointer-events-none invisible'
      }`}
    >
      <div
        className="absolute inset-0 bg-inverse-surface/20 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        aria-label="Add Curriculum Topic"
        aria-modal="true"
        className={`absolute right-0 top-0 bottom-0 w-full max-w-md bg-surface-container-lowest shadow-2xl flex flex-col transform transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        role="dialog"
      >
        <div className="p-6 bg-surface-container-low flex items-center justify-between border-b border-outline-variant/30">
          <div className="space-y-0.5">
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-outline">
              Manual Topology
            </span>
            <h3 className="font-headline-md text-headline-md text-on-surface font-semibold">
              Add Curriculum Topic
            </h3>
          </div>
          <button
            aria-label="Close Drawer"
            className="p-1 rounded hover:bg-surface text-on-surface-variant hover:text-on-surface"
            onClick={onClose}
            type="button"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <form
          className="p-6 flex-1 overflow-y-auto space-y-4"
          onSubmit={onSubmit}
        >
          <div className="space-y-1">
            <label
              className="block font-label-md text-label-md text-on-surface font-medium uppercase"
              htmlFor="drawer-parent-module"
            >
              Parent Module <span className="text-error">*</span>
            </label>
            <select
              className="w-full px-3 py-2 rounded bg-surface text-on-surface font-body-md text-body-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20 border border-outline-variant/30"
              id="drawer-parent-module"
              onChange={(e) => onParentChange(e.target.value)}
              value={parentId}
            >
              <option value="NEW_MODULE">+ Create New Parent Module</option>
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <p className="font-label-sm text-label-sm text-outline">
              {parentId === 'NEW_MODULE'
                ? 'Creates a new top-level module in your curriculum hierarchy.'
                : 'Adds this topic as a subtopic under the selected parent module.'}
            </p>
          </div>

          <div className="space-y-1">
            <label
              className="block font-label-md text-label-md text-on-surface font-medium uppercase"
              htmlFor="drawer-topic-title"
            >
              Topic Title <span className="text-error">*</span>
            </label>
            <input
              className="w-full px-3 py-2 rounded bg-surface text-on-surface font-body-md text-body-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20 border border-outline-variant/30"
              id="drawer-topic-title"
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder={
                parentId === 'NEW_MODULE'
                  ? 'e.g., Module 1: Linked Lists & Pointers'
                  : 'e.g., Singly Linked List Traversal & Deletion'
              }
              required
              type="text"
              value={title}
            />
          </div>

          <div className="space-y-1">
            <label
              className="block font-label-md text-label-md text-on-surface font-medium uppercase"
              htmlFor="drawer-bloom-depth"
            >
              Pedagogical Depth (Bloom&apos;s Taxonomy)
            </label>
            <select
              className="w-full px-3 py-2 rounded bg-surface text-on-surface font-body-md text-body-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20 border border-outline-variant/30"
              id="drawer-bloom-depth"
              onChange={(e) => onBloomDepthChange(e.target.value)}
              value={bloomDepth}
            >
              <option value="Level 1: Remember">
                Level 1: Remember (Definitions, syntax &amp; recall)
              </option>
              <option value="Level 2: Understand">
                Level 2: Understand (Core concepts &amp; explanation)
              </option>
              <option value="Level 3: Apply">
                Level 3: Apply (Implementation &amp; problem solving)
              </option>
              <option value="Level 4: Analyze">
                Level 4: Analyze (Structure analysis, trade-offs &amp;
                invariants)
              </option>
              <option value="Level 5: Evaluate">
                Level 5: Evaluate (Verification, complexity &amp; comparative
                critique)
              </option>
              <option value="Level 6: Synthesize">
                Level 6: Synthesize (Algorithm design &amp; system integration)
              </option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              className="block font-label-md text-label-md text-on-surface font-medium uppercase"
              htmlFor="drawer-source"
            >
              Primary Corroborating Source
            </label>
            <select
              className="w-full px-3 py-2 rounded bg-surface text-on-surface font-body-md text-body-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20 border border-outline-variant/30"
              id="drawer-source"
              onChange={(e) => onSourceChange(e.target.value)}
              value={sourceResource}
            >
              <option value="">All Project Resources (Corpus-wide)</option>
              {readyResources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.original_filename}
                  {r.chunk_count !== undefined
                    ? ` (${r.chunk_count} Chunks)`
                    : ''}
                </option>
              ))}
              {readyResources.length === 0 && (
                <option disabled value="__none">
                  No processed resources in project
                </option>
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label
              className="block font-label-md text-label-md text-on-surface font-medium uppercase"
              htmlFor="drawer-topic-description"
            >
              Conceptual Bounds &amp; Key Assertions
            </label>
            <textarea
              className="w-full px-3 py-2 rounded bg-surface text-on-surface font-body-md text-body-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20 border border-outline-variant/30"
              id="drawer-topic-description"
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Define what questions targeting this topic must test or avoid (e.g., node traversal, pointer manipulation, edge cases)..."
              rows={3}
              value={description}
            />
            <span className="font-label-sm text-label-sm text-outline">
              GroundQ will use this scope when generating question stems.
            </span>
          </div>

          <div className="pt-4 flex items-center justify-end gap-2 border-t border-outline-variant/20">
            <button
              className="px-4 py-2 rounded bg-surface-container text-on-surface font-headline-sm text-headline-sm hover:bg-surface-container-high transition-colors"
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="px-4 py-2 rounded bg-primary text-on-primary font-headline-sm text-headline-sm hover:bg-primary/90 shadow-sm transition-all flex items-center gap-1"
              type="submit"
            >
              <Icon name="check" size={16} />
              <span>Save Topic &amp; Lock</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
