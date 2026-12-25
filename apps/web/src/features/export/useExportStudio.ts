import { useEffect, useMemo, useState } from 'react';
import {
  getCachedProject,
  updateProjectCache,
} from '../../app/services/session-store';
import { apiRequest } from '../../lib/api-client';
import { triggerBlobDownload } from '../../lib/download';
import type { ProjectInfo, QuestionItem } from '../../types/domain';
import {
  buildAssessmentJson,
  buildQtiXml,
  buildWordHtml,
  getDefaultMarks,
  sanitizeExportFilename,
  shuffleVariantBOptions,
  type ExportFontSize,
  type ExportGridFormat,
  type ExportSections,
  type ExportViewMode,
} from './export-serializers';

const DEFAULT_GUIDELINES =
  `1. Calculators permitted. Strictly closed-book, closed-notes.\n` +
  `2. Answer all Multiple Choice questions in Section A.\n` +
  `3. Show all working for conceptual and architectural proofs in Section B.\n` +
  `4. Academic Honor Code Protocol strictly enforced. Hand in the entire booklet to the chief proctor.`;

function buildDefaultSelection(items: QuestionItem[]): Set<string> {
  const acceptedIds = items
    .filter((q) => q.status === 'ACCEPTED')
    .map((q) => q.id);
  if (acceptedIds.length > 0) return new Set(acceptedIds);
  return new Set(items.map((q) => q.id));
}

function buildMarksMap(
  items: QuestionItem[],
  existing: Record<string, number> = {},
): Record<string, number> {
  const updated = { ...existing };
  for (const q of items) {
    if (updated[q.id] == null) {
      updated[q.id] = getDefaultMarks(q.current_version?.question_types?.slug);
    }
  }
  return updated;
}

export function useExportStudio({
  initialQuestions,
  projectId,
}: {
  initialQuestions?: QuestionItem[];
  projectId?: string;
}) {
  const cached = projectId ? getCachedProject(projectId) : null;
  const initialData: QuestionItem[] = useMemo(() => {
    if (initialQuestions) {
      return initialQuestions.filter((q) => q && q.current_version != null);
    }
    if (Array.isArray(cached?.questions)) {
      return cached.questions.filter((q) => q && q.current_version != null);
    }
    return [];
  }, [initialQuestions, cached?.questions]);

  const [questions, setQuestions] = useState<QuestionItem[]>(initialData);
  const [loading, setLoading] = useState(
    !initialQuestions && Boolean(projectId) && initialData.length === 0,
  );
  const [projectTitle, setProjectTitle] = useState(
    cached?.project?.name ?? 'Assessment Project',
  );

  const [viewMode, setViewMode] = useState<ExportViewMode>('paper');

  // Metadata configuration
  const [department, setDepartment] = useState(
    'Department of Computer Science & Engineering',
  );
  const [courseCode, setCourseCode] = useState(
    cached?.project?.name ?? 'Assessment Course',
  );
  const [assessmentTitle, setAssessmentTitle] = useState(
    'Midterm Examination — Fall 2026',
  );
  const [examDate, setExamDate] = useState('Oct 24, 2026');
  const [durationMins, setDurationMins] = useState(90);
  const [durationDraft, setDurationDraft] = useState('90');
  const [renderCandidateBox, setRenderCandidateBox] = useState(true);
  const [proctorGuidelines, setProctorGuidelines] =
    useState(DEFAULT_GUIDELINES);

  // Typography & geometry
  const [gridFormat, setGridFormat] = useState<ExportGridFormat>('single');
  const [fontSize, setFontSize] = useState<ExportFontSize>('11pt');
  const [printMargin, setPrintMargin] = useState('1.0 in (Standard)');

  // Provenance toggles
  const [includeGrounding, setIncludeGrounding] = useState(true);
  const [includeBloom, setIncludeBloom] = useState(true);
  const [shuffleVariantB, setShuffleVariantB] = useState(false);

  // Selection & marks
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() =>
    buildDefaultSelection(initialData),
  );
  const [questionMarks, setQuestionMarks] = useState<Record<string, number>>(
    () => buildMarksMap(initialData),
  );
  const [zoomLevel, setZoomLevel] = useState(100);

  // Parallel load live questions and project metadata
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
          const validData = questionsResult.value.data.filter(
            (q) => q && q.current_version != null,
          );
          setQuestions(validData);
          setSelectedIds(buildDefaultSelection(validData));
          setQuestionMarks((prev) => buildMarksMap(validData, prev));
          updateProjectCache(projectId!, { questions: validData });
        }

        if (
          projectResult.status === 'fulfilled' &&
          projectResult.value.data?.name
        ) {
          const proj = projectResult.value.data;
          setProjectTitle(proj.name);
          setCourseCode(proj.name);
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

  const includedQuestions = useMemo(() => {
    const list = questions.filter(
      (q) => selectedIds.has(q.id) && q.current_version != null,
    );
    if (!shuffleVariantB) return list;

    return [...list].reverse().map((q) => {
      const slug = (
        q.current_version?.question_types?.slug || 'MCQ'
      ).toUpperCase();
      const opts = q.current_version?.question_options;
      if (slug !== 'MCQ' || !opts || opts.length <= 1 || !q.current_version) {
        return q;
      }
      const shuffled = shuffleVariantBOptions(opts, q.id).map((opt, idx) => ({
        ...opt,
        option_index: idx,
      }));
      return {
        ...q,
        current_version: {
          ...q.current_version,
          question_options: shuffled,
        },
      };
    });
  }, [questions, selectedIds, shuffleVariantB]);

  const sections: ExportSections = useMemo(() => {
    const sectionA: QuestionItem[] = [];
    const sectionB: QuestionItem[] = [];
    let sectionAMarks = 0;
    let sectionBMarks = 0;

    for (const q of includedQuestions) {
      const slug = (
        q.current_version?.question_types?.slug || 'MCQ'
      ).toUpperCase();
      const marks = questionMarks[q.id] ?? getDefaultMarks(slug);
      if (slug === 'MCQ') {
        sectionA.push(q);
        sectionAMarks += marks;
      } else {
        sectionB.push(q);
        sectionBMarks += marks;
      }
    }

    return { sectionA, sectionAMarks, sectionB, sectionBMarks };
  }, [includedQuestions, questionMarks]);

  const orderedQuestions = useMemo(
    () => [...sections.sectionA, ...sections.sectionB],
    [sections.sectionA, sections.sectionB],
  );

  const totalCalculatedMarks = sections.sectionAMarks + sections.sectionBMarks;

  const handleDurationChange = (raw: string) => {
    setDurationDraft(raw);
    const parsed = parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      setDurationMins(parsed);
    }
  };

  const handleDurationBlur = () => {
    const parsed = parseInt(durationDraft, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setDurationDraft(String(durationMins));
    } else {
      setDurationMins(parsed);
      setDurationDraft(String(parsed));
    }
  };

  const handleUpdateMarks = (questionId: string, rawValue: string) => {
    const parsed = parseInt(rawValue, 10);
    setQuestionMarks((prev) => ({
      ...prev,
      [questionId]: Number.isFinite(parsed) && parsed >= 1 ? parsed : 1,
    }));
  };

  const handleToggleQuestion = (questionId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  };

  const handleSelectAllAccepted = () => {
    setSelectedIds(buildDefaultSelection(questions));
  };

  const handleResetLayout = () => {
    setAssessmentTitle('Midterm Examination — Fall 2026');
    setDurationMins(90);
    setDurationDraft('90');
    setFontSize('11pt');
    setGridFormat('single');
    setPrintMargin('1.0 in (Standard)');
  };

  const metadata = {
    assessmentTitle,
    courseCode,
    department,
    durationMins,
    examDate,
    includeBloom,
    includeGrounding,
    proctorGuidelines,
    projectId,
    shuffleVariantB,
    totalMarks: totalCalculatedMarks,
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportWord = () => {
    const html = buildWordHtml({
      includedQuestions: orderedQuestions,
      metadata,
      questionMarks,
      sections,
      viewMode,
    });
    const baseName = sanitizeExportFilename(assessmentTitle);
    const suffix = viewMode === 'paper' ? 'StudentPaper' : 'AnswerKey';
    triggerBlobDownload(
      html,
      `${baseName}_${suffix}.doc`,
      'application/msword;charset=utf-8',
    );
  };

  const handleExportQTI = () => {
    const xml = buildQtiXml({
      includedQuestions: orderedQuestions,
      metadata,
      questionMarks,
    });
    const baseName = sanitizeExportFilename(assessmentTitle);
    triggerBlobDownload(
      xml,
      `${baseName}_QTI_1_2.xml`,
      'application/xml;charset=utf-8',
    );
  };

  const handleExportJSON = () => {
    const json = buildAssessmentJson({
      includedQuestions: orderedQuestions,
      metadata,
      questionMarks,
    });
    const baseName = sanitizeExportFilename(assessmentTitle);
    triggerBlobDownload(
      json,
      `${baseName}_AssessmentPackage.json`,
      'application/json;charset=utf-8',
    );
  };

  return {
    assessmentTitle,
    courseCode,
    department,
    durationDraft,
    durationMins,
    examDate,
    fontSize,
    gridFormat,
    handleDurationBlur,
    handleDurationChange,
    handleExportJSON,
    handleExportQTI,
    handleExportWord,
    handlePrint,
    handleResetLayout,
    handleSelectAllAccepted,
    handleToggleQuestion,
    handleUpdateMarks,
    includeBloom,
    includeGrounding,
    includedQuestions,
    loading,
    orderedQuestions,
    printMargin,
    proctorGuidelines,
    projectTitle,
    questionMarks,
    questions,
    renderCandidateBox,
    sections,
    selectedIds,
    setAssessmentTitle,
    setCourseCode,
    setDepartment,
    setExamDate,
    setFontSize,
    setGridFormat,
    setIncludeBloom,
    setIncludeGrounding,
    setPrintMargin,
    setProctorGuidelines,
    setRenderCandidateBox,
    setShuffleVariantB,
    setViewMode,
    setZoomLevel,
    shuffleVariantB,
    totalCalculatedMarks,
    viewMode,
    zoomLevel,
  };
}
