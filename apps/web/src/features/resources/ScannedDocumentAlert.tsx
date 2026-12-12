import { Icon } from '../../app/components/ui';
import type { ResourceItem } from '../../types/domain';

export interface ScannedDocumentAlertProps {
  onDismiss: () => void;
  onUploadClick: () => void;
  resource: ResourceItem;
}

export function ScannedDocumentAlert({
  onDismiss,
  onUploadClick,
  resource,
}: ScannedDocumentAlertProps) {
  return (
    <div className="w-full bg-surface-container-lowest rounded p-4 shadow-sm flex flex-col gap-3 border border-error/20">
      <div className="flex items-start gap-3 bg-error-container/30 p-4 rounded">
        <div className="text-error mt-0.5">
          <Icon name="alert" size={24} />
        </div>
        <div className="flex-1">
          <h3 className="font-headline-sm text-headline-sm text-error font-semibold">
            Corpus Ingestion Blocked: Unreadable Document Detected
          </h3>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Document{' '}
            <code className="font-label-sm text-label-sm text-on-surface bg-surface-container px-1 py-0.5 rounded font-mono font-bold">
              {resource.original_filename || 'Uploaded Document'}
            </code>{' '}
            contains scanned images or handwritten text. Local OCR is not
            available in GroundQ. Please upload a selectable digital text
            document (PDF with selectable text, DOCX, or PPTX).
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 font-body-sm text-body-sm">
            <button
              className="px-3 py-1.5 rounded bg-error text-on-error font-medium hover:opacity-90 transition-all flex items-center gap-1.5"
              onClick={onUploadClick}
              type="button"
            >
              <Icon name="upload" size={14} />
              <span>Upload new resource</span>
            </button>
            <button
              className="px-3 py-1.5 rounded bg-surface-container text-on-surface hover:bg-surface-container-high transition-all"
              onClick={onDismiss}
              type="button"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
