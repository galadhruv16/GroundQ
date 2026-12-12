import { useEffect, useState, type MutableRefObject } from 'react';
import { Icon } from '../../app/components/ui';
import { formatCountdown } from './practice-utils';

export interface MockExamTimerProps {
  initialSeconds: number;
  isActive: boolean;
  onExpire: () => void;
  resetKey: number;
  secondsRemainingRef: MutableRefObject<number>;
}

/**
 * Isolated countdown timer for Timed Mock Exam mode.
 * Owns its own 1-second tick interval so the rest of Practice Studio does not
 * re-render, re-bind keyboard listeners, or serialize sessionStorage every second.
 */
export function MockExamTimer({
  initialSeconds,
  isActive,
  onExpire,
  resetKey,
  secondsRemainingRef,
}: MockExamTimerProps) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const [isPaused, setIsPaused] = useState(false);

  // Sync when restored or reset
  useEffect(() => {
    setSeconds(initialSeconds);
    secondsRemainingRef.current = initialSeconds;
    setIsPaused(false);
  }, [initialSeconds, resetKey, secondsRemainingRef]);

  // Isolated 1s countdown interval
  useEffect(() => {
    if (!isActive || isPaused || seconds <= 0) return;

    const timerId = window.setInterval(() => {
      setSeconds((prev) => {
        const next = Math.max(0, prev - 1);
        secondsRemainingRef.current = next;
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [isActive, isPaused, seconds <= 0, secondsRemainingRef]);

  // Fire expiration side effect cleanly outside the state updater
  useEffect(() => {
    if (isActive && seconds === 0) {
      onExpire();
    }
  }, [isActive, seconds, onExpire]);

  if (!isActive) return null;

  return (
    <div className="flex items-center space-x-1.5 px-3 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] font-mono text-xs text-[#0f172a]">
      <Icon name="timer" size={14} />
      <span className="tabular-nums font-bold tracking-tight">
        {formatCountdown(seconds)}
      </span>
      <button
        aria-label={isPaused ? 'Resume Timer' : 'Pause Timer'}
        className="ml-1 text-[#64748b] hover:text-[#0f172a] transition-colors"
        onClick={() => setIsPaused((prev) => !prev)}
        title={isPaused ? 'Resume Timer' : 'Pause Timer'}
        type="button"
      >
        <Icon name={isPaused ? 'play' : 'pause'} size={13} />
      </button>
    </div>
  );
}
