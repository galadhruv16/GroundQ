import { useEffect, useState } from 'react';

export interface VolumeSectionProps {
  onQuestionCountChange: (count: number) => void;
  questionCount: number;
}

const QUICK_COUNTS = [5, 10, 15, 25, 30, 50, 75, 100];

export function VolumeSection({
  onQuestionCountChange,
  questionCount,
}: VolumeSectionProps) {
  const [draftCount, setDraftCount] = useState(String(questionCount));

  useEffect(() => {
    setDraftCount(String(questionCount));
  }, [questionCount]);

  const commitDraft = (raw: string) => {
    const parsed = parseInt(raw, 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(1, Math.min(100, parsed));
      onQuestionCountChange(clamped);
      setDraftCount(String(clamped));
    } else {
      setDraftCount(String(questionCount));
    }
  };

  return (
    <section className="p-5 rounded bg-surface-container-lowest shadow-sm flex flex-col gap-4 border border-primary/20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 bg-surface-container-low p-3 rounded">
        <div>
          <span className="font-label-sm text-label-sm text-primary font-bold uppercase tracking-wider">
            Batch Volume Matrix
          </span>
          <h2 className="font-headline-md text-headline-md text-on-surface">
            Target Question Volume
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-label-sm text-label-sm text-on-surface-variant font-medium">
            Target Output:
          </span>
          <span className="px-3 py-1 rounded bg-primary text-on-primary font-headline-sm text-headline-sm font-bold">
            {questionCount} Questions
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <span className="font-body-sm text-body-sm text-on-surface-variant">
            Choose the total number of questions to synthesize for this
            examination batch. Scalable up to 100 questions.
          </span>
          <div className="flex items-center gap-2">
            <label
              className="text-xs text-on-surface-variant font-medium"
              htmlFor="direct-question-count"
            >
              Custom:
            </label>
            <input
              aria-label="Direct question count input"
              className="w-16 px-2 py-1 text-center font-bold text-sm rounded border border-outline-variant bg-surface text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              id="direct-question-count"
              max={100}
              min={1}
              onBlur={() => commitDraft(draftCount)}
              onChange={(e) => {
                const raw = e.target.value;
                setDraftCount(raw);
                if (raw.trim() !== '') {
                  const parsed = parseInt(raw, 10);
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 100) {
                    onQuestionCountChange(parsed);
                  }
                }
              }}
              type="number"
              value={draftCount}
            />
          </div>
        </div>

        <div className="flex items-center gap-4 pt-1">
          <span className="text-xs text-on-surface-variant font-semibold">
            5
          </span>
          <input
            aria-label="Question count range slider"
            className="flex-1 accent-primary cursor-pointer h-2 bg-surface-container rounded-lg"
            max={100}
            min={5}
            onChange={(e) =>
              onQuestionCountChange(parseInt(e.target.value, 10))
            }
            step={5}
            type="range"
            value={Math.max(5, questionCount)}
          />
          <span className="text-xs text-on-surface-variant font-semibold">
            100
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap pt-1">
          <span className="text-xs text-on-surface-variant font-medium mr-1">
            Quick Presets:
          </span>
          {QUICK_COUNTS.map((count) => (
            <button
              className={`px-3 py-1 rounded text-xs font-semibold transition-all ${
                questionCount === count
                  ? 'bg-primary text-on-primary shadow-sm scale-105'
                  : 'bg-surface-container-low hover:bg-surface-container text-on-surface-variant'
              }`}
              key={count}
              onClick={() => onQuestionCountChange(count)}
              type="button"
            >
              {count} Qs
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
