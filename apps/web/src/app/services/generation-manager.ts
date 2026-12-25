import { getApiBaseUrl } from '../../lib/api-client';
import { getSupabaseClient } from '../../lib/supabase';

export type ActiveGenerationStatus =
  | 'QUEUED'
  | 'PLANNING'
  | 'RETRIEVING'
  | 'GENERATING'
  | 'VALIDATING'
  | 'COMPLETED'
  | 'FAILED'
  | 'NEEDS_REVIEW';

export interface ActiveGenerationState {
  error?: string;
  generatedCount: number;
  lastUpdated: number;
  projectId: string;
  runId: string;
  status: ActiveGenerationStatus;
  step: number;
  targetCount: number;
}

type GenerationSubscriber = (state: ActiveGenerationState) => void;

const ACTIVE_RUNS_STORAGE_KEY = 'groundq_active_runs';
const BASE_POLL_INTERVAL_MS = 1500;
const MAX_CONSECUTIVE_ERRORS = 5;

const ACTIVE_STATUSES = new Set<string>([
  'QUEUED',
  'PLANNING',
  'RETRIEVING',
  'GENERATING',
  'VALIDATING',
]);

class GenerationManager {
  private activeRuns = new Map<string, ActiveGenerationState>();
  private subscribers = new Map<string, Set<GenerationSubscriber>>();
  private pollTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private inFlightPolls = new Set<string>();
  private errorCounts = new Map<string, number>();
  private lastKnownAccepted = new Map<string, number>();
  private lastKnownStatus = new Map<string, string>();
  private hasRestored = false;

  private ensureRestored(): void {
    if (this.hasRestored) return;
    this.hasRestored = true;
    this.restoreFromStorage();
  }

  private restoreFromStorage(): void {
    try {
      const raw = sessionStorage.getItem(ACTIVE_RUNS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, ActiveGenerationState>;
      for (const [projectId, state] of Object.entries(parsed)) {
        if (!state || typeof state !== 'object') continue;
        this.activeRuns.set(projectId, state);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private persistToStorage(): void {
    try {
      const obj: Record<string, ActiveGenerationState> = {};
      for (const [k, v] of this.activeRuns.entries()) {
        obj[k] = v;
      }
      sessionStorage.setItem(ACTIVE_RUNS_STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore storage errors
    }
  }

  private clearTimer(projectId: string): void {
    const existing = this.pollTimers.get(projectId);
    if (existing) {
      clearTimeout(existing);
      this.pollTimers.delete(projectId);
    }
  }

  public getActiveRun(projectId: string): ActiveGenerationState | null {
    this.ensureRestored();
    return this.activeRuns.get(projectId) || null;
  }

  public registerRun(
    projectId: string,
    runId: string,
    targetCount: number,
  ): ActiveGenerationState {
    this.ensureRestored();
    this.clearTimer(projectId);
    this.errorCounts.set(projectId, 0);
    this.lastKnownAccepted.delete(projectId);
    this.lastKnownStatus.delete(projectId);

    const state: ActiveGenerationState = {
      generatedCount: 0,
      lastUpdated: Date.now(),
      projectId,
      runId,
      status: 'PLANNING',
      step: 2,
      targetCount,
    };

    this.activeRuns.set(projectId, state);
    this.persistToStorage();
    this.notify(projectId, state);
    this.schedulePoll(projectId, runId, BASE_POLL_INTERVAL_MS);
    return state;
  }

  public updateState(
    projectId: string,
    partial: Partial<ActiveGenerationState>,
  ): void {
    this.ensureRestored();
    const existing = this.activeRuns.get(projectId);
    if (!existing) return;

    const updated: ActiveGenerationState = {
      ...existing,
      ...partial,
      lastUpdated: Date.now(),
    };

    this.activeRuns.set(projectId, updated);
    this.persistToStorage();
    this.notify(projectId, updated);
  }

  public subscribe(
    projectId: string,
    callback: GenerationSubscriber,
  ): () => void {
    this.ensureRestored();

    if (!this.subscribers.has(projectId)) {
      this.subscribers.set(projectId, new Set());
    }
    this.subscribers.get(projectId)!.add(callback);

    const current = this.activeRuns.get(projectId);
    if (current) {
      callback(current);
      if (
        ACTIVE_STATUSES.has(current.status) &&
        !this.pollTimers.has(projectId) &&
        !this.inFlightPolls.has(projectId)
      ) {
        this.schedulePoll(projectId, current.runId, BASE_POLL_INTERVAL_MS);
      }
    }

    return () => {
      const set = this.subscribers.get(projectId);
      if (set) {
        set.delete(callback);
        if (set.size === 0) {
          this.subscribers.delete(projectId);
        }
      }
    };
  }

  public clearAll(): void {
    for (const projectId of Array.from(this.pollTimers.keys())) {
      this.clearTimer(projectId);
    }
    this.activeRuns.clear();
    this.inFlightPolls.clear();
    this.errorCounts.clear();
    this.lastKnownAccepted.clear();
    this.lastKnownStatus.clear();
    this.hasRestored = false;
    try {
      sessionStorage.removeItem(ACTIVE_RUNS_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  private notify(projectId: string, state: ActiveGenerationState): void {
    const subs = this.subscribers.get(projectId);
    if (subs) {
      for (const cb of subs) {
        cb(state);
      }
    }
  }

  private schedulePoll(
    projectId: string,
    runId: string,
    delayMs: number,
  ): void {
    this.clearTimer(projectId);
    const timer = setTimeout(() => {
      this.pollTimers.delete(projectId);
      void this.pollOnce(projectId, runId);
    }, delayMs);
    this.pollTimers.set(projectId, timer);
  }

  private isRunStillActive(projectId: string, runId: string): boolean {
    return this.activeRuns.get(projectId)?.runId === runId;
  }

  private async pollOnce(projectId: string, runId: string): Promise<void> {
    if (this.inFlightPolls.has(projectId)) return;
    if (!this.isRunStillActive(projectId, runId)) return;

    this.inFlightPolls.add(projectId);
    try {
      const { data } = await getSupabaseClient().auth.getSession();
      if (!this.isRunStillActive(projectId, runId)) return;

      const token = data.session?.access_token;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      const apiBase = getApiBaseUrl();
      const response = await fetch(
        `${apiBase}/projects/${projectId}/generation-runs/${runId}`,
        { headers },
      );
      if (!this.isRunStillActive(projectId, runId)) return;

      if (!response.ok) {
        if (
          response.status === 401 ||
          response.status === 403 ||
          response.status === 404
        ) {
          this.clearTimer(projectId);
          return;
        }
        throw new Error(`HTTP ${response.status}`);
      }

      const payload = (await response.json()) as {
        data?: {
          accepted_count?: number;
          error_message?: string;
          requested_count?: number;
          status: ActiveGenerationStatus;
        };
      };
      if (!this.isRunStillActive(projectId, runId)) return;

      const run = payload.data;
      if (!run) {
        this.schedulePoll(projectId, runId, BASE_POLL_INTERVAL_MS);
        return;
      }

      this.errorCounts.set(projectId, 0);

      let step = 2;
      if (run.status === 'QUEUED' || run.status === 'PLANNING') step = 2;
      else if (run.status === 'RETRIEVING' || run.status === 'GENERATING')
        step = 3;
      else if (
        run.status === 'VALIDATING' ||
        run.status === 'COMPLETED' ||
        run.status === 'FAILED' ||
        run.status === 'NEEDS_REVIEW'
      ) {
        step = 4;
      }

      const prevAccepted = this.lastKnownAccepted.get(projectId);
      const prevStatus = this.lastKnownStatus.get(projectId);
      const nextAccepted = run.accepted_count ?? 0;
      const statusChanged = prevStatus !== run.status;
      const acceptedChanged = prevAccepted !== nextAccepted;

      let genCount = this.activeRuns.get(projectId)?.generatedCount ?? 0;
      if (statusChanged || acceptedChanged) {
        genCount = nextAccepted;
        try {
          const qRes = await fetch(
            `${apiBase}/projects/${projectId}/generation-runs/${runId}/questions`,
            { headers },
          );
          if (!this.isRunStillActive(projectId, runId)) return;
          if (qRes.ok) {
            const qData = (await qRes.json()) as { data?: unknown[] };
            if (!this.isRunStillActive(projectId, runId)) return;
            if (Array.isArray(qData.data)) {
              genCount = qData.data.length;
            }
          }
        } catch {
          if (!this.isRunStillActive(projectId, runId)) return;
          // Fallback to accepted_count
        }
        this.lastKnownAccepted.set(projectId, nextAccepted);
        this.lastKnownStatus.set(projectId, run.status);
      }

      const isFinished =
        run.status === 'COMPLETED' ||
        run.status === 'FAILED' ||
        run.status === 'NEEDS_REVIEW';

      this.updateState(projectId, {
        error: run.error_message,
        generatedCount: genCount,
        status: run.status,
        step,
        targetCount:
          run.requested_count ||
          this.activeRuns.get(projectId)?.targetCount ||
          0,
      });

      if (!isFinished) {
        this.schedulePoll(projectId, runId, BASE_POLL_INTERVAL_MS);
      }
    } catch (err) {
      if (!this.isRunStillActive(projectId, runId)) return;
      const failures = (this.errorCounts.get(projectId) ?? 0) + 1;
      this.errorCounts.set(projectId, failures);

      if (failures >= MAX_CONSECUTIVE_ERRORS) {
        this.updateState(projectId, {
          error:
            err instanceof Error
              ? `Polling paused after ${MAX_CONSECUTIVE_ERRORS} consecutive errors: ${err.message}`
              : 'Polling paused due to repeated network errors.',
        });
        this.clearTimer(projectId);
      } else {
        const backoffMs = BASE_POLL_INTERVAL_MS * Math.pow(2, failures - 1);
        this.schedulePoll(projectId, runId, backoffMs);
      }
    } finally {
      this.inFlightPolls.delete(projectId);
    }
  }
}

export const generationManager = new GenerationManager();
