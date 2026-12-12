import type {
  Project,
  ProjectInfo,
  QuestionItem,
  ResourceItem,
  TopicWithSubtopics,
} from '../../types/domain';

/**
 * Session Cache Store for GroundQ
 *
 * Provides typed in-memory and sessionStorage caching for project resources,
 * topics, questions, and metadata.
 */

export interface CachedProjectData {
  lastUpdated: number;
  project?: Project | ProjectInfo | null;
  questions?: QuestionItem[];
  resources?: ResourceItem[];
  topics?: TopicWithSubtopics[];
}

const memoryStore: Record<string, CachedProjectData> = {};
const STORAGE_PREFIX = 'groundq_cache_';
const PRACTICE_PREFIX = 'groundq_practice_';
const ACTIVE_RUNS_KEY = 'groundq_active_runs';

export function getCachedProject(projectId: string): CachedProjectData | null {
  if (memoryStore[projectId]) {
    return memoryStore[projectId];
  }

  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${projectId}`);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        const validated: CachedProjectData = {
          lastUpdated:
            typeof record.lastUpdated === 'number'
              ? record.lastUpdated
              : Date.now(),
          project:
            record.project && typeof record.project === 'object'
              ? (record.project as ProjectInfo)
              : null,
          questions: Array.isArray(record.questions)
            ? (record.questions as QuestionItem[])
            : [],
          resources: Array.isArray(record.resources)
            ? (record.resources as ResourceItem[])
            : [],
          topics: Array.isArray(record.topics)
            ? (record.topics as TopicWithSubtopics[])
            : [],
        };
        memoryStore[projectId] = validated;
        return validated;
      }
    }
  } catch {
    // Session storage unavailable or invalid JSON
  }

  return null;
}

export function updateProjectCache(
  projectId: string,
  partial: Partial<CachedProjectData>,
): void {
  const existing = getCachedProject(projectId) || { lastUpdated: Date.now() };
  const updated: CachedProjectData = {
    ...existing,
    ...partial,
    lastUpdated: Date.now(),
  };

  memoryStore[projectId] = updated;

  try {
    sessionStorage.setItem(
      `${STORAGE_PREFIX}${projectId}`,
      JSON.stringify(updated),
    );
  } catch {
    // Session storage quota exceeded or unavailable
  }
}

export function clearProjectCache(projectId: string): void {
  delete memoryStore[projectId];
  try {
    sessionStorage.removeItem(`${STORAGE_PREFIX}${projectId}`);
    sessionStorage.removeItem(`${PRACTICE_PREFIX}${projectId}`);
  } catch {
    // Ignore storage errors
  }
}

export function clearAllSessionCaches(): void {
  for (const key of Object.keys(memoryStore)) {
    delete memoryStore[key];
  }
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (
        k &&
        (k.startsWith(STORAGE_PREFIX) ||
          k.startsWith(PRACTICE_PREFIX) ||
          k === ACTIVE_RUNS_KEY)
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

export interface PracticeSessionState {
  currentQuestionIndex: number;
  flaggedQuestionIds: string[];
  freeResponseAnswers: Record<string, string>;
  isSubmitted: boolean;
  lastUpdated: number;
  mode: 'mock' | 'practice';
  secondsRemaining: number;
  selectedAnswers: Record<string, string>;
  verifiedQuestionIds: string[];
  visitedQuestionIds: string[];
}

function isStringRecord(val: unknown): val is Record<string, string> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  return Object.values(val).every((v) => typeof v === 'string');
}

function isStringArray(val: unknown): val is string[] {
  return Array.isArray(val) && val.every((v) => typeof v === 'string');
}

export function getPracticeSession(
  projectId: string,
): PracticeSessionState | null {
  try {
    const raw = sessionStorage.getItem(`${PRACTICE_PREFIX}${projectId}`);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const rec = parsed as Record<string, unknown>;
    const mode =
      rec.mode === 'mock' || rec.mode === 'practice' ? rec.mode : 'practice';
    return {
      currentQuestionIndex:
        typeof rec.currentQuestionIndex === 'number' &&
        Number.isFinite(rec.currentQuestionIndex) &&
        rec.currentQuestionIndex >= 0
          ? Math.floor(rec.currentQuestionIndex)
          : 0,
      flaggedQuestionIds: isStringArray(rec.flaggedQuestionIds)
        ? rec.flaggedQuestionIds
        : [],
      freeResponseAnswers: isStringRecord(rec.freeResponseAnswers)
        ? rec.freeResponseAnswers
        : {},
      isSubmitted: Boolean(rec.isSubmitted),
      lastUpdated:
        typeof rec.lastUpdated === 'number' && Number.isFinite(rec.lastUpdated)
          ? rec.lastUpdated
          : Date.now(),
      mode,
      secondsRemaining:
        typeof rec.secondsRemaining === 'number' &&
        Number.isFinite(rec.secondsRemaining) &&
        rec.secondsRemaining >= 0
          ? Math.floor(rec.secondsRemaining)
          : 3600,
      selectedAnswers: isStringRecord(rec.selectedAnswers)
        ? rec.selectedAnswers
        : {},
      verifiedQuestionIds: isStringArray(rec.verifiedQuestionIds)
        ? rec.verifiedQuestionIds
        : [],
      visitedQuestionIds: isStringArray(rec.visitedQuestionIds)
        ? rec.visitedQuestionIds
        : [],
    };
  } catch {
    return null;
  }
}

export function savePracticeSession(
  projectId: string,
  state: PracticeSessionState,
): void {
  try {
    sessionStorage.setItem(
      `${PRACTICE_PREFIX}${projectId}`,
      JSON.stringify(state),
    );
  } catch {
    // Session storage quota or unavailable
  }
}

export function clearPracticeSession(projectId: string): void {
  try {
    sessionStorage.removeItem(`${PRACTICE_PREFIX}${projectId}`);
  } catch {
    // Ignore
  }
}
