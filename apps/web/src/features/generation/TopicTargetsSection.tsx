import { Link } from 'react-router-dom';
import { Icon } from '../../app/components/ui';
import type { TopicWithSubtopics } from '../../types/domain';

export interface TopicTargetsSectionProps {
  collapsedModuleIds: Record<string, boolean>;
  isLoading: boolean;
  onSelectTopicIdsChange: (next: Set<string>) => void;
  onToggleCollapse: (moduleId: string) => void;
  onTopicWeightChange: (moduleId: string, weight: number) => void;
  projectId: string;
  selectedTopicIds: Set<string>;
  topicWeights: Record<string, number>;
  topics: TopicWithSubtopics[];
  totalSubtopicsCount: number;
}

export function TopicTargetsSection({
  collapsedModuleIds,
  isLoading,
  onSelectTopicIdsChange,
  onToggleCollapse,
  onTopicWeightChange,
  projectId,
  selectedTopicIds,
  topicWeights,
  topics,
  totalSubtopicsCount,
}: TopicTargetsSectionProps) {
  return (
    <section className="p-5 rounded bg-surface-container-lowest shadow-sm flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 bg-surface-container-low p-3 rounded">
        <div>
          <span className="font-label-sm text-label-sm text-primary font-bold uppercase tracking-wider">
            Vector Matrix 01
          </span>
          <h2 className="font-headline-md text-headline-md text-on-surface">
            1. Curriculum Distribution &amp; Topic Targets
          </h2>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1 rounded bg-secondary/15 text-secondary font-label-sm text-label-sm font-semibold">
          <Icon name="verified" size={14} />
          <span>
            Total Selected: {selectedTopicIds.size} Topics ({topics.length}{' '}
            Modules, {totalSubtopicsCount} Subtopics)
          </span>
        </div>
      </div>
      <p className="font-body-sm text-body-sm text-on-surface-variant -mt-1">
        Specify weightings across syllabus modules. GroundQ assigns citation
        retrieval chunks strictly based on these proportion boundaries.
      </p>

      <div className="flex flex-col gap-3 pt-1">
        {isLoading ? (
          <div className="p-4 rounded bg-surface-container-low text-center text-on-surface-variant font-body-sm">
            Loading syllabus curriculum...
          </div>
        ) : topics.length === 0 ? (
          <div className="p-6 rounded bg-surface-container-low text-center flex flex-col items-center gap-3">
            <p className="text-on-surface-variant font-body-sm">
              No syllabus topics have been extracted for this project yet.
            </p>
            <Link
              className="px-4 py-1.5 rounded bg-primary text-on-primary font-label-md text-xs hover:opacity-90 transition-opacity"
              to={`/app/projects/${projectId}/topics`}
            >
              Infer Topics from Uploaded Resources
            </Link>
          </div>
        ) : (
          topics.map((module) => {
            const isModuleChecked = selectedTopicIds.has(module.id);
            const subtopics = module.subtopics ?? [];
            const isExpanded = !collapsedModuleIds[module.id];
            const subSelectedCount = subtopics.filter((s) =>
              selectedTopicIds.has(s.id),
            ).length;
            const weight = topicWeights[module.id] ?? 25;

            return (
              <div
                className="rounded-xl border border-outline-variant/30 bg-surface-container-low overflow-hidden transition-all"
                key={module.id}
              >
                <div className="p-3.5 flex flex-col gap-2.5 bg-surface-container/60">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      {subtopics.length > 0 && (
                        <button
                          aria-label="Toggle subtopics"
                          className="mt-0.5 text-on-surface-variant hover:text-on-surface transition-colors"
                          onClick={() => onToggleCollapse(module.id)}
                          type="button"
                        >
                          <span
                            className={`inline-block transition-transform duration-200 ${
                              !isExpanded ? '-rotate-90' : 'rotate-0'
                            }`}
                          >
                            <Icon name="chevron" size={16} />
                          </span>
                        </button>
                      )}
                      <input
                        checked={
                          isModuleChecked ||
                          (subtopics.length > 0 &&
                            subSelectedCount === subtopics.length)
                        }
                        className="mt-1 accent-primary w-4 h-4 cursor-pointer"
                        id={`mod-${module.id}`}
                        onChange={(e) => {
                          const next = new Set(selectedTopicIds);
                          if (e.target.checked) {
                            next.add(module.id);
                            subtopics.forEach((s) => next.add(s.id));
                          } else {
                            next.delete(module.id);
                            subtopics.forEach((s) => next.delete(s.id));
                          }
                          onSelectTopicIdsChange(next);
                        }}
                        type="checkbox"
                      />
                      <div>
                        <label
                          className="font-headline-sm text-headline-sm font-semibold text-on-surface cursor-pointer"
                          htmlFor={`mod-${module.id}`}
                        >
                          {module.name}
                        </label>
                        <p className="font-body-sm text-body-sm text-on-surface-variant">
                          {module.description ??
                            'Curriculum syllabus module and concepts'}
                        </p>
                        {subtopics.length > 0 && (
                          <span className="font-label-sm text-label-sm text-primary font-medium mt-0.5 inline-block">
                            {subSelectedCount} of {subtopics.length} Subtopics
                            Active
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-label-sm text-label-sm">
                      <span className="px-2 py-0.5 rounded bg-surface-container-lowest text-secondary font-semibold shadow-sm">
                        {module.chunk_count ?? 12} chunks locked
                      </span>
                      <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-bold">
                        {isModuleChecked ? `${weight}%` : '0%'}
                      </span>
                    </div>
                  </div>

                  {isModuleChecked && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <div className="w-full bg-surface-container rounded h-2 overflow-hidden">
                        <div
                          className="bg-primary h-2 rounded transition-all duration-300"
                          style={{ width: `${weight}%` }}
                        />
                      </div>
                      <input
                        aria-label={`Weight for ${module.name}`}
                        className="w-full accent-primary cursor-pointer h-1.5 bg-surface-container rounded"
                        max={100}
                        min={0}
                        onChange={(e) =>
                          onTopicWeightChange(module.id, Number(e.target.value))
                        }
                        type="range"
                        value={weight}
                      />
                    </div>
                  )}
                </div>

                {isExpanded && subtopics.length > 0 && (
                  <div className="divide-y divide-outline-variant/15 border-t border-outline-variant/20 bg-surface-container-lowest">
                    {subtopics.map((sub) => {
                      const isSubChecked = selectedTopicIds.has(sub.id);
                      return (
                        <div
                          className="p-3 pl-9 sm:pl-11 flex items-start justify-between gap-3 hover:bg-surface-container-low/40 transition-colors"
                          key={sub.id}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              checked={isSubChecked}
                              className="mt-0.5 accent-primary w-3.5 h-3.5 cursor-pointer"
                              id={`sub-${sub.id}`}
                              onChange={(e) => {
                                const next = new Set(selectedTopicIds);
                                if (e.target.checked) {
                                  next.add(sub.id);
                                  next.add(module.id);
                                } else {
                                  next.delete(sub.id);
                                }
                                onSelectTopicIdsChange(next);
                              }}
                              type="checkbox"
                            />
                            <div>
                              <label
                                className="font-body-sm text-body-sm font-medium text-on-surface cursor-pointer"
                                htmlFor={`sub-${sub.id}`}
                              >
                                {sub.name}
                              </label>
                              {sub.description && (
                                <p className="font-label-sm text-label-sm text-on-surface-variant">
                                  {sub.description}
                                </p>
                              )}
                            </div>
                          </div>
                          <span className="font-label-sm text-label-sm text-on-surface-variant shrink-0">
                            {sub.chunk_count ?? 0} chunks
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
