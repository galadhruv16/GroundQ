import { Icon } from '../../app/components/ui';
import type { ResourceItem } from '../../types/domain';
import { formatBytes } from './useProjectResources';

export interface ResourcesTableProps {
  analyzingPyqResourceId: string | null;
  onAnalyzePyq: (resource: ResourceItem) => void;
  onArchive: (id: string) => void;
  onCancelProcessing: (id: string) => void;
  onSelectResource: (resource: ResourceItem) => void;
  onStartProcessing: (id: string) => void;
  resources: ResourceItem[];
  totalBytes: number;
}

export function ResourcesTable({
  analyzingPyqResourceId,
  onAnalyzePyq,
  onArchive,
  onCancelProcessing,
  onSelectResource,
  onStartProcessing,
  resources,
  totalBytes,
}: ResourcesTableProps) {
  return (
    <div className="w-full bg-surface-container-lowest rounded shadow-sm overflow-hidden flex flex-col border border-outline-variant/30">
      <div className="overflow-x-auto w-full">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider border-b border-outline-variant/30">
              <th className="py-2.5 px-4" scope="col">
                Resource Name &amp; Cryptographic Fingerprint
              </th>
              <th className="py-2.5 px-4" scope="col">
                Type
              </th>
              <th className="py-2.5 px-4" scope="col">
                Pages
              </th>
              <th className="py-2.5 px-4" scope="col">
                Size
              </th>
              <th className="py-2.5 px-4 min-w-[280px]" scope="col">
                Status &amp; Verification Evidence
              </th>
              <th className="py-2.5 px-4 text-right" scope="col">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container font-body-sm text-body-sm">
            {resources.map((res) => {
              const isReady = res.status === 'READY';
              const isProcessing = res.status === 'PROCESSING';
              const isReadyToProcess = res.status === 'READY_TO_PROCESS';
              const isFailed = res.status === 'FAILED';

              const filename = res.original_filename || '';
              const ext = filename.split('.').pop()?.toLowerCase() || 'pdf';
              const isPptx =
                ext === 'pptx' ||
                ext === 'ppt' ||
                res.resource_kind === 'PRESENTATION';
              const isDocx = ext === 'docx' || ext === 'doc';
              const isImage = ['png', 'jpg', 'jpeg', 'webp'].includes(ext);
              const isVisionOcr = Boolean(
                res.metadata?.ocr_applied ||
                res.metadata?.reason === 'SCANNED_OR_HANDWRITTEN_PDF',
              );

              return (
                <tr
                  className={`hover:bg-surface-container-low/60 transition-colors group cursor-pointer ${
                    isProcessing ? 'bg-primary/5' : ''
                  } ${isFailed ? 'bg-error-container/10' : ''}`}
                  key={res.id}
                  onClick={() => onSelectResource(res)}
                >
                  <td className="py-3 px-4">
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`w-8 h-8 rounded flex items-center justify-center shrink-0 mt-0.5 ${
                          isProcessing
                            ? 'bg-primary text-on-primary animate-pulse'
                            : isFailed
                              ? 'bg-error-container text-error'
                              : isPptx
                                ? 'bg-amber-500/15 text-amber-700'
                                : isImage
                                  ? 'bg-emerald-500/15 text-emerald-700'
                                  : isDocx
                                    ? 'bg-blue-500/15 text-blue-700'
                                    : 'bg-primary/10 text-primary'
                        }`}
                      >
                        <Icon
                          name={
                            isProcessing
                              ? 'refresh'
                              : isFailed
                                ? 'alert'
                                : isPptx
                                  ? 'layers'
                                  : isImage
                                    ? 'chart'
                                    : isDocx
                                      ? 'file'
                                      : 'pdf'
                          }
                          size={18}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium text-on-surface group-hover:text-primary transition-colors flex items-center gap-1.5 flex-wrap">
                          <span className="truncate">
                            {res.original_filename}
                          </span>
                          {isPptx && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-800 border border-amber-500/25">
                              PPTX
                            </span>
                          )}
                          {isImage && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-800 border border-emerald-500/25">
                              IMAGE
                            </span>
                          )}
                          {isDocx && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500/15 text-blue-800 border border-blue-500/25">
                              DOCX
                            </span>
                          )}
                          {isVisionOcr && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-800 border border-purple-500/30">
                              ✦ VISION OCR
                            </span>
                          )}
                          {isReady && (
                            <span
                              className="text-secondary"
                              title="Grounding anchors active"
                            >
                              <Icon name="check" size={14} />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 font-label-sm text-label-sm text-on-surface-variant mt-0.5">
                          <span className="text-outline">SHA-256:</span>
                          <code className="text-on-surface">
                            {(res.checksum_sha256 || res.id || 'pending').slice(
                              0,
                              8,
                            )}
                            ..
                          </code>
                          <span>•</span>
                          <span>
                            {res.created_at
                              ? new Date(res.created_at).toLocaleDateString()
                              : 'Recent'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded font-label-sm text-label-sm font-semibold ${
                        res.resource_kind === 'PYQ'
                          ? 'bg-purple-500/15 text-purple-700 border border-purple-500/25'
                          : res.resource_kind === 'PRESENTATION' ||
                              res.resource_kind === 'SYLLABUS'
                            ? 'bg-amber-500/15 text-amber-700 border border-amber-500/25'
                            : 'bg-surface-container text-on-surface'
                      }`}
                    >
                      {res.resource_kind === 'PYQ'
                        ? 'PYQ Exam Paper'
                        : (res.resource_kind || 'STUDY_MATERIAL').replace(
                            '_',
                            ' ',
                          )}
                    </span>
                  </td>

                  <td className="py-3 px-4 font-label-sm text-label-sm text-on-surface whitespace-nowrap">
                    {res.page_count ? (
                      isPptx ? (
                        `${res.page_count} slides`
                      ) : isImage ? (
                        '1 image'
                      ) : (
                        `${res.page_count} pp`
                      )
                    ) : isProcessing ? (
                      <span className="italic text-outline">Reading...</span>
                    ) : (
                      '—'
                    )}
                  </td>

                  <td className="py-3 px-4 font-label-sm text-label-sm text-on-surface-variant whitespace-nowrap">
                    {formatBytes(res.file_size_bytes)}
                  </td>

                  <td className="py-3 px-4">
                    {isReady && (
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-secondary-container/50 text-secondary font-label-sm text-label-sm font-semibold">
                            <Icon name="check" size={12} />
                            READY
                          </span>
                          <span className="font-label-sm text-label-sm text-on-surface-variant">
                            {isVisionOcr
                              ? 'Vision Multimodal OCR'
                              : isPptx
                                ? 'Slide Parser'
                                : isDocx
                                  ? 'DOCX Parser'
                                  : 'Digital Parser'}
                          </span>
                        </div>
                        <div className="text-label-sm font-label-sm text-on-surface-variant">
                          {res.evidence_summary}
                        </div>
                      </div>
                    )}

                    {isProcessing && (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary text-on-primary font-label-sm text-label-sm font-semibold">
                            PROCESSING
                          </span>
                          <span className="font-label-sm text-label-sm text-primary font-medium">
                            {res.processing_stage}
                          </span>
                        </div>
                        <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
                          <div className="bg-primary h-1.5 rounded-full w-[65%] transition-all animate-pulse" />
                        </div>
                      </div>
                    )}

                    {isReadyToProcess && (
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-container-high text-on-surface font-label-sm text-label-sm font-semibold">
                            <Icon name="pause" size={12} />
                            READY TO PROCESS
                          </span>
                        </div>
                        <div className="text-label-sm font-label-sm text-on-surface-variant">
                          Uploaded · Manual start required
                        </div>
                      </div>
                    )}

                    {isFailed && (
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-error text-on-error font-label-sm text-label-sm font-semibold">
                            <Icon name="alert" size={12} />
                            FAILED
                          </span>
                          <span className="font-label-sm text-label-sm text-error font-medium truncate max-w-[200px]">
                            {res.failure_reason?.split('.')[0] ?? 'Error'}
                          </span>
                        </div>
                        <div className="text-label-sm font-label-sm text-on-error-container line-clamp-1">
                          {res.evidence_summary}
                        </div>
                      </div>
                    )}
                  </td>

                  <td
                    className="py-3 px-4 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      {isReady && (
                        <>
                          {res.resource_kind === 'PYQ' && (
                            <button
                              className="px-2.5 py-1 rounded bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 font-label-sm text-label-sm font-semibold transition-all flex items-center gap-1 border border-purple-500/25 disabled:opacity-50"
                              disabled={analyzingPyqResourceId === res.id}
                              onClick={() => onAnalyzePyq(res)}
                              type="button"
                            >
                              <Icon
                                name={
                                  analyzingPyqResourceId === res.id
                                    ? 'refresh'
                                    : 'chart'
                                }
                                size={14}
                              />
                              <span>
                                {analyzingPyqResourceId === res.id
                                  ? 'Analyzing...'
                                  : 'Analyze Blueprint'}
                              </span>
                            </button>
                          )}
                          <button
                            className="px-2.5 py-1 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm transition-all"
                            onClick={() => onSelectResource(res)}
                            type="button"
                          >
                            View details
                          </button>
                          <button
                            aria-label="Reprocess chunks"
                            className="p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all"
                            onClick={() => onStartProcessing(res.id)}
                            type="button"
                          >
                            <Icon name="replay" size={16} />
                          </button>
                          <button
                            aria-label="Archive resource"
                            className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-surface-container transition-all"
                            onClick={() => onArchive(res.id)}
                            type="button"
                          >
                            <Icon name="archive" size={16} />
                          </button>
                        </>
                      )}

                      {isProcessing && (
                        <button
                          className="px-2.5 py-1 rounded bg-surface-container text-error hover:bg-error-container hover:text-on-error-container font-label-sm text-label-sm transition-all"
                          onClick={() => onCancelProcessing(res.id)}
                          type="button"
                        >
                          Cancel
                        </button>
                      )}

                      {isReadyToProcess && (
                        <>
                          <button
                            className="px-3 py-1 rounded bg-primary text-on-primary hover:opacity-95 font-label-sm text-label-sm font-medium shadow-sm transition-all"
                            onClick={() => onStartProcessing(res.id)}
                            type="button"
                          >
                            Start processing
                          </button>
                          <button
                            aria-label="Delete staged resource"
                            className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-surface-container transition-all"
                            onClick={() => onArchive(res.id)}
                            type="button"
                          >
                            <Icon name="delete" size={16} />
                          </button>
                        </>
                      )}

                      {isFailed && (
                        <>
                          <button
                            className="px-2.5 py-1 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm transition-all"
                            onClick={() => onSelectResource(res)}
                            type="button"
                          >
                            View details
                          </button>
                          <button
                            className="px-2.5 py-1 rounded bg-surface-container-lowest text-error hover:bg-error-container hover:text-on-error-container font-label-sm text-label-sm transition-all"
                            onClick={() => onStartProcessing(res.id)}
                            type="button"
                          >
                            Retry
                          </button>
                          <button
                            aria-label="Archive failed resource"
                            className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-surface-container transition-all"
                            onClick={() => onArchive(res.id)}
                            type="button"
                          >
                            <Icon name="archive" size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-2.5 bg-surface-container-low flex flex-col sm:flex-row items-center justify-between gap-2 text-label-sm font-label-sm text-on-surface-variant border-t border-outline-variant/30">
        <div className="flex items-center gap-1.5">
          <Icon name="verified" size={16} />
          <span>
            Deterministic Parser v1.4.2 Active · Zero-LLM Token Cost for Storage
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span>
            Storage consumed:{' '}
            <strong className="text-on-surface">
              {formatBytes(totalBytes)}
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
}
