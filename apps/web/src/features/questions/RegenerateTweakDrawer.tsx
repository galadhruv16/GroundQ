import { useEffect, useState } from 'react';
import { Icon } from '../../app/components/ui';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { BLOOM_LEVELS } from '../../lib/domain-meta';
import type { QuestionItem } from '../../types/domain';

export interface RegenerateTweakDrawerProps {
  isOpen: boolean;
  isRegenerating: boolean;
  onBloomChange: (slug: string) => void;
  onCancel?: () => void;
  onClose: () => void;
  onDifficultyChange: (diff: string) => void;
  onEngineChange: (engine: string) => void;
  onExecute: () => void;
  onGuidanceChange: (val: string) => void;
  tweakBloom: string;
  tweakDifficulty: string;
  tweakEngine: string;
  tweakError: string | null;
  tweakGuidance: string;
  tweakQuestion: QuestionItem | null;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function RegenerateTweakDrawer({
  isOpen,
  isRegenerating,
  onBloomChange,
  onCancel,
  onClose,
  onDifficultyChange,
  onEngineChange,
  onExecute,
  onGuidanceChange,
  tweakBloom,
  tweakDifficulty,
  tweakEngine,
  tweakError,
  tweakGuidance,
  tweakQuestion,
}: RegenerateTweakDrawerProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isRegenerating) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRegenerating]);

  useEscapeKey(isOpen && !isRegenerating, onClose);

  if (!isOpen || !tweakQuestion) return null;

  const sRef = tweakQuestion.current_version?.question_source_refs?.[0];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
        onClick={() => !isRegenerating && onClose()}
      />

      <div
        aria-label="Targeted Regeneration"
        aria-modal="true"
        className="relative w-full max-w-lg bg-white h-full shadow-2xl flex flex-col z-50 border-l border-[#e2e8f0]"
        role="dialog"
      >
        <div className="h-16 px-6 border-b border-[#e2e8f0] bg-white flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#eef2ff] text-[#3157d5] flex items-center justify-center font-bold">
              <Icon name="spark" size={18} />
            </div>
            <div>
              <h3 className="font-serif text-base font-semibold text-[#0f172a] flex items-center space-x-2">
                <span>Targeted Regeneration</span>
                <span className="font-mono text-xs font-bold text-[#3157d5] bg-[#eef2ff] border border-[#3157d5]/30 px-2 py-0.5 rounded">
                  #{String(tweakQuestion.sort_order || 1).padStart(2, '0')}
                </span>
              </h3>
              <p className="text-xs text-[#64748b] font-mono">
                Replaces question in place anchored strictly to source chunk
              </p>
            </div>
          </div>
          <button
            aria-label="Close drawer"
            className="text-[#64748b] hover:text-[#0f172a] p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            disabled={isRegenerating}
            onClick={onClose}
            type="button"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-[#fbf8fc]">
          <div className="p-3.5 rounded-lg bg-white border border-[#e2e8f0] shadow-sm space-y-2 text-xs font-mono">
            {sRef ? (
              <div className="flex items-center space-x-2 text-[#334155]">
                <Icon name="file" size={14} />
                <span className="truncate font-semibold text-[#0f172a] max-w-[200px]">
                  {sRef.resource_chunks?.resources?.original_filename ||
                    'Source Document'}
                </span>
                {sRef.resource_chunks?.page_number != null && (
                  <>
                    <span className="text-[#cbd5e1]">•</span>
                    <span>Page {sRef.resource_chunks.page_number}</span>
                  </>
                )}
                <span className="text-[#cbd5e1]">•</span>
                <code className="text-[#3157d5] bg-[#eef2ff] px-1 py-0.5 rounded font-bold">
                  #{sRef.chunk_id}
                </code>
              </div>
            ) : (
              <div className="text-amber-700">
                Unverified / No source citation linked yet
              </div>
            )}
            <div className="flex items-center space-x-2 pt-1.5 border-t border-[#f1f5f9] text-[11px] text-emerald-700">
              <Icon name="verified" size={13} />
              <span>
                Deduplication Active · Cosine similarity lock (&lt;0.82)
                strictly enforced
              </span>
            </div>
          </div>

          {/* All 6 Bloom Levels (L1–L6 including Create) */}
          <div className="space-y-2">
            <span className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#64748b]">
              Target Cognitive Level (Bloom)
            </span>
            <div className="grid grid-cols-3 gap-1.5 font-mono text-xs">
              {BLOOM_LEVELS.map((b) => {
                const isActive = tweakBloom.toLowerCase() === b.slug;
                return (
                  <button
                    className={`py-2 px-3 rounded-lg border font-medium text-center transition-all ${
                      isActive
                        ? 'bg-[#3157d5] text-white border-[#3157d5] shadow-sm font-semibold'
                        : 'bg-white text-[#475569] border-[#cbd5e1] hover:border-[#3157d5] hover:bg-[#f8fafc]'
                    }`}
                    key={b.slug}
                    onClick={() => onBloomChange(b.slug)}
                    type="button"
                  >
                    {b.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#64748b]">
              Difficulty Calibration
            </span>
            <div className="grid grid-cols-3 gap-2 font-mono text-xs">
              {['EASY', 'MEDIUM', 'HARD'].map((diff) => {
                const isActive = tweakDifficulty.toUpperCase() === diff;
                return (
                  <button
                    className={`py-2 px-3 rounded-lg border font-medium text-center transition-all ${
                      isActive
                        ? diff === 'HARD'
                          ? 'bg-rose-600 text-white border-rose-600 shadow-sm font-semibold'
                          : diff === 'MEDIUM'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-sm font-semibold'
                            : 'bg-emerald-600 text-white border-emerald-600 shadow-sm font-semibold'
                        : 'bg-white text-[#475569] border-[#cbd5e1] hover:border-[#3157d5] hover:bg-[#f8fafc]'
                    }`}
                    key={diff}
                    onClick={() => onDifficultyChange(diff)}
                    type="button"
                  >
                    {diff.charAt(0) + diff.slice(1).toLowerCase()}
                  </button>
                );
              })}
            </div>
          </div>

          {tweakError && (
            <div
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-mono flex items-start space-x-2"
              role="alert"
            >
              <div className="shrink-0 mt-0.5">
                <Icon name="alert" size={14} />
              </div>
              <div className="flex-1 space-y-1">
                <div className="font-semibold uppercase tracking-wider text-[10px]">
                  Regeneration Error
                </div>
                <p className="font-sans leading-relaxed text-[#334155]">
                  {tweakError}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label
              className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#64748b]"
              htmlFor="tweak-engine-select"
            >
              AI Inference Engine &amp; Model
            </label>
            <select
              className="w-full bg-white border border-[#cbd5e1] rounded-lg p-2.5 text-xs text-[#0f172a] font-sans focus:border-[#3157d5] focus:outline-none shadow-sm"
              id="tweak-engine-select"
              onChange={(e) => onEngineChange(e.target.value)}
              value={tweakEngine}
            >
              <option value="ollama:mistral:latest">
                🖥️ Local Ollama — Mistral 7B (Default, ~1.5–2.5 min on CPU)
              </option>
              <option value="ollama:phi3:latest">
                ⚡ Local Ollama — Phi-3 3.8B (Fast Offline CPU)
              </option>
              <option value="gemini:gemini-flash-lite-latest">
                ⚡ Google Gemini Cloud Turbo (sub-2s latency, high fidelity)
              </option>
              <option value="groq:llama-3.3-70b-versatile">
                🚀 Groq Cloud Llama 3.3 70B (14,400 RPD high-speed cloud)
              </option>
            </select>
            {tweakEngine.startsWith('ollama:') && (
              <p className="text-[11px] text-[#64748b] leading-tight">
                {tweakEngine === 'ollama:mistral:latest'
                  ? 'Mistral 7B runs fully offline on CPU (~1.5–2.5 min per regeneration). Switch to Phi-3 3.8B for faster offline drafts, or use Cancel at any time.'
                  : 'Phi-3 3.8B runs fully offline on CPU with lower latency than 7B models.'}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                className="block text-xs font-mono font-semibold uppercase tracking-wider text-[#64748b]"
                htmlFor="tweak-guidance-textarea"
              >
                Instructor Direction (Optional Prompt Tweak)
              </label>
              <span className="text-[11px] font-mono text-[#94a3b8]">
                Pedagogical Guardrail
              </span>
            </div>
            <textarea
              className="w-full bg-white border border-[#cbd5e1] rounded-lg p-3 text-xs text-[#0f172a] font-sans focus:border-[#3157d5] focus:outline-none shadow-sm placeholder:text-[#94a3b8] leading-relaxed"
              id="tweak-guidance-textarea"
              onChange={(e) => onGuidanceChange(e.target.value)}
              placeholder="e.g., Focus on race conditions instead of deadlocks, or make distractor option C more challenging."
              rows={4}
              value={tweakGuidance}
            />
            <p className="text-[11px] text-[#64748b] leading-tight">
              The AI generator will prioritize this pedagogical nuance while
              verifying verbatim source chunk grounding and uniqueness against
              the project bank.
            </p>
          </div>
        </div>

        <div className="h-16 px-6 border-t border-[#e2e8f0] bg-white flex items-center justify-between shrink-0 shadow-[0_-1px_3px_rgba(0,0,0,0.03)]">
          <button
            className="px-4 py-2 rounded-lg text-xs font-medium text-[#64748b] hover:text-[#0f172a] hover:bg-slate-100 transition-colors"
            onClick={() => {
              if (isRegenerating) {
                onCancel?.();
              } else {
                onClose();
              }
            }}
            type="button"
          >
            {isRegenerating ? 'Cancel Request' : 'Cancel'}
          </button>
          <button
            className="px-5 py-2.5 rounded-lg bg-[#3157d5] hover:bg-[#2544ab] text-white text-xs font-semibold flex items-center space-x-2 shadow-sm transition-all disabled:opacity-60"
            disabled={isRegenerating}
            onClick={onExecute}
            type="button"
          >
            {isRegenerating ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>
                  Synthesizing &amp; Checking Uniqueness (
                  {formatElapsed(elapsedSeconds)})...
                </span>
              </>
            ) : (
              <>
                <Icon name="spark" size={14} />
                <span>
                  Regenerate Question #
                  {String(tweakQuestion.sort_order || 1).padStart(2, '0')}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
