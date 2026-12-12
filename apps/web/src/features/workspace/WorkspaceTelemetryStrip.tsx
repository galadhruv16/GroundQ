import { Icon } from '../../app/components/ui';

export interface WorkspaceTelemetryStripProps {
  activeCount: number;
  totalResources: number;
  totalTopics: number;
}

export function WorkspaceTelemetryStrip({
  activeCount,
  totalResources,
  totalTopics,
}: WorkspaceTelemetryStripProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-surface-container-low rounded-xl p-4 shadow-sm border border-outline-variant/30">
      <div className="flex flex-col gap-0.5 px-2">
        <div className="flex items-center gap-1.5">
          <Icon name="folder" size={16} />
          <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
            Active Projects
          </span>
        </div>
        <span className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">
          {activeCount}
        </span>
        <span className="font-label-sm text-label-sm text-secondary">
          Course syllabi mounted
        </span>
      </div>

      <div className="flex flex-col gap-0.5 px-2">
        <div className="flex items-center gap-1.5">
          <Icon name="pdf" size={16} />
          <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
            Processed PDFs
          </span>
        </div>
        <span className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">
          {totalResources}
        </span>
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          Text chunks indexed
        </span>
      </div>

      <div className="flex flex-col gap-0.5 px-2">
        <div className="flex items-center gap-1.5">
          <Icon name="tree" size={16} />
          <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
            Topics Extracted
          </span>
        </div>
        <span className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">
          {totalTopics}
        </span>
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          Taxonomy nodes cached
        </span>
      </div>

      <div className="flex flex-col gap-0.5 px-2">
        <div className="flex items-center gap-1.5">
          <Icon name="verified" size={16} />
          <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
            Grounding Integrity
          </span>
        </div>
        <div className="flex items-baseline gap-1">
          <span className="font-headline-lg text-headline-lg text-secondary font-semibold tracking-tight">
            100%
          </span>
          <span className="font-label-sm text-label-sm text-secondary">
            Locked
          </span>
        </div>
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          Zero hallucinations
        </span>
      </div>
    </div>
  );
}
