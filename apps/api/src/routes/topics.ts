import { Router } from 'express';
import {
  createTopicSchema,
  inferTopicsRequestSchema,
  reorderTopicsRequestSchema,
  updateTopicSchema,
} from '@groundq/contracts';
import {
  ensureProjectAccess,
  getAuthContext,
  parseParamUuid,
  sendError,
  sendNotFound,
  sendValidationError,
} from '../lib/route-helpers.js';
import { createSupabaseUserClient } from '../lib/supabase.js';
import {
  inferTopicsFromChunks,
  persistInferredTopics,
} from '../services/topic-inferencer.js';
import {
  buildTopicTree,
  validateTopicParentAssignment,
  validateTopicReorderItems,
  type TopicRow,
} from '../services/topic-service.js';

const TOPIC_FIELDS =
  'id, project_id, parent_id, name, description, source, sort_order, is_active, created_at, updated_at, archived_at';

export const topicsRouter = Router({ mergeParams: true });

/**
 * GET /api/v1/projects/:projectId/topics
 * Returns the hierarchical topic tree (Modules with nested Subtopics) + chunk count
 */
topicsRouter.get('/', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Project id is invalid.');
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found.');
    }

    const { data: rawTopics, error: topicsError } = await client
      .from('topics')
      .select(TOPIC_FIELDS)
      .eq('project_id', projectId)
      .is('archived_at', null)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (topicsError) throw topicsError;

    const topics = (rawTopics ?? []) as TopicRow[];
    const topicIds = topics.map((t) => t.id);
    const chunkCounts: Record<string, number> = {};
    const topicChunkIds: Record<string, Set<string>> = {};

    if (topicIds.length > 0) {
      const { data: mappings, error: mappingError } = await client
        .from('chunk_topics')
        .select('topic_id, chunk_id')
        .in('topic_id', topicIds);

      if (mappingError) throw mappingError;

      for (const m of mappings ?? []) {
        chunkCounts[m.topic_id] = (chunkCounts[m.topic_id] ?? 0) + 1;
        if (!topicChunkIds[m.topic_id]) {
          topicChunkIds[m.topic_id] = new Set<string>();
        }
        topicChunkIds[m.topic_id]!.add(m.chunk_id);
      }
    }

    return response.json({
      data: buildTopicTree(topics, chunkCounts, topicChunkIds),
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * POST /api/v1/projects/:projectId/topics
 * Create a new topic or subtopic manually
 */
topicsRouter.post('/', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Project id is invalid.');
  }

  const parsedBody = createTopicSchema.safeParse(request.body);
  if (!parsedBody.success) {
    return sendValidationError(
      response,
      'Topic data is invalid.',
      parsedBody.error.flatten(),
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found.');
    }

    const { description, name, parent_id, sort_order } = parsedBody.data;

    await validateTopicParentAssignment({
      client,
      parentId: parent_id ?? null,
      projectId,
    });

    let finalOrder = sort_order;
    if (finalOrder === undefined) {
      let countQuery = client
        .from('topics')
        .select('id', { count: 'exact', head: true })
        .eq('project_id', projectId)
        .is('archived_at', null);

      countQuery = parent_id
        ? countQuery.eq('parent_id', parent_id)
        : countQuery.is('parent_id', null);

      const { count, error: countError } = await countQuery;
      if (countError) throw countError;
      finalOrder = (count ?? 0) + 1;
    }

    const { data: topic, error: insertError } = await client
      .from('topics')
      .insert({
        description: description ?? null,
        is_active: true,
        name,
        parent_id: parent_id ?? null,
        project_id: projectId,
        sort_order: finalOrder,
        source: 'USER_DEFINED',
      })
      .select(TOPIC_FIELDS)
      .single();

    if (insertError) throw insertError;

    return response.status(201).json({
      data: topic,
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * POST /api/v1/projects/:projectId/topics/reorder
 * Bulk reorder topics
 */
topicsRouter.post('/reorder', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Project id is invalid.');
  }

  const parsedBody = reorderTopicsRequestSchema.safeParse(request.body);
  if (!parsedBody.success) {
    return sendValidationError(
      response,
      'Reorder payload is invalid.',
      parsedBody.error.flatten(),
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found.');
    }

    await validateTopicReorderItems({
      client,
      items: parsedBody.data.items,
      projectId,
    });

    const updatedAt = new Date().toISOString();
    const results = await Promise.all(
      parsedBody.data.items.map((item) =>
        client
          .from('topics')
          .update({
            parent_id: item.parent_id,
            sort_order: item.sort_order,
            updated_at: updatedAt,
          })
          .eq('id', item.id)
          .eq('project_id', projectId)
          .is('archived_at', null),
      ),
    );

    const failed = results.find((r) => r.error);
    if (failed?.error) throw failed.error;

    return response.json({
      data: { success: true },
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * POST /api/v1/projects/:projectId/topics/infer
 * Deterministically extract 2-level topic tree from processed resource chunks
 */
topicsRouter.post('/infer', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  if (!projectId) {
    return sendValidationError(response, 'Project id is invalid.');
  }

  const parsedBody = inferTopicsRequestSchema.safeParse(request.body ?? {});
  if (!parsedBody.success) {
    return sendValidationError(
      response,
      'Topic inference payload is invalid.',
      parsedBody.error.flatten(),
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found.');
    }

    // Fetch chunks only from non-archived, non-PYQ resources in this project
    let chunksQuery = client
      .from('resource_chunks')
      .select(
        'id, chunk_index, page_number, text, resource_id, resources!inner(archived_at, resource_kind)',
      )
      .eq('project_id', projectId)
      .is('resources.archived_at', null)
      .neq('resources.resource_kind', 'PYQ')
      .order('chunk_index', { ascending: true })
      .range(0, 9999);

    if (
      parsedBody.data.resource_ids &&
      parsedBody.data.resource_ids.length > 0
    ) {
      chunksQuery = chunksQuery.in('resource_id', parsedBody.data.resource_ids);
    }

    const { data: chunks, error: chunksError } = await chunksQuery;
    if (chunksError) throw chunksError;

    if (!chunks || chunks.length === 0) {
      return sendError(
        response,
        400,
        'RESOURCE_NOT_READY',
        'No processed resource chunks found for this project. Ingest resources first.',
      );
    }

    const inferenceResult = await inferTopicsFromChunks(
      chunks,
      parsedBody.data.model_name,
      undefined,
      parsedBody.data.model_provider,
    );

    await persistInferredTopics(client, projectId, inferenceResult, chunks);

    return response.json({
      data: {
        chunk_count: inferenceResult.chunkCount,
        fallback_reason: inferenceResult.fallbackReason,
        is_fallback: inferenceResult.isFallback ?? false,
        model_used: inferenceResult.modelUsed,
        modules_inferred: inferenceResult.modules.length,
        status: 'SUCCESS',
      },
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * PATCH /api/v1/projects/:projectId/topics/:topicId
 * Update an existing topic name, description, or parent
 */
topicsRouter.patch('/:topicId', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const topicId = parseParamUuid(request, 'topicId');
  if (!projectId || !topicId) {
    return sendValidationError(response, 'Project id or topic id is invalid.');
  }

  const parsedBody = updateTopicSchema.safeParse(request.body);
  if (!parsedBody.success || !Object.keys(parsedBody.data).length) {
    return sendValidationError(
      response,
      'Topic update payload is invalid.',
      !parsedBody.success ? parsedBody.error.flatten() : {},
    );
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found.');
    }

    if (parsedBody.data.parent_id !== undefined) {
      await validateTopicParentAssignment({
        client,
        parentId: parsedBody.data.parent_id,
        projectId,
        topicId,
      });
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (parsedBody.data.name !== undefined) {
      updatePayload.name = parsedBody.data.name;
    }
    if (parsedBody.data.description !== undefined) {
      updatePayload.description = parsedBody.data.description;
    }
    if (parsedBody.data.sort_order !== undefined) {
      updatePayload.sort_order = parsedBody.data.sort_order;
    }
    if (parsedBody.data.parent_id !== undefined) {
      updatePayload.parent_id = parsedBody.data.parent_id;
    }

    const { data: topic, error: updateError } = await client
      .from('topics')
      .update(updatePayload)
      .eq('id', topicId)
      .eq('project_id', projectId)
      .is('archived_at', null)
      .select(TOPIC_FIELDS)
      .single();

    if (updateError) throw updateError;

    return response.json({
      data: topic,
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * POST /api/v1/projects/:projectId/topics/:topicId/archive
 * Archive topic (archive-first lifecycle, never hard-delete)
 */
topicsRouter.post('/:topicId/archive', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const topicId = parseParamUuid(request, 'topicId');
  if (!projectId || !topicId) {
    return sendValidationError(response, 'Project id or topic id is invalid.');
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found.');
    }

    const archiveTime = new Date().toISOString();

    const { data: topic, error: archiveError } = await client
      .from('topics')
      .update({ archived_at: archiveTime, is_active: false })
      .eq('id', topicId)
      .eq('project_id', projectId)
      .is('archived_at', null)
      .select(TOPIC_FIELDS)
      .single();

    if (archiveError) throw archiveError;

    const { error: childArchiveError } = await client
      .from('topics')
      .update({ archived_at: archiveTime, is_active: false })
      .eq('parent_id', topicId)
      .eq('project_id', projectId)
      .is('archived_at', null);

    if (childArchiveError) throw childArchiveError;

    return response.json({
      data: topic,
    });
  } catch (error) {
    return next(error);
  }
});

/**
 * GET /api/v1/projects/:projectId/topics/:topicId/evidence
 * Fetch grounding evidence chunks mapped to this topic
 */
topicsRouter.get('/:topicId/evidence', async (request, response, next) => {
  const projectId = parseParamUuid(request, 'projectId');
  const topicId = parseParamUuid(request, 'topicId');
  if (!projectId || !topicId) {
    return sendValidationError(response, 'Project id or topic id is invalid.');
  }

  try {
    const { accessToken, authUser } = getAuthContext(request);
    const client = createSupabaseUserClient(accessToken);

    const project = await ensureProjectAccess(client, projectId, authUser.id);
    if (!project) {
      return sendNotFound(response, 'Project not found.');
    }

    // Verify topic belongs to this project and is unarchived
    const { data: topic, error: topicError } = await client
      .from('topics')
      .select('id')
      .eq('id', topicId)
      .eq('project_id', projectId)
      .is('archived_at', null)
      .maybeSingle();

    if (topicError) throw topicError;
    if (!topic) {
      return sendNotFound(response, 'Topic not found.');
    }

    const { data: mappings, error: mapError } = await client
      .from('chunk_topics')
      .select(
        'chunk_id, confidence, source, resource_chunks (id, chunk_index, page_number, section_title, text, resource_id, resources (original_filename))',
      )
      .eq('topic_id', topicId);

    if (mapError) throw mapError;

    interface MappingRow {
      chunk_id: string;
      confidence: number | string | null;
      resource_chunks: {
        chunk_index: number;
        page_number: number | null;
        resource_id: string;
        resources?: { original_filename?: string } | null;
        section_title: string | null;
        text: string;
      } | null;
      source: 'AUTO_INFERRED' | 'USER_ASSIGNED';
    }

    const evidence = ((mappings ?? []) as unknown as MappingRow[]).map((m) => ({
      chunk_id: m.chunk_id,
      chunk_index: m.resource_chunks?.chunk_index ?? 0,
      confidence: m.confidence != null ? Number(m.confidence) : 0.95,
      page_number: m.resource_chunks?.page_number ?? null,
      resource_id: m.resource_chunks?.resource_id ?? '',
      resource_name:
        m.resource_chunks?.resources?.original_filename ?? 'Source Document',
      section_title: m.resource_chunks?.section_title ?? null,
      source: m.source,
      text: m.resource_chunks?.text ?? '',
    }));

    return response.json({
      data: evidence,
    });
  } catch (error) {
    return next(error);
  }
});
