import { Router } from 'express';
import { resourceListQuerySchema } from '@groundq/contracts';
import {
  decodeCursor,
  encodeCursor,
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendNotFound,
  sendValidationError,
} from '../lib/route-helpers.js';
import { createSupabaseUserClient } from '../lib/supabase.js';
import { registerResourceProcessingRoutes } from './resources/processing.js';
import {
  RESOURCE_FIELDS,
  registerResourceUploadRoutes,
} from './resources/upload.js';

export const resourcesRouter = Router({ mergeParams: true });

registerResourceUploadRoutes(resourcesRouter);

// List resources
resourcesRouter.get('/', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Invalid project ID format.');
  }

  const parsedQuery = resourceListQuerySchema.safeParse(request.query);
  if (!parsedQuery.success) {
    return sendValidationError(
      response,
      'Resource list query parameters are invalid.',
      parsedQuery.error.flatten(),
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    const { cursor, include_archived, limit, resource_kind, status } =
      parsedQuery.data;
    const decodedCursor = cursor ? decodeCursor(cursor) : null;
    if (cursor && !decodedCursor) {
      return sendValidationError(response, 'Resource cursor is invalid.');
    }

    let query = client
      .from('resources')
      .select(RESOURCE_FIELDS)
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(limit + 1);

    if (include_archived === 'false') {
      query = query.is('archived_at', null);
    }
    if (status) {
      query = query.eq('status', status);
    }
    if (resource_kind) {
      query = query.eq('resource_kind', resource_kind);
    }
    if (decodedCursor) {
      query = query.or(
        `created_at.lt.${decodedCursor.created_at},and(created_at.eq.${decodedCursor.created_at},id.lt.${decodedCursor.id})`,
      );
    }

    const { data, error } = await query;
    if (error) throw error;

    const resources = data ?? [];
    const hasMore = resources.length > limit;
    const visibleResources = hasMore ? resources.slice(0, limit) : resources;
    const lastResource = visibleResources.at(-1);

    return response.json({
      data: visibleResources,
      meta: {
        has_more: hasMore,
        next_cursor:
          hasMore && lastResource
            ? encodeCursor(lastResource.created_at, lastResource.id)
            : null,
      },
    });
  } catch (error) {
    return next(error);
  }
});

// Get single resource
resourcesRouter.get('/:resourceId', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const resourceId = parseParamUuid(request, 'resourceId');
  if (!projectId || !resourceId) {
    return sendValidationError(
      response,
      'Invalid project ID or resource ID format.',
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found or archived.');
    }

    const { data: resource, error } = await client
      .from('resources')
      .select(RESOURCE_FIELDS)
      .eq('id', resourceId)
      .eq('project_id', projectId)
      .maybeSingle();

    if (error) throw error;
    if (!resource) {
      return sendNotFound(response, 'Resource not found.');
    }

    return response.json({ data: resource });
  } catch (error) {
    return next(error);
  }
});

registerResourceProcessingRoutes(resourcesRouter);
