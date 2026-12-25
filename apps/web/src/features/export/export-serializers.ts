import type { QuestionItem } from '../../types/domain';

export type ExportViewMode = 'answer-key' | 'paper';
export type ExportGridFormat = 'ruled' | 'single' | 'two-col';
export type ExportFontSize = '10pt' | '11pt' | '12pt';

export interface ExportMetadata {
  assessmentTitle: string;
  courseCode: string;
  department: string;
  durationMins: number;
  examDate: string;
  includeBloom: boolean;
  includeGrounding: boolean;
  proctorGuidelines: string;
  projectId?: string;
  shuffleVariantB: boolean;
  totalMarks: number;
}

export interface ExportSections {
  sectionA: QuestionItem[];
  sectionAMarks: number;
  sectionB: QuestionItem[];
  sectionBMarks: number;
}

/**
 * Canonical default marks allocation per question type.
 * Ensures MCQ, Short Answer, Long Answer, and Scenario types stay consistent across load paths.
 */
export function getDefaultMarks(typeSlug?: string | null): number {
  const normalized = (typeSlug || 'MCQ').toUpperCase();
  if (normalized === 'MCQ') return 4;
  if (normalized.includes('LONG') || normalized.includes('SCENARIO')) return 8;
  return 5;
}

export function sanitizeExportFilename(title: string): string {
  const cleaned = title.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || 'GroundQ_Assessment';
}

/**
 * Deterministically shuffles MCQ options for Variant B using a seeded LCG PRNG.
 * Preserves every option object and its `is_correct` flag without mutating input.
 */
export function shuffleVariantBOptions<T>(
  options: T[],
  seedString: string,
): T[] {
  if (options.length <= 1) return [...options];
  let seed = 0;
  for (let i = 0; i < seedString.length; i++) {
    seed = (Math.imul(seed, 31) + seedString.charCodeAt(i)) >>> 0;
  }
  if (seed === 0) seed = 0x9e3779b9;

  const copy = [...options];
  const nextRand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>');
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildWordHtml(params: {
  includedQuestions: QuestionItem[];
  metadata: ExportMetadata;
  questionMarks: Record<string, number>;
  sections: ExportSections;
  viewMode: ExportViewMode;
}): string {
  const { includedQuestions, metadata, questionMarks, sections, viewMode } =
    params;
  const bookletLabel = metadata.shuffleVariantB
    ? 'Exam Booklet B'
    : 'Exam Booklet A';

  const bodyParts: string[] = [
    `<p style="font-size:11px;color:#64748b;text-transform:uppercase;">${escapeHtml(bookletLabel)}</p>`,
    `<h2 style="margin-bottom:4px;">${escapeHtml(metadata.department)}</h2>`,
    `<h1 style="margin-top:0;">${escapeHtml(metadata.assessmentTitle)}</h1>`,
    `<p><strong>Course:</strong> ${escapeHtml(metadata.courseCode)} &nbsp;|&nbsp; <strong>Date:</strong> ${escapeHtml(metadata.examDate)} &nbsp;|&nbsp; <strong>Duration:</strong> ${metadata.durationMins} Mins &nbsp;|&nbsp; <strong>Total Marks:</strong> ${metadata.totalMarks}</p>`,
    `<p><strong>Instructions:</strong> ${escapeHtml(metadata.proctorGuidelines)}</p><hr/>`,
  ];

  if (viewMode === 'paper') {
    if (sections.sectionA.length > 0) {
      bodyParts.push(
        `<h3>Section A: Multiple Choice Questions [${sections.sectionAMarks} Marks]</h3>`,
      );
      sections.sectionA.forEach((q, idx) => {
        const marks =
          questionMarks[q.id] ??
          getDefaultMarks(q.current_version?.question_types?.slug);
        const bloomBadge =
          metadata.includeBloom && q.current_version?.bloom_levels?.name
            ? ` <span style="color:#475569;font-size:11px;">[Bloom: ${escapeHtml(q.current_version.bloom_levels.name)}]</span>`
            : '';
        const opts = (q.current_version?.question_options ?? [])
          .map(
            (opt, oIdx) =>
              `<li style="list-style:none;">(${String.fromCharCode(65 + oIdx)}) ${escapeHtml(opt.option_text)}</li>`,
          )
          .join('');
        bodyParts.push(
          `<p><strong>Q${idx + 1}. [${marks} Marks]</strong>${bloomBadge} ${escapeHtml(q.current_version?.question_text || '')}</p><ul>${opts}</ul>`,
        );
      });
    }

    if (sections.sectionB.length > 0) {
      bodyParts.push(
        `<h3>Section B: Short &amp; Long Answer Questions [${sections.sectionBMarks} Marks]</h3>`,
      );
      sections.sectionB.forEach((q, idx) => {
        const marks =
          questionMarks[q.id] ??
          getDefaultMarks(q.current_version?.question_types?.slug);
        const bloomBadge =
          metadata.includeBloom && q.current_version?.bloom_levels?.name
            ? ` <span style="color:#475569;font-size:11px;">[Bloom: ${escapeHtml(q.current_version.bloom_levels.name)}]</span>`
            : '';
        bodyParts.push(
          `<p><strong>Q${sections.sectionA.length + idx + 1}. [${marks} Marks]</strong>${bloomBadge} ${escapeHtml(q.current_version?.question_text || '')}</p><br/><br/>`,
        );
      });
    }
  } else {
    bodyParts.push(`<h3>Confidential Instructor Answer Key &amp; Rubric</h3>`);
    const sectionOrder = [...sections.sectionA, ...sections.sectionB];
    const answerKeyQuestions =
      sectionOrder.length > 0 ? sectionOrder : includedQuestions;
    answerKeyQuestions.forEach((q, idx) => {
      const marks =
        questionMarks[q.id] ??
        getDefaultMarks(q.current_version?.question_types?.slug);
      const sRef = q.current_version?.question_source_refs?.[0];
      const opts = q.current_version?.question_options ?? [];
      const correctIdx = opts.findIndex((o) => o.is_correct);
      const correctOpt = correctIdx >= 0 ? opts[correctIdx] : undefined;
      const bloomBadge =
        metadata.includeBloom && q.current_version?.bloom_levels?.name
          ? ` <span style="color:#475569;font-size:11px;">[Bloom: ${escapeHtml(q.current_version.bloom_levels.name)}]</span>`
          : '';

      bodyParts.push(
        `<div style="margin-bottom:16px;">` +
          `<p><strong>Q${idx + 1}. [${marks} Marks]</strong>${bloomBadge} ${escapeHtml(q.current_version?.question_text || '')}</p>` +
          (correctOpt
            ? `<p><strong>Answer Key:</strong> (${String.fromCharCode(65 + correctIdx)}) ${escapeHtml(correctOpt.option_text)}</p>`
            : '') +
          (q.current_version?.model_answer
            ? `<p><strong>Model Answer:</strong> ${escapeHtml(q.current_version.model_answer)}</p>`
            : '') +
          (q.current_version?.explanation
            ? `<p><strong>Rationale:</strong> ${escapeHtml(q.current_version.explanation)}</p>`
            : '') +
          (metadata.includeGrounding && sRef
            ? `<p style="color:#475569;font-size:11px;"><em>Source: ${escapeHtml(sRef.resource_chunks?.resources?.original_filename || 'Curriculum PDF')}, Page ${sRef.resource_chunks?.page_number ?? 1}, Chunk #${escapeHtml(sRef.chunk_id)}</em></p>`
            : '') +
          `</div><hr/>`,
      );
    });
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(metadata.assessmentTitle)}</title></head><body style="font-family:Georgia,serif;line-height:1.5;">${bodyParts.join('\n')}</body></html>`;
}

export function buildQtiXml(params: {
  includedQuestions: QuestionItem[];
  metadata: ExportMetadata;
  questionMarks: Record<string, number>;
}): string {
  const { includedQuestions, metadata, questionMarks } = params;

  const itemsXml = includedQuestions
    .map((q, idx) => {
      const qType = (
        q.current_version?.question_types?.slug || 'MCQ'
      ).toUpperCase();
      const stem = escapeXml(q.current_version?.question_text || '');
      const opts = q.current_version?.question_options ?? [];
      const marks = questionMarks[q.id] ?? getDefaultMarks(qType);

      if (qType === 'MCQ' && opts.length > 0) {
        const correctIdx = opts.findIndex((o) => o.is_correct);
        const labels = opts
          .map(
            (o, oIdx) =>
              `<response_label ident="opt_${idx}_${oIdx}"><material><mattext texttype="text/plain">${escapeXml(o.option_text)}</mattext></material></response_label>`,
          )
          .join('');
        const resprocessing =
          correctIdx >= 0
            ? `\n  <resprocessing><outcomes><decvar maxvalue="100" minvalue="0" varname="SCORE" vartype="Decimal"/></outcomes><respcondition continue="No"><conditionvar><varequal respident="resp_${idx}">opt_${idx}_${correctIdx}</varequal></conditionvar><setvar action="Set" varname="SCORE">100</setvar></respcondition></resprocessing>`
            : '';

        return `<item ident="q_${escapeXml(q.id)}" title="Question ${idx + 1}">
  <itemmetadata><qtimetadata><qtimetadatafield><fieldlabel>points_possible</fieldlabel><fieldentry>${marks}</fieldentry></qtimetadatafield></qtimetadata></itemmetadata>
  <presentation><material><mattext texttype="text/plain">${stem}</mattext></material><response_lid ident="resp_${idx}" rcardinality="Single"><render_choice>${labels}</render_choice></response_lid></presentation>${resprocessing}
</item>`;
      }

      return `<item ident="q_${escapeXml(q.id)}" title="Question ${idx + 1}">
  <itemmetadata><qtimetadata><qtimetadatafield><fieldlabel>points_possible</fieldlabel><fieldentry>${marks}</fieldentry></qtimetadatafield></qtimetadata></itemmetadata>
  <presentation><material><mattext texttype="text/plain">${stem}</mattext></material><response_str ident="resp_${idx}" rcardinality="Single"><render_fib><response_label ident="fib_${idx}"/></render_fib></response_str></presentation>
</item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<questestinterop xmlns="http://www.imsglobal.org/xsd/ims_qtiasiv1p2">
  <assessment ident="groundq_${escapeXml(metadata.projectId || 'exam')}" title="${escapeXml(metadata.assessmentTitle)}">
    <section ident="root_section">
${itemsXml}
    </section>
  </assessment>
</questestinterop>`;
}

export function buildAssessmentJson(params: {
  includedQuestions: QuestionItem[];
  metadata: ExportMetadata;
  questionMarks: Record<string, number>;
}): string {
  const { includedQuestions, metadata, questionMarks } = params;

  const payload = {
    assessment: {
      booklet: metadata.shuffleVariantB ? 'B' : 'A',
      course: metadata.courseCode,
      date: metadata.examDate,
      department: metadata.department,
      durationMinutes: metadata.durationMins,
      guidelines: metadata.proctorGuidelines,
      includeBloom: metadata.includeBloom,
      includeGrounding: metadata.includeGrounding,
      title: metadata.assessmentTitle,
      totalMarks: metadata.totalMarks,
    },
    questions: includedQuestions.map((q, idx) => {
      const sRef = q.current_version?.question_source_refs?.[0];
      return {
        bloom: q.current_version?.bloom_levels?.slug || 'understand',
        difficulty: q.current_version?.difficulty_levels?.slug || 'MEDIUM',
        explanation: q.current_version?.explanation ?? null,
        grounding:
          metadata.includeGrounding && sRef
            ? {
                chunkId: sRef.chunk_id,
                document:
                  sRef.resource_chunks?.resources?.original_filename ?? null,
                pageNumber: sRef.resource_chunks?.page_number ?? null,
              }
            : null,
        marks:
          questionMarks[q.id] ??
          getDefaultMarks(q.current_version?.question_types?.slug),
        modelAnswer: q.current_version?.model_answer ?? null,
        options: (q.current_version?.question_options ?? []).map((o, oIdx) => ({
          isCorrect: o.is_correct,
          letter: String.fromCharCode(65 + oIdx),
          text: o.option_text,
        })),
        questionNumber: idx + 1,
        stem: q.current_version?.question_text || '',
        type: q.current_version?.question_types?.slug || 'MCQ',
      };
    }),
  };

  return JSON.stringify(payload, null, 2);
}
