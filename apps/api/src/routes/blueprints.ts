import { Router } from 'express';
import {
  createBlueprintSchema,
  updateBlueprintSchema,
} from '@groundq/contracts';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendNotFound,
  sendValidationError,
} from '../lib/route-helpers.js';
import { createSupabaseUserClient } from '../lib/supabase.js';

const BLUEPRINT_FIELDS =
  'id, project_id, created_by, name, configuration, created_at, updated_at, archived_at';

export const blueprintsRouter = Router({ mergeParams: true });

/**
 * GET /api/v1/projects/:projectId/blueprints
 */
blueprintsRouter.get('/', async (request, response, next) => {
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

    const { data: blueprints, error } = await client
      .from('generation_blueprints')
      .select(BLUEPRINT_FIELDS)
      .eq('project_id', projectId)
      .is('archived_at', null)
      .order('updated_at', { ascending: false });

    if (error) throw error;

    return response.json({
      data: blueprints ?? [],
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * POST /api/v1/projects/:projectId/blueprints
 */
blueprintsRouter.post('/', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Invalid project ID format.');
  }

  const parsedBody = createBlueprintSchema.safeParse(request.body);
  if (!parsedBody.success) {
    return sendValidationError(
      response,
      'Invalid blueprint configuration.',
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

    const { data: blueprint, error } = await client
      .from('generation_blueprints')
      .insert({
        configuration: parsedBody.data.configuration,
        created_by: authUser.id,
        name: parsedBody.data.name || null,
        project_id: projectId,
      })
      .select(BLUEPRINT_FIELDS)
      .single();

    if (error) throw error;

    return response.status(201).json({
      data: blueprint,
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/v1/projects/:projectId/blueprints/:blueprintId
 */
blueprintsRouter.get('/:blueprintId', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const blueprintId = parseParamUuid(request, 'blueprintId');
  if (!projectId || !blueprintId) {
    return sendValidationError(
      response,
      'Invalid project or blueprint ID format.',
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    const { data: blueprint, error } = await client
      .from('generation_blueprints')
      .select(BLUEPRINT_FIELDS)
      .eq('id', blueprintId)
      .eq('project_id', projectId)
      .is('archived_at', null)
      .maybeSingle();

    if (error) throw error;
    if (!blueprint) {
      return sendNotFound(response, 'Blueprint not found.');
    }

    return response.json({
      data: blueprint,
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * PATCH /api/v1/projects/:projectId/blueprints/:blueprintId
 */
blueprintsRouter.patch('/:blueprintId', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const blueprintId = parseParamUuid(request, 'blueprintId');
  if (!projectId || !blueprintId) {
    return sendValidationError(
      response,
      'Invalid project or blueprint ID format.',
    );
  }

  const parsedBody = updateBlueprintSchema.safeParse(request.body);
  if (!parsedBody.success || !Object.keys(parsedBody.data).length) {
    return sendValidationError(
      response,
      'Invalid blueprint update payload.',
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
    if (parsedBody.data.name !== undefined) {
      updateData.name = parsedBody.data.name;
    }
    if (parsedBody.data.configuration !== undefined) {
      updateData.configuration = parsedBody.data.configuration;
    }

    const { data: blueprint, error } = await client
      .from('generation_blueprints')
      .update(updateData)
      .eq('id', blueprintId)
      .eq('project_id', projectId)
      .is('archived_at', null)
      .select(BLUEPRINT_FIELDS)
      .single();

    if (error) throw error;

    return response.json({
      data: blueprint,
    });
  } catch (error) {
    return next(error);
  }
});
