import type { ReactNode } from 'react';
import { useEscapeKey } from '../../hooks/useEscapeKey';

export interface ModalProps {
  ariaLabel?: string;
  ariaLabelledBy?: string;
  children: ReactNode;
  containerClassName?: string;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Accessible modal dialog with backdrop click and Escape-key dismissal.
 */
export function Modal({
  ariaLabel,
  ariaLabelledBy,
  children,
  containerClassName = 'w-full max-w-lg',
  isOpen,
  onClose,
}: ModalProps) {
  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <div
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 backdrop-blur-sm p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="dialog"
    >
      <div
        className={`bg-surface-container-lowest border border-outline-variant/60 rounded-xl shadow-2xl overflow-hidden ${containerClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
