import { useCallback, useEffect, useRef, useState } from 'react';

export type ToastVariant = 'error' | 'info' | 'success';

export interface ToastState {
  message: string;
  variant: ToastVariant;
}

/**
 * Timer-safe toast hook that cancels previous timers when a new toast arrives
 * and cleans up pending timeouts on unmount.
 */
export function useToast(defaultDurationMs = 4000) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      variant: ToastVariant = 'info',
      durationMs = defaultDurationMs,
    ) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setToast({ message, variant });
      timerRef.current = setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, durationMs);
    },
    [defaultDurationMs],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return {
    dismissToast,
    showToast,
    toast,
    toastMessage: toast?.message ?? null,
  };
}
