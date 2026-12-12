import type { GeneratedQuestionItem, GenerationRun } from '@groundq/contracts';
import { Icon } from '../../app/components/ui';
import type { InferenceProvider } from '../../types/domain';

export interface CockpitSidebarProps {
  activeStreamQuestion: GeneratedQuestionItem | null;
  currentRun: GenerationRun | null;
  executionStep: number;
  isGenerating: boolean;
  onExportSpec: () => void;
  onOpenSavePreset: () => void;
  onStartGeneration: () => void;
  questionCount: number;
  recentRuns: GenerationRun[];
  selectedTopicsCount: number;
  strictDeduplication: boolean;
  targetModel: string;
  targetProvider: InferenceProvider;
  totalChunksCount: number;
}

export function CockpitSidebar({
  activeStreamQuestion,
  currentRun,
  executionStep,
  isGenerating,
  onExportSpec,
  onOpenSavePreset,
  onStartGeneration,
  questionCount,
  recentRuns,
  selectedTopicsCount,
  strictDeduplication,
  targetModel,
  targetProvider,
  totalChunksCount,
}: CockpitSidebarProps) {
  const estLatency =
    targetProvider === 'gemini' || targetProvider === 'groq'
      ? `~${Math.max(2, Math.round(questionCount * 0.4))}s`
      : Math.round((questionCount * 65) / 60) >= 2
        ? `~${Math.round((questionCount * 65) / 60)}m`
        : `~${questionCount * 65}s`;

  const progressDenom = Math.max(
    1,
    currentRun?.requested_count || questionCount,
  );
  const progressPct = Math.min(
    100,
    ((currentRun?.accepted_count ?? 0) / progressDenom) * 100,
  );

  return (
    <div className="xl:col-span-5 flex flex-col gap-6 min-w-0 xl:sticky xl:top-20">
      <div className="p-5 rounded bg-surface-container-lowest shadow-md flex flex-col gap-4 border border-outline-variant/30">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider">
              Cockpit Controller
            </span>
            <h2 className="font-headline-md text-headline-md text-on-surface">
              Generation Blueprint Summary
            </h2>
          </div>
          <span className="px-2 py-1 rounded bg-secondary/15 text-secondary font-label-sm text-label-sm font-semibold flex items-center gap-1 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
            <span>Validated Spec</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 p-3 rounded bg-surface-container-low">
          <div className="flex flex-col">
            <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
              Target Output
            </span>
            <span className="font-headline-md text-headline-md text-on-surface font-bold">
              {questionCount} Questions
            </span>
          </div>
          <div className="flex flex-col">
            <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
              Est. Latency
            </span>
            <span className="font-headline-md text-headline-md text-on-surface font-bold">
              {estLatency}
            </span>
          </div>
          <div className="flex flex-col pt-1">
            <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
              Chunks In Scope
            </span>
            <span className="font-body-md text-body-md text-secondary font-bold">
              Full Syllabus ({totalChunksCount} Chunks Mapped)
            </span>
          </div>
          <div className="flex flex-col pt-1">
            <span className="font-label-sm text-label-sm text-on-surface-variant uppercase">
              Deduplication
            </span>
            <span className="font-body-md text-body-md text-on-surface font-bold">
              {strictDeduplication ? 'Strict (> 0.82)' : 'Permissive'}
            </span>
          </div>
        </div>

        <button
          className="w-full py-3.5 px-4 rounded bg-primary hover:bg-primary/90 text-on-primary font-headline-sm text-headline-sm flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={isGenerating || selectedTopicsCount === 0}
          onClick={onStartGeneration}
          type="button"
        >
          <Icon name="spark" size={18} />
          <span>
            {isGenerating
              ? `Synthesizing (${currentRun?.accepted_count ?? 0} / ${questionCount})...`
              : `Generate ${questionCount} Questions from Blueprint`}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-3">
          <button
            className="px-3 py-2 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm flex items-center justify-center gap-1.5 transition-colors"
            onClick={onOpenSavePreset}
            type="button"
          >
            <Icon name="folder" size={14} />
            <span>Save as Preset</span>
          </button>
          <button
            className="px-3 py-2 rounded bg-surface-container hover:bg-surface-container-high text-on-surface font-label-sm text-label-sm flex items-center justify-center gap-1.5 transition-colors"
            onClick={onExportSpec}
            type="button"
          >
            <Icon name="copy" size={14} />
            <span>Export Spec (.JSON)</span>
          </button>
        </div>
      </div>

      <div className="p-5 rounded bg-surface-container-lowest shadow-sm flex flex-col gap-4 border border-outline-variant/30">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="sliders" size={16} />
            <h3 className="font-headline-sm text-headline-sm text-on-surface">
              Synthesis Pipeline Execution
            </h3>
          </div>
          <span
            className={`font-label-sm text-label-sm px-2 py-0.5 rounded ${
              isGenerating
                ? 'bg-primary/10 text-primary font-bold'
                : currentRun?.status === 'COMPLETED'
                  ? 'bg-secondary/15 text-secondary font-bold'
                  : currentRun?.status === 'FAILED'
                    ? 'bg-error/15 text-error font-bold'
                    : currentRun?.status === 'NEEDS_REVIEW'
                      ? 'bg-amber-500/15 text-amber-700 font-bold'
                      : 'bg-surface-container text-on-surface-variant'
            }`}
          >
            {isGenerating ? 'Synthesizing' : currentRun?.status || 'Idle'}
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {[
            {
              doneLabel: '18ms',
              idleLabel: 'Ready',
              label: '1. Topic-Aware Chunk Retrieval',
              step: 1,
            },
            {
              doneLabel: '42ms',
              idleLabel: 'Queued',
              label: '2. Question Blueprint Planning',
              step: 2,
            },
            {
              doneLabel: currentRun
                ? `${currentRun.accepted_count} / ${questionCount} Generated`
                : 'Pending',
              idleLabel: 'Pending',
              label: `3. LLM Inference (${targetModel})`,
              step: 3,
            },
            {
              doneLabel: 'Verified',
              idleLabel: 'Queued',
              label: '4. Multi-Constraint Verification',
              step: 4,
            },
          ].map((s) => {
            const active = executionStep >= s.step;
            return (
              <div
                className={`flex items-center justify-between p-2 px-3 rounded font-body-sm text-body-sm ${
                  active
                    ? s.step === 3
                      ? 'bg-primary/10 text-primary font-bold'
                      : 'bg-secondary/10 text-secondary'
                    : 'bg-surface-container-low text-on-surface-variant'
                }`}
                key={s.step}
              >
                <div className="flex items-center gap-2">
                  <span>{active ? (s.step === 3 ? '⚡' : '✓') : '○'}</span>
                  <span>{s.label}</span>
                </div>
                <span className="font-label-sm text-label-sm">
                  {active ? s.doneLabel : s.idleLabel}
                </span>
              </div>
            );
          })}
        </div>

        {isGenerating ? (
          <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm text-primary font-bold flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
                <span>Live Synthesis in Progress</span>
              </span>
              <span className="font-mono text-xs font-semibold text-primary">
                {currentRun?.accepted_count ?? 0} / {progressDenom}
              </span>
            </div>
            <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-primary h-1.5 rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Synthesizing and multi-constraint verifying against corpus
              chunks...
            </p>
            {activeStreamQuestion && (
              <div className="p-2.5 rounded bg-surface-container-lowest border border-outline-variant/30 text-xs flex flex-col gap-1">
                <div className="flex items-center justify-between font-semibold text-primary">
                  <span>
                    Recent: {activeStreamQuestion.bloom_level} ·{' '}
                    {activeStreamQuestion.difficulty}
                  </span>
                  <span className="text-on-surface-variant text-[10px]">
                    {activeStreamQuestion.question_type}
                  </span>
                </div>
                <p className="line-clamp-2 text-on-surface font-normal">
                  {activeStreamQuestion.stem}
                </p>
              </div>
            )}
          </div>
        ) : currentRun?.status === 'FAILED' ? (
          <div className="p-4 rounded-xl bg-error/10 border border-error/30 flex flex-col gap-2 text-error">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm font-bold flex items-center gap-1.5">
                <Icon name="crossCircle" size={16} />
                <span>Generation Run Failed</span>
              </span>
              <span className="font-mono text-xs font-semibold">
                {currentRun.accepted_count} / {progressDenom} Saved
              </span>
            </div>
            <p className="font-body-sm text-xs text-error/90">
              {currentRun.error_message ||
                'The generation run encountered an error or model timeout.'}
            </p>
          </div>
        ) : currentRun?.status === 'NEEDS_REVIEW' ? (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col gap-2 text-amber-800">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm font-bold flex items-center gap-1.5">
                <Icon name="alert" size={16} />
                <span>Generation Completed with Items Needing Review</span>
              </span>
              <span className="font-mono text-xs font-semibold">
                {currentRun.accepted_count} Accepted ·{' '}
                {currentRun.review_count || 0} Need Review
              </span>
            </div>
            <p className="font-body-sm text-xs text-amber-700">
              {currentRun.error_message ||
                'Some questions could not be validated or exceeded duplicate thresholds.'}
            </p>
          </div>
        ) : currentRun?.status === 'COMPLETED' ? (
          <div className="p-4 rounded-xl bg-secondary/10 border border-secondary/30 flex flex-col gap-2 text-secondary">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm font-bold flex items-center gap-1.5">
                <Icon name="checkCircle" size={16} />
                <span>Generation Completed Successfully</span>
              </span>
              <span className="font-mono text-xs font-semibold">
                {currentRun.accepted_count} / {progressDenom} Questions
              </span>
            </div>
            <p className="font-body-sm text-xs text-secondary/90">
              All question items were synthesized, verified, and saved to the
              question bank.
            </p>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-surface-container-low border border-outline-variant/20 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm text-on-surface font-semibold flex items-center gap-1.5">
                <Icon name="verified" size={14} />
                <span>Ready for Synthesis</span>
              </span>
              <span className="font-label-sm text-label-sm text-on-surface-variant">
                Target: {questionCount} Qs
              </span>
            </div>
            <p className="font-body-sm text-body-sm text-on-surface-variant text-xs">
              {targetProvider === 'ollama'
                ? 'Local Ollama synthesis runs on-device without cloud APIs. On CPU, inference takes ~1–3 minutes per question sequentially.'
                : 'Adjust your target volume and topic balance above, then click synthesize.'}
            </p>
          </div>
        )}
      </div>

      <div className="p-5 rounded bg-surface-container-lowest shadow-sm flex flex-col gap-3 border border-outline-variant/30">
        <div className="flex items-center justify-between">
          <h3 className="font-headline-sm text-headline-sm text-on-surface">
            Recent Generation Batches
          </h3>
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            This Project
          </span>
        </div>

        <div className="flex flex-col gap-2 font-body-sm text-body-sm">
          {recentRuns.length === 0 ? (
            <div className="p-3 text-center text-on-surface-variant text-body-sm">
              No generation batches yet. Click generate above to synthesize your
              first batch.
            </div>
          ) : (
            recentRuns.slice(0, 5).map((run, idx) => (
              <div
                className="p-3 rounded bg-surface-container-low hover:bg-surface-container flex items-center justify-between transition-colors"
                key={run.id}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-on-surface">
                      Batch #{recentRuns.length - idx}
                    </span>
                    <span
                      className={`font-label-sm text-label-sm px-1.5 py-0.5 rounded font-semibold ${
                        run.status === 'COMPLETED'
                          ? 'bg-secondary/15 text-secondary'
                          : run.status === 'FAILED'
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-primary/10 text-primary'
                      }`}
                    >
                      {run.status === 'COMPLETED' ? '100% Passed' : run.status}
                    </span>
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface-variant">
                    {run.accepted_count} Questions · {run.model_name}
                  </span>
                </div>
                <span className="font-label-sm text-label-sm text-primary flex items-center gap-0.5">
                  <span>{run.accepted_count} Items</span>
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
