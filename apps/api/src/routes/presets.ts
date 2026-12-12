import { Router } from 'express';
import { createPresetSchema, updatePresetSchema } from '@groundq/contracts';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendNotFound,
  sendValidationError,
} from '../lib/route-helpers.js';
import { createSupabaseUserClient } from '../lib/supabase.js';

const PRESET_FIELDS =
  'id, project_id, owner_id, name, description, configuration, is_system, created_at, updated_at, archived_at';

export const presetsRouter = Router({ mergeParams: true });

/**
 * GET /api/v1/projects/:projectId/presets
 * Returns available presets (system presets + user/project custom presets)
 */
presetsRouter.get('/', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Invalid project ID format.');
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    const { data: presets, error } = await client
      .from('generation_presets')
      .select(PRESET_FIELDS)
      .or(
        `is_system.eq.true,and(owner_id.eq.${authUser.id},project_id.eq.${projectId})`,
      )
      .is('archived_at', null)
      .order('is_system', { ascending: false })
      .order('created_at', { ascending: true });

    if (error) throw error;

    return response.json({
      data: presets ?? [],
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * POST /api/v1/projects/:projectId/presets
 * Create custom preset
 */
presetsRouter.post('/', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Invalid project ID format.');
  }

  const parsedBody = createPresetSchema.safeParse(request.body);
  if (!parsedBody.success) {
    return sendValidationError(
      response,
      'Invalid preset configuration.',
      parsedBody.error.flatten(),
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    const { data: preset, error } = await client
      .from('generation_presets')
      .insert({
        configuration: parsedBody.data.configuration,
        description: parsedBody.data.description,
        is_system: false,
        name: parsedBody.data.name,
        owner_id: authUser.id,
        project_id: projectId,
      })
      .select(PRESET_FIELDS)
      .single();

    if (error) throw error;

    return response.status(201).json({
      data: preset,
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * PATCH /api/v1/projects/:projectId/presets/:presetId
 * Update custom preset
 */
presetsRouter.patch('/:presetId', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const presetId = parseParamUuid(request, 'presetId');
  if (!projectId || !presetId) {
    return sendValidationError(
      response,
      'Invalid project or preset ID format.',
    );
  }

  const parsedBody = updatePresetSchema.safeParse(request.body);
  if (!parsedBody.success || !Object.keys(parsedBody.data).length) {
    return sendValidationError(
      response,
      'Invalid preset update payload.',
      !parsedBody.success ? parsedBody.error.flatten() : {},
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (parsedBody.data.name !== undefined)
      updateData.name = parsedBody.data.name;
    if (parsedBody.data.description !== undefined) {
      updateData.description = parsedBody.data.description;
    }
    if (parsedBody.data.configuration !== undefined) {
      updateData.configuration = parsedBody.data.configuration;
    }

    const { data: preset, error } = await client
      .from('generation_presets')
      .update(updateData)
      .eq('id', presetId)
      .eq('project_id', projectId)
      .eq('owner_id', authUser.id)
      .eq('is_system', false)
      .is('archived_at', null)
      .select(PRESET_FIELDS)
      .single();

    if (error) throw error;

    return response.json({
      data: preset,
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * POST /api/v1/projects/:projectId/presets/:presetId/archive
 */
presetsRouter.post('/:presetId/archive', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const presetId = parseParamUuid(request, 'presetId');
  if (!projectId || !presetId) {
    return sendValidationError(
      response,
      'Invalid project or preset ID format.',
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    const { data: preset, error } = await client
      .from('generation_presets')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', presetId)
      .eq('project_id', projectId)
      .eq('owner_id', authUser.id)
      .eq('is_system', false)
      .is('archived_at', null)
      .select(PRESET_FIELDS)
      .single();

    if (error) throw error;

    return response.json({
      data: preset,
    });
  } catch (error) {
    return next(error);
  }
});
