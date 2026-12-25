import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { createProjectSchema, updateProjectSchema } from '@groundq/contracts';
import { z } from 'zod';
import {
  decodeCursor,
  encodeCursor,
  ensureProjectAccess,
  getAuthContext,
  parseUuid,
  sendNotFound,
  sendValidationError,
} from '../lib/route-helpers.js';
import { createSupabaseUserClient } from '../lib/supabase.js';
import { requireAuth } from '../middleware/require-auth.js';
import { listProjectPyqPatterns } from '../services/pyq-analyzer.js';
import { blueprintsRouter } from './blueprints.js';
import { generationRunsRouter } from './generation-runs.js';
import { presetsRouter } from './presets.js';
import { questionsRouter } from './questions.js';
import { resourcesRouter } from './resources.js';
import { topicsRouter } from './topics.js';

const projectListQuerySchema = z.object({
  cursor: z.string().optional(),
  include_archived: z.enum(['true', 'false']).default('false'),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const projectFields =
  'id, name, description, created_at, updated_at, archived_at';

export const projectsRouter = Router();

projectsRouter.use(requireAuth);

projectsRouter.get('/', async (request, response, next) => {
  try {
    const { accessToken } = getAuthContext(request);
    const parsedQuery = projectListQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      return sendValidationError(
        response,
        'Project list parameters are invalid.',
        parsedQuery.error.flatten(),
      );
    }

    const {
      cursor,
      include_archived: includeArchived,
      limit,
    } = parsedQuery.data;
    const decodedCursor = cursor ? decodeCursor(cursor) : null;
    if (cursor && !decodedCursor) {
      return sendValidationError(response, 'Project cursor is invalid.');
    }

    const client = createSupabaseUserClient(accessToken);
    let query = client
      .from('projects')
      .select(projectFields)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit + 1);

    if (includeArchived === 'false') {
      query = query.is('archived_at', null);
    }
    if (decodedCursor) {
      query = query.or(
        `created_at.lt.${decodedCursor.created_at},and(created_at.eq.${decodedCursor.created_at},id.lt.${decodedCursor.id})`,
      );
    }

    const { data, error } = await query;
    if (error) throw error;

    const projects = data ?? [];
    const hasMore = projects.length > limit;
    const visibleProjects = hasMore ? projects.slice(0, limit) : projects;
    const lastProject = visibleProjects.at(-1);

    return response.json({
      data: visibleProjects,
      meta: {
        has_more: hasMore,
        next_cursor:
          hasMore && lastProject
            ? encodeCursor(lastProject.created_at, lastProject.id)
            : null,
      },
    });
  } catch (error) {
    return next(error);
  }
});

projectsRouter.get('/:projectId', async (request, response, next) => {
  const projectId = parseUuid(request.params.projectId);
  if (!projectId) {
    return sendValidationError(response, 'Project id is invalid.');
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const { data, error } = await createSupabaseUserClient(accessToken)
      .from('projects')
      .select(projectFields)
      .eq('id', projectId)
      .eq('owner_id', authUser.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return sendNotFound(response, 'Project not found.');
    }
    return response.json({ data });
  } catch (error) {
    return next(error);
  }
});

projectsRouter.post('/', async (request, response, next) => {
  const parsed = createProjectSchema.safeParse(request.body);
  if (!parsed.success) {
    return sendValidationError(
      response,
      'Project details are invalid.',
      parsed.error.flatten(),
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);
    const { data, error } = await client
      .from('projects')
      .insert({ ...parsed.data, owner_id: authUser.id })
      .select(projectFields)
      .single();

    if (error) throw error;
    return response.status(201).json({ data });
  } catch (error) {
    return next(error);
  }
});

projectsRouter.patch('/:projectId', async (request, response, next) => {
  const projectId = parseUuid(request.params.projectId);
  if (!projectId) {
    return sendValidationError(response, 'Project id is invalid.');
  }

  const parsed = updateProjectSchema.safeParse(request.body);
  if (!parsed.success || !Object.keys(parsed.data).length) {
    return sendValidationError(
      response,
      'Project update details are invalid.',
      !parsed.success ? parsed.error.flatten() : {},
    );
  }

  if (parsed.data.name !== undefined) {
    const trimmed = parsed.data.name.trim();
    if (!trimmed || trimmed.length > 120) {
      return sendValidationError(
        response,
        'Project name must be between 1 and 120 characters.',
      );
    }
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const { data: existing, error: fetchError } = await client
      .from('projects')
      .select('id, owner_id, archived_at')
      .eq('id', projectId)
      .maybeSingle();

    if (fetchError) throw fetchError;

    if (!existing || existing.owner_id !== authUser.id) {
      return sendNotFound(response, 'Project not found.');
    }

    if (existing.archived_at) {
      return sendNotFound(response, 'Archived projects cannot be modified.');
    }

    const updatePayload: { description?: string; name?: string } = {};
    if (parsed.data.name !== undefined) {
      updatePayload.name = parsed.data.name.trim();
    }
    if (parsed.data.description !== undefined) {
      updatePayload.description = parsed.data.description;
    }

    const { data, error } = await client
      .from('projects')
      .update(updatePayload)
      .eq('id', projectId)
      .eq('owner_id', authUser.id)
      .is('archived_at', null)
      .select(projectFields)
      .single();

    if (error) throw error;
    return response.json({ data });
  } catch (error) {
    return next(error);
  }
});

const archiveProjectHandler = async (
  request: Request,
  response: Response,
  next: NextFunction,
) => {
  const projectId = parseUuid(request.params.projectId);
  if (!projectId) {
    return sendValidationError(response, 'Project id is invalid.');
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const { data: existing, error: fetchError } = await client
      .from('projects')
      .select('id, owner_id, archived_at')
      .eq('id', projectId)
      .maybeSingle();

    if (fetchError) throw fetchError;

    if (!existing || existing.owner_id !== authUser.id) {
      return sendNotFound(response, 'Project not found.');
    }

    if (existing.archived_at) {
      return sendNotFound(response, 'Project is already archived.');
    }

    const { data, error } = await client
      .from('projects')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', projectId)
      .eq('owner_id', authUser.id)
      .is('archived_at', null)
      .select(projectFields)
      .single();

    if (error) throw error;
    return response.json({ data });
  } catch (error) {
    return next(error);
  }
};

projectsRouter.post('/:projectId/archive', archiveProjectHandler);
projectsRouter.delete('/:projectId', archiveProjectHandler);

projectsRouter.get(
  '/:projectId/pyq-patterns',
  async (request, response, next) => {
    const projectId = parseUuid(request.params.projectId);
    if (!projectId) {
      return sendValidationError(response, 'Project id is invalid.');
    }

    try {
      const { accessToken, authUser } = getAuthContext(request);
      const client = createSupabaseUserClient(accessToken);

      const project = await ensureProjectAccess(client, projectId, authUser.id);
      if (!project) {
        return sendNotFound(response, 'Project not found or archived.');
      }

      const patterns = await listProjectPyqPatterns(client, projectId);
      return response.json({ data: patterns });
    } catch (error) {
      return next(error);
    }
  },
);

projectsRouter.use('/:projectId/resources', resourcesRouter);
projectsRouter.use('/:projectId/topics', topicsRouter);
projectsRouter.use('/:projectId/presets', presetsRouter);
projectsRouter.use('/:projectId/blueprints', blueprintsRouter);
projectsRouter.use('/:projectId/generation-runs', generationRunsRouter);
projectsRouter.use('/:projectId/questions', questionsRouter);
