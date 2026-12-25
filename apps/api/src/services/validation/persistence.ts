import type { SupabaseClient } from '@supabase/supabase-js';
import type { QuestionValidationSummary } from './types.js';

/**
 * Persists validation_runs, validation_checks, and duplicate_matches for a question version.
 */
export async function persistValidationOutcome(params: {
  client: SupabaseClient;
  generationAttemptId?: string | null;
  questionVersionId: string;
  summary: QuestionValidationSummary;
}): Promise<{ validationRunId: string | null }> {
  const { client, generationAttemptId, questionVersionId, summary } = params;

  const { data: valRun, error: runErr } = await client
    .from('validation_runs')
    .insert({
      completed_at: new Date().toISOString(),
      generation_attempt_id: generationAttemptId ?? null,
      overall_result: summary.overallResult,
      question_version_id: questionVersionId,
      status: 'COMPLETED',
      validator_version: summary.validatorVersion,
    })
    .select('id')
    .single();

  if (runErr || !valRun) {
    console.warn(
      `[QuestionValidator] Failed to insert validation_run for version ${questionVersionId}:`,
      runErr?.message,
    );
    return { validationRunId: null };
  }

  const checkRows = summary.checks.map((c) => ({
    check_type: c.check_type,
    evidence: c.evidence,
    reason: c.reason,
    result: c.result,
    score: c.score,
    validation_run_id: valRun.id,
  }));

  const { error: checksErr } = await client
    .from('validation_checks')
    .insert(checkRows);
  if (checksErr) {
    console.warn(
      `[QuestionValidator] Failed to insert validation_checks for run ${valRun.id}:`,
      checksErr.message,
    );
  }

  const shouldRecordDuplicate =
    summary.duplicate.decision === 'DUPLICATE' ||
    summary.duplicate.decision === 'REVIEW';

  if (
    shouldRecordDuplicate &&
    summary.duplicate.matchedVersionId &&
    summary.duplicate.matchedVersionId !== questionVersionId
  ) {
    const { error: dupErr } = await client.from('duplicate_matches').insert({
      decision: summary.duplicate.decision,
      matched_question_version_id: summary.duplicate.matchedVersionId,
      question_version_id: questionVersionId,
      similarity_score: summary.duplicate.maxSimilarity,
    });
    if (dupErr) {
      console.warn(
        `[QuestionValidator] Failed to insert duplicate_matches for version ${questionVersionId}:`,
        dupErr.message,
      );
    }
  }

  return { validationRunId: valRun.id };
}
