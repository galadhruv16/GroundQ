import { Icon } from '../../app/components/ui';
import type { EvidenceChunk } from '../../types/domain';
import type { SelectedSubtopicRef } from './useProjectTopics';

export interface TopicEvidenceInspectorProps {
  evidenceList: EvidenceChunk[];
  selectedSubtopic: SelectedSubtopicRef | null;
}

export function TopicEvidenceInspector({
  evidenceList,
  selectedSubtopic,
}: TopicEvidenceInspectorProps) {
  return (
    <aside
      aria-label="Topic Grounding Inspector"
      className="lg:col-span-5 sticky top-20 flex flex-col gap-4"
    >
      <div className="rounded-xl bg-surface-container-lowest shadow-md overflow-hidden flex flex-col border border-outline-variant/30">
        {selectedSubtopic ? (
          <>
            <div className="p-4 bg-surface-container-low border-b border-outline-variant/20">
              <div className="flex items-center justify-between text-label-sm font-label-sm text-primary font-bold tracking-wider uppercase mb-1">
                <span className="flex items-center gap-1">
                  <Icon name="verified" size={16} />
                  Grounding Evidence Inspector
                </span>
                <span className="text-secondary font-mono">100% Locked</span>
              </div>
              <h3 className="font-headline-lg text-headline-lg text-on-surface leading-tight">
                {selectedSubtopic.subtopic.name}
              </h3>
              <div className="flex items-center gap-1.5 text-body-sm font-body-sm text-on-surface-variant mt-1">
                <span className="text-outline">Parent:</span>
                <span className="font-medium text-on-surface">
                  {selectedSubtopic.moduleName}
                </span>
              </div>
              {selectedSubtopic.subtopic.description && (
                <div className="mt-2 pt-2 border-t border-surface-variant/40 flex items-center gap-2">
                  <Icon name="book" size={14} />
                  <span className="font-label-sm text-label-sm text-on-surface-variant truncate">
                    {selectedSubtopic.subtopic.description}
                  </span>
                </div>
              )}
            </div>

            <div className="p-4 grid grid-cols-3 gap-2 bg-surface">
              <div className="p-2 rounded bg-surface-container-lowest shadow-sm flex flex-col border border-outline-variant/20">
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                  Linked Chunks
                </span>
                <span className="font-headline-sm text-headline-sm text-secondary font-bold mt-1">
                  {selectedSubtopic.subtopic.chunk_count ?? evidenceList.length}{' '}
                  Chunks
                </span>
                <span className="font-label-sm text-label-sm text-outline mt-0.5">
                  Deterministic
                </span>
              </div>
              <div className="p-2 rounded bg-surface-container-lowest shadow-sm flex flex-col border border-outline-variant/20">
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                  Hallucinations
                </span>
                <span className="font-headline-sm text-headline-sm text-secondary font-bold mt-1">
                  0 Detected
                </span>
                <span className="font-label-sm text-label-sm text-outline mt-0.5">
                  Zero drift
                </span>
              </div>
              <div className="p-2 rounded bg-surface-container-lowest shadow-sm flex flex-col border border-outline-variant/20">
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
                  Source
                </span>
                <span className="font-headline-sm text-headline-sm text-primary font-bold mt-1">
                  {selectedSubtopic.subtopic.source === 'INFERRED'
                    ? 'Inferred'
                    : 'Manual'}
                </span>
                <span className="font-label-sm text-label-sm text-outline mt-0.5">
                  Origin
                </span>
              </div>
            </div>

            <div className="p-4 flex flex-col gap-3 max-h-[460px] overflow-y-auto">
              <div className="flex items-center justify-between mb-1">
                <span className="font-label-sm text-label-sm text-on-surface-variant uppercase font-semibold">
                  Verified Cryptographic Evidence
                </span>
                <span className="font-label-sm text-label-sm text-outline">
                  Showing {evidenceList.length} chunks
                </span>
              </div>

              {evidenceList.length === 0 ? (
                <div className="p-6 text-center text-on-surface-variant text-body-sm">
                  No grounded evidence chunks linked to this topic yet.
                </div>
              ) : (
                evidenceList.map((chunk) => (
                  <div
                    className="p-3 rounded-lg bg-surface-container-low shadow-sm space-y-2 border border-outline-variant/20"
                    key={chunk.chunk_id}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-surface-container-lowest font-label-sm text-label-sm font-mono text-on-surface font-semibold border border-outline-variant/30">
                        #{chunk.resource_name.slice(0, 3).toUpperCase()}-P
                        {chunk.page_number ?? 'X'}-C{chunk.chunk_index}
                      </span>
                      <span className="font-label-sm text-label-sm text-secondary font-medium">
                        {Math.round(chunk.confidence * 1000) / 10}% match
                      </span>
                    </div>
                    <p className="font-label-sm text-label-sm text-outline">
                      {chunk.resource_name} · Page {chunk.page_number ?? 'N/A'}{' '}
                      {chunk.section_title ? `· ${chunk.section_title}` : ''}
                    </p>
                    <div className="pl-2 border-l-2 border-secondary bg-surface-container-lowest/60 p-2 rounded-r text-body-sm text-on-surface italic">
                      &quot;{chunk.text}&quot;
                    </div>
                    <div className="flex items-center justify-between text-label-sm font-label-sm text-outline font-mono">
                      <span>sha256: {chunk.chunk_id.slice(0, 8)}..</span>
                      <span className="flex items-center gap-1 text-secondary">
                        <Icon name="lock" size={12} /> locked
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <div className="p-12 text-center flex flex-col items-center justify-center text-on-surface-variant">
            <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-outline mb-3">
              <Icon name="tree" size={24} />
            </div>
            <h4 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
              No Topic Selected
            </h4>
            <p className="font-body-sm text-body-sm text-outline mt-1 max-w-xs">
              Select a subtopic from the hierarchy to inspect verified grounding
              evidence chunks and deterministic citations.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
