import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  BlueprintConfiguration,
  StartGenerationRunRequest,
} from '@groundq/contracts';
import { normalizeModelTag } from '../../ai/providers/ollama-provider.js';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { resolveDefaultModel } from '../../lib/route-helpers.js';

export interface ResolvedGenerationConfig {
  blueprintId: string | null;
  config: BlueprintConfiguration;
  effectiveModel: string;
  effectiveProvider: 'gemini' | 'groq' | 'ollama';
  requestedCount: number;
}

/**
 * Resolves the effective blueprint configuration, provider, and model for a generation run,
 * checking blueprint ownership/archive state and provider API key readiness.
 */
export async function resolveGenerationRunConfig(params: {
  body: StartGenerationRunRequest;
  client: SupabaseClient;
  projectId: string;
}): Promise<ResolvedGenerationConfig> {
  const { body, client, projectId } = params;

  let config: BlueprintConfiguration;
  let blueprintId: string | null = null;

  if (body.blueprint_id) {
    blueprintId = body.blueprint_id;
    const { data: bp, error: bpError } = await client
      .from('generation_blueprints')
      .select('id, configuration')
      .eq('id', blueprintId)
      .eq('project_id', projectId)
      .is('archived_at', null)
      .maybeSingle();

    if (bpError) throw bpError;
    if (!bp) {
      throw new HttpError(404, 'NOT_FOUND', 'Blueprint not found.');
    }
    config = { ...(bp.configuration as BlueprintConfiguration) };
  } else if (body.configuration) {
    config = { ...body.configuration };
  } else {
    const initialProvider = body.model_provider || 'ollama';
    config = {
      bloom: {
        analyze: 30,
        apply: 25,
        create: 5,
        evaluate: 15,
        remember: 10,
        understand: 15,
      },
      difficulty: {
        easy: 20,
        hard: 30,
        medium: 50,
      },
      duplicate_policy: 'PREVENT',
      model_name: resolveDefaultModel(initialProvider, body.model_name),
      model_provider: initialProvider,
      question_count: 10,
      styles: {
        analytical: 40,
        conceptual: 20,
        scenario: 40,
      },
      temperature: 0.15,
      topics: {},
      types: {
        long_answer: 20,
        mcq: 50,
        short_answer: 30,
      },
    };
  }

  const effectiveProvider =
    body.model_provider || config.model_provider || 'ollama';

  if (effectiveProvider === 'gemini' && !env.GEMINI_API_KEY) {
    throw new HttpError(
      400,
      'CONFIGURATION_ERROR',
      'Gemini provider requested but GEMINI_API_KEY is not configured on the server.',
    );
  }

  if (effectiveProvider === 'groq' && !env.GROQ_API_KEY) {
    throw new HttpError(
      400,
      'CONFIGURATION_ERROR',
      'Groq provider requested but GROQ_API_KEY is not configured on the server.',
    );
  }

  const requestedModel =
    body.model_name && body.model_name !== 'llama3'
      ? body.model_name
      : config.model_name;
  const rawModel = resolveDefaultModel(effectiveProvider, requestedModel);
  const effectiveModel =
    effectiveProvider === 'ollama' ? normalizeModelTag(rawModel) : rawModel;

  config.model_provider = effectiveProvider;
  config.model_name = effectiveModel;

  return {
    blueprintId,
    config,
    effectiveModel,
    effectiveProvider,
    requestedCount: config.question_count || 10,
  };
}
