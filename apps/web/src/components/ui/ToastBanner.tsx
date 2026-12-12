import { Icon } from '../../app/components/ui';
import type { ToastState } from '../../hooks/useToast';

export interface ToastBannerProps {
  onDismiss?: () => void;
  toast: ToastState | null;
}

const VARIANT_STYLES: Record<ToastState['variant'], string> = {
  error: 'bg-error-container text-on-error-container border-error/40',
  info: 'bg-inverse-surface text-inverse-on-surface border-outline/40',
  success: 'bg-secondary text-on-secondary border-secondary/40',
};

export function ToastBanner({ onDismiss, toast }: ToastBannerProps) {
  if (!toast) return null;

  return (
    <div
      aria-live="polite"
      className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-lg border shadow-xl max-w-md text-xs font-medium ${VARIANT_STYLES[toast.variant]}`}
      role="status"
    >
      <Icon
        name={
          toast.variant === 'error'
            ? 'alert'
            : toast.variant === 'success'
              ? 'checkCircle'
              : 'verified'
        }
        size={15}
      />
      <span className="flex-1 leading-relaxed">{toast.message}</span>
      {onDismiss && (
        <button
          aria-label="Dismiss notification"
          className="opacity-75 hover:opacity-100 transition-opacity p-0.5"
          onClick={onDismiss}
          type="button"
        >
          <Icon name="close" size={14} />
        </button>
      )}
    </div>
  );
}
