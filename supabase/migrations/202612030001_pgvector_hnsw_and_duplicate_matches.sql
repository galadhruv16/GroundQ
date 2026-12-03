-- GroundQ Migration: pgvector HNSW Index, Semantic Chunk Retrieval RPC, and Duplicate Matches Ledger
-- Migration: 202612030001_pgvector_hnsw_and_duplicate_matches.sql

-- 1. HNSW cosine similarity index on 768-d resource_chunks embeddings
CREATE INDEX IF NOT EXISTS resource_chunks_embedding_hnsw_idx
  ON public.resource_chunks
  USING hnsw (embedding vector_cosine_ops)
  WHERE embedding IS NOT NULL;

-- 2. Project-scoped semantic chunk retrieval RPC (RLS-respecting SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.match_resource_chunks(
  match_project_id UUID,
  query_embedding vector(768),
  match_count INTEGER DEFAULT 20,
  exclude_pyq BOOLEAN DEFAULT true,
  filter_topic_id UUID DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  resource_id UUID,
  chunk_index INTEGER,
  text TEXT,
  page_number INTEGER,
  slide_number INTEGER,
  section_title TEXT,
  similarity DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    rc.id,
    rc.resource_id,
    rc.chunk_index,
    rc.text,
    rc.page_number,
    rc.slide_number,
    rc.section_title,
    (1 - (rc.embedding <=> query_embedding))::DOUBLE PRECISION AS similarity
  FROM public.resource_chunks rc
  INNER JOIN public.resources r
    ON r.id = rc.resource_id
  WHERE rc.project_id = match_project_id
    AND rc.embedding IS NOT NULL
    AND r.archived_at IS NULL
    AND (NOT exclude_pyq OR r.resource_kind <> 'PYQ')
    AND (
      filter_topic_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.chunk_topics ct
        WHERE ct.chunk_id = rc.id
          AND ct.topic_id = filter_topic_id
      )
    )
  ORDER BY rc.embedding <=> query_embedding ASC
  LIMIT GREATEST(1, LEAST(match_count, 200));
$$;

-- 3. Semantic Duplicate Matches Audit Table (DATABASE_DESIGN.md §26)
CREATE TABLE IF NOT EXISTS public.duplicate_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_version_id UUID NOT NULL REFERENCES public.question_versions(id) ON DELETE CASCADE,
  matched_question_version_id UUID NOT NULL REFERENCES public.question_versions(id) ON DELETE CASCADE,
  similarity_score NUMERIC(7,6) NOT NULL CHECK (similarity_score >= 0 AND similarity_score <= 1),
  decision TEXT NOT NULL CHECK (decision IN ('DUPLICATE', 'NOT_DUPLICATE', 'REVIEW')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_duplicate_matches_not_self CHECK (question_version_id <> matched_question_version_id)
);

CREATE INDEX IF NOT EXISTS idx_duplicate_matches_qv
  ON public.duplicate_matches (question_version_id);

CREATE INDEX IF NOT EXISTS idx_duplicate_matches_matched_qv
  ON public.duplicate_matches (matched_question_version_id);

ALTER TABLE public.duplicate_matches ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'duplicate_matches' AND policyname = 'duplicate_matches_manage'
  ) THEN
    CREATE POLICY duplicate_matches_manage ON public.duplicate_matches
      FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.question_versions qv
          JOIN public.questions q ON q.id = qv.question_id
          JOIN public.projects p ON p.id = q.project_id
          WHERE qv.id = duplicate_matches.question_version_id
            AND p.owner_id = auth.uid()
        )
        AND EXISTS (
          SELECT 1
          FROM public.question_versions mqv
          JOIN public.questions mq ON mq.id = mqv.question_id
          JOIN public.projects mp ON mp.id = mq.project_id
          WHERE mqv.id = duplicate_matches.matched_question_version_id
            AND mp.owner_id = auth.uid()
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1
          FROM public.question_versions qv
          JOIN public.questions q ON q.id = qv.question_id
          JOIN public.projects p ON p.id = q.project_id
          WHERE qv.id = duplicate_matches.question_version_id
            AND p.owner_id = auth.uid()
        )
        AND EXISTS (
          SELECT 1
          FROM public.question_versions mqv
          JOIN public.questions mq ON mq.id = mqv.question_id
          JOIN public.projects mp ON mp.id = mq.project_id
          WHERE mqv.id = duplicate_matches.matched_question_version_id
            AND mp.owner_id = auth.uid()
        )
      );
  END IF;
END $$;
