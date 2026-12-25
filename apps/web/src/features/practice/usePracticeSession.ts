import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearPracticeSession,
  getCachedProject,
  getPracticeSession,
  savePracticeSession,
  updateProjectCache,
  type PracticeSessionState,
} from '../../app/services/session-store';
import { apiRequest } from '../../lib/api-client';
import type { ProjectInfo, QuestionItem } from '../../types/domain';
import {
  evaluatePracticeAttempt,
  formatSavedTimestamp,
  normalizeQuestionOptions,
} from './practice-utils';

const DEFAULT_EXAM_DURATION_SECONDS = 5400; // 90 minutes

function selectPracticeItems(items: QuestionItem[]): QuestionItem[] {
  const valid = items.filter((q) => q && q.current_version != null);
  const accepted = valid.filter((q) => q.status === 'ACCEPTED');
  return accepted.length > 0 ? accepted : valid;
}

export function usePracticeSession({
  initialQuestions,
  projectId,
}: {
  initialQuestions?: QuestionItem[];
  projectId?: string;
}) {
  const cachedData = projectId ? getCachedProject(projectId) : null;

  const [projectTitle, setProjectTitle] = useState(
    cachedData?.project?.name || 'Assessment Practice',
  );

  const [questions, setQuestions] = useState<QuestionItem[]>(() => {
    if (initialQuestions) {
      return initialQuestions.filter((q) => q && q.current_version != null);
    }
    if (
      Array.isArray(cachedData?.questions) &&
      cachedData.questions.length > 0
    ) {
      return selectPracticeItems(cachedData.questions);
    }
    return [];
  });

  const [loading, setLoading] = useState(
    !initialQuestions && Boolean(projectId) && questions.length === 0,
  );

  const [mode, setMode] = useState<'mock' | 'practice'>('practice');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, string>
  >({});
  const [freeResponseAnswers, setFreeResponseAnswers] = useState<
    Record<string, string>
  >({});
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(() => new Set());
  const [visitedIds, setVisitedIds] = useState<Set<string>>(() =>
    questions[0] ? new Set([questions[0].id]) : new Set(),
  );
  const [verifiedIds, setVerifiedIds] = useState<Set<string>>(() => new Set());

  // Timer state kept in ref + initial snapshot so 1s ticks never re-render the page
  const [timerInitialSeconds, setTimerInitialSeconds] = useState(
    DEFAULT_EXAM_DURATION_SECONDS,
  );
  const [timerResetKey, setTimerResetKey] = useState(0);
  const secondsRemainingRef = useRef(DEFAULT_EXAM_DURATION_SECONDS);

  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isCalcOpen, setIsCalcOpen] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState<string>('Not saved yet');

  // Guard to prevent mount auto-save from overwriting saved sessionStorage before restore runs
  const hasRestoredRef = useRef(false);

  // Restore saved session ONCE per projectId
  useEffect(() => {
    hasRestoredRef.current = false;
    if (!projectId) {
      hasRestoredRef.current = true;
      return;
    }

    const saved = getPracticeSession(projectId);
    if (saved) {
      setMode(saved.mode);
      setSelectedAnswers(saved.selectedAnswers || {});
      setFreeResponseAnswers(saved.freeResponseAnswers || {});
      setFlaggedIds(new Set(saved.flaggedQuestionIds || []));
      setVisitedIds(new Set(saved.visitedQuestionIds || []));
      setVerifiedIds(new Set(saved.verifiedQuestionIds || []));
      if (saved.secondsRemaining > 0) {
        secondsRemainingRef.current = saved.secondsRemaining;
        setTimerInitialSeconds(saved.secondsRemaining);
        setTimerResetKey((k) => k + 1);
      }
      setIsSubmitted(Boolean(saved.isSubmitted));
      if (typeof saved.currentQuestionIndex === 'number') {
        setCurrentIndex(Math.max(0, saved.currentQuestionIndex));
      }
      if (saved.lastUpdated) {
        setLastSavedTime(formatSavedTimestamp(saved.lastUpdated));
      }
    }
    hasRestoredRef.current = true;
  }, [projectId]);

  // Clamp currentIndex safely if questions change asynchronously
  useEffect(() => {
    if (questions.length > 0 && currentIndex >= questions.length) {
      setCurrentIndex(questions.length - 1);
    }
  }, [questions.length, currentIndex]);

  // Parallel load live questions and project metadata on cold load
  useEffect(() => {
    if (initialQuestions || !projectId) return;

    const controller = new AbortController();

    async function loadData() {
      setLoading(true);
      try {
        const [questionsResult, projectResult] = await Promise.allSettled([
          apiRequest<{ data?: QuestionItem[] }>(
            `/projects/${projectId}/questions?limit=1000`,
            { signal: controller.signal },
          ),
          apiRequest<{ data?: ProjectInfo }>(`/projects/${projectId}`, {
            signal: controller.signal,
          }),
        ]);

        if (controller.signal.aborted) return;

        if (
          questionsResult.status === 'fulfilled' &&
          Array.isArray(questionsResult.value.data)
        ) {
          const items = selectPracticeItems(questionsResult.value.data);
          setQuestions(items);
          updateProjectCache(projectId!, {
            questions: questionsResult.value.data,
          });
          if (items[0]) {
            setVisitedIds((prev) => {
              if (prev.has(items[0]!.id)) return prev;
              const next = new Set(prev);
              next.add(items[0]!.id);
              return next;
            });
          }
        }

        if (
          projectResult.status === 'fulfilled' &&
          projectResult.value.data?.name
        ) {
          const proj = projectResult.value.data;
          setProjectTitle(proj.name);
          updateProjectCache(projectId!, { project: proj });
        }
      } catch {
        // Ignored on abort or network failure
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadData();
    return () => controller.abort();
  }, [projectId, initialQuestions]);

  // Persist meaningful user state changes (NOT 1s timer ticks) after restore completes
  useEffect(() => {
    if (!projectId || !hasRestoredRef.current) return;

    const now = Date.now();
    const sessionState: PracticeSessionState = {
      currentQuestionIndex: currentIndex,
      flaggedQuestionIds: Array.from(flaggedIds),
      freeResponseAnswers,
      isSubmitted,
      lastUpdated: now,
      mode,
      secondsRemaining: secondsRemainingRef.current,
      selectedAnswers,
      verifiedQuestionIds: Array.from(verifiedIds),
      visitedQuestionIds: Array.from(visitedIds),
    };
    savePracticeSession(projectId, sessionState);
    setLastSavedTime(formatSavedTimestamp(now));
  }, [
    projectId,
    mode,
    selectedAnswers,
    freeResponseAnswers,
    flaggedIds,
    visitedIds,
    verifiedIds,
    isSubmitted,
    currentIndex,
  ]);

  const activeQuestion = questions[currentIndex];

  const activeOptions = useMemo(
    () => normalizeQuestionOptions(activeQuestion),
    [activeQuestion],
  );

  const selectedOptionId = activeQuestion
    ? selectedAnswers[activeQuestion.id]
    : undefined;
  const isQuestionFlagged = activeQuestion
    ? flaggedIds.has(activeQuestion.id)
    : false;
  const isQuestionVerified = activeQuestion
    ? verifiedIds.has(activeQuestion.id)
    : false;

  const selectedOptionObj = useMemo(
    () => activeOptions.find((o) => o.id === selectedOptionId),
    [activeOptions, selectedOptionId],
  );

  const handleSelectQuestion = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= questions.length) return;
      setCurrentIndex(idx);
      const targetQ = questions[idx];
      if (targetQ) {
        setVisitedIds((prev) => {
          if (prev.has(targetQ.id)) return prev;
          const next = new Set(prev);
          next.add(targetQ.id);
          return next;
        });
      }
    },
    [questions],
  );

  const handleNext = useCallback(() => {
    if (currentIndex < questions.length - 1) {
      handleSelectQuestion(currentIndex + 1);
    } else if (questions.length > 0) {
      setIsSubmitModalOpen(true);
    }
  }, [currentIndex, questions.length, handleSelectQuestion]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      handleSelectQuestion(currentIndex - 1);
    }
  }, [currentIndex, handleSelectQuestion]);

  const handleOptionSelect = useCallback(
    (optId: string) => {
      if (!activeQuestion) return;
      setSelectedAnswers((prev) => ({
        ...prev,
        [activeQuestion.id]: optId,
      }));
      if (mode === 'practice') {
        setVerifiedIds((prev) => {
          if (prev.has(activeQuestion.id)) return prev;
          const next = new Set(prev);
          next.add(activeQuestion.id);
          return next;
        });
      }
    },
    [activeQuestion, mode],
  );

  const handleToggleFlag = useCallback(() => {
    if (!activeQuestion) return;
    setFlaggedIds((prev) => {
      const next = new Set(prev);
      if (next.has(activeQuestion.id)) {
        next.delete(activeQuestion.id);
      } else {
        next.add(activeQuestion.id);
      }
      return next;
    });
  }, [activeQuestion]);

  const handleClearResponse = useCallback(() => {
    if (!activeQuestion) return;
    setSelectedAnswers((prev) => {
      const next = { ...prev };
      delete next[activeQuestion.id];
      return next;
    });
    setVerifiedIds((prev) => {
      if (!prev.has(activeQuestion.id)) return prev;
      const next = new Set(prev);
      next.delete(activeQuestion.id);
      return next;
    });
  }, [activeQuestion]);

  const handleFreeResponseChange = useCallback(
    (text: string) => {
      if (!activeQuestion) return;
      setFreeResponseAnswers((prev) => ({
        ...prev,
        [activeQuestion.id]: text,
      }));
    },
    [activeQuestion],
  );

  const handleTimerExpire = useCallback(() => {
    setIsSubmitModalOpen(false);
    setIsSubmitted(true);
  }, []);

  const handleRetakeExam = useCallback(() => {
    if (projectId) clearPracticeSession(projectId);
    setSelectedAnswers({});
    setFreeResponseAnswers({});
    setFlaggedIds(new Set());
    setVisitedIds(questions[0] ? new Set([questions[0].id]) : new Set());
    setVerifiedIds(new Set());
    secondsRemainingRef.current = DEFAULT_EXAM_DURATION_SECONDS;
    setTimerInitialSeconds(DEFAULT_EXAM_DURATION_SECONDS);
    setTimerResetKey((k) => k + 1);
    setIsSubmitted(false);
    setCurrentIndex(0);
  }, [projectId, questions]);

  // Global keyboard navigation — disabled while modals or scorecard are open
  useEffect(() => {
    if (isSubmitModalOpen || isCalcOpen || isSubmitted || !activeQuestion) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement
      ) {
        return;
      }

      if (e.key >= '1' && e.key <= '4') {
        const optIndex = parseInt(e.key, 10) - 1;
        if (activeOptions[optIndex]) {
          handleOptionSelect(activeOptions[optIndex]!.id);
        }
      } else if (e.key.toLowerCase() === 'f') {
        handleToggleFlag();
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeOptions,
    activeQuestion,
    handleNext,
    handleOptionSelect,
    handlePrev,
    handleToggleFlag,
    isCalcOpen,
    isSubmitModalOpen,
    isSubmitted,
  ]);

  const totalCount = questions.length;
  const answeredCount = useMemo(
    () =>
      questions.filter(
        (q) =>
          Boolean(selectedAnswers[q.id]) ||
          Boolean(freeResponseAnswers[q.id]?.trim()),
      ).length,
    [freeResponseAnswers, questions, selectedAnswers],
  );
  const flaggedCount = flaggedIds.size;
  const flaggedUnansweredCount = useMemo(() => {
    let count = 0;
    flaggedIds.forEach((id) => {
      if (!selectedAnswers[id] && !freeResponseAnswers[id]?.trim()) {
        count += 1;
      }
    });
    return count;
  }, [flaggedIds, freeResponseAnswers, selectedAnswers]);
  const unvisitedCount = Math.max(0, totalCount - visitedIds.size);
  const completionPercentage =
    totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;

  const evaluation = useMemo(
    () => evaluatePracticeAttempt(questions, selectedAnswers),
    [questions, selectedAnswers],
  );

  return {
    activeOptions,
    activeQuestion,
    answeredCount,
    completionPercentage,
    currentIndex,
    evaluation,
    flaggedCount,
    flaggedIds,
    flaggedUnansweredCount,
    freeResponseAnswers,
    handleClearResponse,
    handleFreeResponseChange,
    handleNext,
    handleOptionSelect,
    handlePrev,
    handleRetakeExam,
    handleSelectQuestion,
    handleTimerExpire,
    handleToggleFlag,
    isCalcOpen,
    isQuestionFlagged,
    isQuestionVerified,
    isSubmitModalOpen,
    isSubmitted,
    lastSavedTime,
    loading,
    mode,
    projectTitle,
    questions,
    secondsRemainingRef,
    selectedAnswers,
    selectedOptionId,
    selectedOptionObj,
    setIsCalcOpen,
    setIsSubmitModalOpen,
    setIsSubmitted,
    setMode,
    timerInitialSeconds,
    timerResetKey,
    totalCount,
    unvisitedCount,
  };
}
