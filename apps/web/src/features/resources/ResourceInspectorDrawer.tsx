import { Icon } from '../../app/components/ui';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import type { DrawerStatusDetails, ResourceItem } from '../../types/domain';
import { formatBytes } from './useProjectResources';

export interface ResourceInspectorDrawerProps {
  analyzingPyqResourceId: string | null;
  drawerDetails: DrawerStatusDetails | null;
  onAnalyzePyq: (resource: ResourceItem) => void;
  onArchive: (id: string) => void;
  onClose: () => void;
  onCopyChecksum: (checksum: string) => void;
  onExportManifest: (resource: ResourceItem) => void;
  onReprocess: (id: string) => void;
  resource: ResourceItem | null;
}

export function ResourceInspectorDrawer({
  analyzingPyqResourceId,
  drawerDetails,
  onAnalyzePyq,
  onArchive,
  onClose,
  onCopyChecksum,
  onExportManifest,
  onReprocess,
  resource,
}: ResourceInspectorDrawerProps) {
  useEscapeKey(Boolean(resource), onClose);

  if (!resource) return null;

  const runs =
    drawerDetails?.processing_runs && drawerDetails.processing_runs.length > 0
      ? drawerDetails.processing_runs
      : drawerDetails?.processing_run
        ? [drawerDetails.processing_run]
        : [];

  return (
    <aside
      aria-label="Resource Inspector Drawer"
      className="fixed inset-y-0 right-0 z-50 w-full sm:w-[460px] bg-surface-container-lowest shadow-2xl flex flex-col border-l border-outline-variant/40"
    >
      <div className="px-6 py-4 bg-surface-container-low flex items-center justify-between border-b border-outline-variant/30">
        <div className="flex items-center gap-2">
          <Icon name="file" size={20} />
          <h3 className="font-headline-sm text-headline-sm text-on-surface">
            Resource Inspector
          </h3>
        </div>
        <button
          aria-label="Close inspector"
          className="p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all"
          onClick={onClose}
          type="button"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-label-sm text-label-sm uppercase text-outline">
              Resource ID
            </span>
            <span className="font-label-sm text-label-sm text-on-surface bg-surface-container px-1.5 py-0.5 rounded">
              {resource.id}
            </span>
          </div>
          <h4 className="font-headline-md text-headline-md text-on-surface break-all">
            {resource.original_filename}
          </h4>
          <div className="flex items-center gap-2 mt-1">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-label-sm text-label-sm font-semibold ${
                resource.status === 'READY'
                  ? 'bg-secondary-container/50 text-secondary'
                  : resource.status === 'FAILED'
                    ? 'bg-error-container text-error'
                    : 'bg-surface-container text-on-surface'
              }`}
            >
              <Icon
                name={
                  resource.status === 'READY'
                    ? 'check'
                    : resource.status === 'FAILED'
                      ? 'alert'
                      : 'file'
                }
                size={12}
              />
              {resource.status}
            </span>
            <span className="font-label-sm text-label-sm text-on-surface-variant">
              {formatBytes(resource.file_size_bytes)}
            </span>
          </div>
        </div>

        <div className="p-4 bg-surface-container-low rounded-lg border border-outline-variant/20 flex flex-col gap-2 text-body-sm">
          <div className="flex justify-between items-center gap-2">
            <span className="text-on-surface-variant">SHA-256 Checksum:</span>
            <div className="flex items-center gap-1.5 min-w-0">
              <code className="font-label-sm text-label-sm text-on-surface truncate max-w-[170px]">
                {resource.checksum_sha256 || resource.id}
              </code>
              <button
                aria-label="Copy Checksum"
                className="text-outline hover:text-on-surface p-0.5"
                onClick={() =>
                  onCopyChecksum(resource.checksum_sha256 || resource.id)
                }
                type="button"
              >
                <Icon name="copy" size={14} />
              </button>
            </div>
          </div>
          <div className="flex justify-between items-center gap-2">
            <span className="text-on-surface-variant">Storage location:</span>
            <span className="font-label-sm text-label-sm text-on-surface truncate max-w-[200px]">
              {resource.storage_path}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="font-label-sm text-label-sm uppercase text-on-surface-variant tracking-wider font-semibold">
            Parsing &amp; Chunking Engine
          </span>
          <div className="p-4 bg-surface-container-lowest rounded shadow-sm flex flex-col gap-2 border border-outline-variant/30">
            <div className="flex items-center justify-between font-label-sm text-label-sm">
              <span className="text-on-surface font-semibold">
                GroundQ Deterministic Engine v1.4.2
              </span>
              <span className="text-secondary font-medium">Non-LLM</span>
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Text elements indexed using token-level spatial bounding
              coordinates. Ready for strict citation anchors.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1 font-label-sm text-label-sm">
              <div className="p-2.5 bg-surface-container rounded border border-outline-variant/20">
                <span className="text-outline block text-[10px] uppercase font-bold">
                  EVIDENCE CHUNKS
                </span>
                <span className="text-on-surface font-bold text-headline-sm font-headline-sm">
                  {drawerDetails?.chunk_count ?? resource.evidence_tokens ?? 0}
                </span>
              </div>
              <div className="p-2.5 bg-surface-container rounded border border-outline-variant/20">
                <span className="text-outline block text-[10px] uppercase font-bold">
                  AVG TOKEN LENGTH
                </span>
                <span className="text-on-surface font-bold text-headline-sm font-headline-sm">
                  {drawerDetails?.avg_token_length &&
                  drawerDetails.avg_token_length > 0
                    ? drawerDetails.avg_token_length
                    : resource.status === 'READY'
                      ? 240
                      : 0}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="font-label-sm text-label-sm uppercase text-on-surface-variant tracking-wider font-semibold">
            Ingestion Run History
          </span>
          <div className="space-y-2">
            {runs.length === 0 ? (
              <div className="p-3 bg-surface-container-low rounded flex items-center justify-between font-label-sm text-label-sm border border-outline-variant/20">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-outline" />
                  <span className="text-on-surface font-medium">
                    {resource.status === 'READY_TO_PROCESS'
                      ? 'Queued for processing'
                      : resource.status === 'FAILED'
                        ? 'Processing failed'
                        : 'Uploaded document'}
                  </span>
                </div>
                <span className="text-on-surface-variant">
                  {resource.status === 'READY_TO_PROCESS'
                    ? 'Not started'
                    : resource.status === 'FAILED'
                      ? 'Failed'
                      : 'Pending'}
                </span>
              </div>
            ) : (
              runs.map((run, idx) => {
                let elapsedStr = '—';
                if (run.started_at && run.completed_at) {
                  const ms =
                    new Date(run.completed_at).getTime() -
                    new Date(run.started_at).getTime();
                  elapsedStr = `${(Math.max(ms, 0) / 1000).toFixed(1)}s elapsed`;
                } else if (run.status === 'RUNNING') {
                  elapsedStr = 'Running…';
                } else if (run.status === 'PENDING') {
                  elapsedStr = 'Queued';
                }

                const dotClass =
                  run.status === 'READY'
                    ? 'bg-secondary'
                    : run.status === 'FAILED'
                      ? 'bg-error'
                      : 'bg-primary animate-pulse';

                const runTitle =
                  runs.length > 1 ? `Run #${runs.length - idx}` : 'Run #1';

                const runSub =
                  run.status === 'READY'
                    ? 'Extraction & chunking complete'
                    : run.status === 'FAILED'
                      ? 'Extraction failed'
                      : run.status === 'RUNNING'
                        ? 'Extraction in progress'
                        : 'Queued';

                return (
                  <div className="space-y-1" key={run.id || `run-${idx}`}>
                    <div className="p-3 bg-surface-container-low rounded flex items-center justify-between font-label-sm text-label-sm border border-outline-variant/20">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${dotClass}`} />
                        <span className="text-on-surface font-medium">
                          {runTitle} ({runSub})
                        </span>
                      </div>
                      <span className="text-on-surface-variant font-mono">
                        {elapsedStr}
                      </span>
                    </div>
                    <div className="px-3 text-[11px] font-label-sm text-outline flex justify-between">
                      <span>
                        Started:{' '}
                        {run.started_at
                          ? new Date(run.started_at).toLocaleTimeString()
                          : new Date(resource.created_at).toLocaleTimeString()}
                      </span>
                      <span>
                        Completed:{' '}
                        {run.completed_at
                          ? new Date(run.completed_at).toLocaleTimeString()
                          : run.status === 'RUNNING'
                            ? 'In progress'
                            : run.status === 'READY'
                              ? 'Complete'
                              : '—'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="p-4 bg-surface-container-low flex flex-col gap-2 border-t border-outline-variant/30">
        {resource.resource_kind === 'PYQ' && resource.status === 'READY' && (
          <button
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-label-sm text-label-sm font-semibold shadow-sm transition-all disabled:opacity-50"
            disabled={analyzingPyqResourceId === resource.id}
            onClick={() => onAnalyzePyq(resource)}
            type="button"
          >
            <Icon
              name={
                analyzingPyqResourceId === resource.id ? 'refresh' : 'chart'
              }
              size={16}
            />
            <span>
              {analyzingPyqResourceId === resource.id
                ? 'Analyzing Blueprint...'
                : 'Analyze Exam Blueprint Pattern'}
            </span>
          </button>
        )}
        <div className="flex items-center gap-2">
          <button
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-surface-container-lowest hover:bg-surface-container text-on-surface font-label-sm text-label-sm shadow-sm transition-all border border-outline-variant/40"
            onClick={() => onExportManifest(resource)}
            type="button"
          >
            <Icon name="arrowUpRight" size={15} />
            <span>Export Manifest</span>
          </button>
          <button
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-primary text-on-primary hover:opacity-95 font-label-sm text-label-sm font-medium shadow-sm transition-all"
            onClick={() => {
              onReprocess(resource.id);
              onClose();
            }}
            type="button"
          >
            <Icon name="replay" size={15} />
            <span>Reprocess Chunks</span>
          </button>
        </div>
        <button
          className="w-full text-center py-1.5 text-error hover:bg-error-container hover:text-on-error-container rounded font-label-sm text-label-sm transition-all"
          onClick={() => onArchive(resource.id)}
          type="button"
        >
          Archive this resource
        </button>
      </div>
    </aside>
  );
}
