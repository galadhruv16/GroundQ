# TASK-01 — Database RLS Hardening, Archive-First Guards, Vector Dedup Schema & Atomic RPCs

## 1. Task ID and title

`TASK-01` — Database RLS Hardening, Archive-First Guards, Vector Dedup Schema & Atomic RPCs (`REV-101`, `REV-102`, `REV-104`, `REV-109`, `REV-111`, `REV-112`, `REV-113`)

## 2. Objective and expected outcome

Create one additive, backward-compatible SQL migration (`supabase/migrations/202612260001_production_hardening_and_question_vectors.sql`) that closes all cross-tenant and cross-project RLS holes, enforces archive-first retention (no direct `DELETE`), eliminates `ON DELETE CASCADE` citation loss during reprocessing, adds `resources.active_processing_run_id`, adds `question_versions.embedding vector(768)` + HNSW + `match_project_questions` RPC, hardens `match_resource_chunks`, adds missing indexes and `CHECK`/`UNIQUE` constraints, and introduces atomic `FOR UPDATE` RPCs for `sort_order` and `version_number`.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** None.
- **Parallel-safe:** Yes (with `TASK-02`).

## 4. Exact files to inspect and create/modify

- **Create:** `supabase/migrations/202612260001_production_hardening_and_question_vectors.sql`
- **Create:** `apps/api/test/db-migrations.test.ts`
- **Inspect (do not edit):**
  - `supabase/migrations/202610110001_resources_and_processing.sql`
  - `supabase/migrations/202610110002_resource_chunks.sql`
  - `supabase/migrations/202610110003_topics_and_chunk_mappings.sql`
  - `supabase/migrations/202610120002_generation_and_questions.sql`
  - `supabase/migrations/202612030001_pgvector_hnsw_and_duplicate_matches.sql`
  - `supabase/migrations/202612120001_security_and_indexes_hardening.sql`
  - `supabase/migrations/202612250001_storage_owner_rls.sql`

## 5. Relevant existing symbols, contracts, and final design decisions

- **Never edit prior migrations.** Put every change in `202612260001_production_hardening_and_question_vectors.sql`.
- **Required RPC signatures (exact):**
  - `public.match_project_questions(match_project_id UUID, query_embedding vector(768), match_count INTEGER DEFAULT 20, exclude_question_id UUID DEFAULT NULL)` → `RETURNS TABLE (question_id UUID, question_version_id UUID, question_text TEXT, similarity DOUBLE PRECISION)` (`LANGUAGE sql STABLE SECURITY INVOKER`).
  - `public.allocate_next_question_sort_order(p_project_id UUID, p_count INTEGER DEFAULT 1)` → `RETURNS INTEGER` (locks `public.projects` row `FOR UPDATE`, returns first allocated `sort_order`).
  - `public.next_question_version_number(p_question_id UUID)` → `RETURNS INTEGER` (locks `public.questions` row `FOR UPDATE`, returns `COALESCE(MAX(version_number), 0) + 1`).
- **Archive-first rule:** Split `FOR ALL` RLS policies on `generation_presets`, `generation_blueprints`, `generation_runs`, `generation_plan_items`, `generation_attempts`, `questions`, `question_versions`, `question_options`, `question_source_refs`, `validation_runs`, `validation_checks`, `duplicate_matches` into explicit `SELECT`, `INSERT`, and `UPDATE` policies (NO `DELETE`). Also drop the direct authenticated `DELETE` policy added in `202612250001_storage_owner_rls.sql` on `storage.objects`. (`chunk_topics` may retain `DELETE` only for owner-verified topic remapping.)
- **Cross-project & cross-tenant rule:** Every RLS `WITH CHECK` must verify `owner_id = auth.uid()` AND matching `project_id` on both ends of any join/FK.

## 6. Step-by-step implementation instructions

1. Write `supabase/migrations/202612260001_production_hardening_and_question_vectors.sql` in ordered idempotent sections:
   - **Section A — `generation_presets` hardening:**
     - Add `CHECK (NOT is_system OR (owner_id IS NULL AND project_id IS NULL))` (use `NOT VALID` then `VALIDATE CONSTRAINT` or guard via `DO $$ IF NOT EXISTS`).
     - Add `UNIQUE INDEX IF NOT EXISTS uq_generation_presets_system_name ON public.generation_presets (lower(btrim(name))) WHERE is_system = true AND archived_at IS NULL`.
     - Replace `presets_manage` `FOR ALL` with explicit `SELECT`, `INSERT` (`WITH CHECK (is_system = false AND owner_id = auth.uid() AND (project_id IS NULL OR EXISTS (...projects owned...)))`), and `UPDATE` (same `USING`/`WITH CHECK` with `is_system = false`).
   - **Section B — `generation_blueprints`, `generation_runs`, `plan_items`, `attempts` RLS:**
     - Drop `FOR ALL` policies; replace with explicit `SELECT`/`INSERT`/`UPDATE` policies verifying `EXISTS (SELECT 1 FROM public.projects p WHERE p.id = <table>.project_id AND p.owner_id = auth.uid())` (and matching `blueprint_id` / `topic_id` project ownership where non-null).
   - **Section C — `resource_chunks`, `topics`, `chunk_topics`, `questions`, `question_versions`, `question_options`, `question_source_refs`, `validation_*`, `duplicate_matches` RLS:**
     - `resource_chunks`: ensure `r.project_id = resource_chunks.project_id AND p.owner_id = auth.uid()`.
     - `topics`: add `CHECK (parent_id IS NULL OR parent_id <> id)` and ensure `parent_id` (if non-null) belongs to the same `project_id` in RLS `WITH CHECK`.
     - `chunk_topics`: verify BOTH `topic_id` and `chunk_id` belong to the SAME `project_id` owned by `auth.uid()`.
     - `question_versions`: verify `topic_id` (if non-null) belongs to the same `project_id` as parent question; split `FOR ALL` into `SELECT`/`INSERT`/`UPDATE` (no `DELETE`).
     - `question_source_refs`: verify `chunk_id` belongs to the same `project_id` as `question_version_id`; split `FOR ALL` into `SELECT`/`INSERT`/`UPDATE`.
     - `questions`, `question_options`, `validation_runs`, `validation_checks`: split `FOR ALL` into `SELECT`/`INSERT`/`UPDATE`.
     - `duplicate_matches`: require `p.id = mp.id AND p.owner_id = auth.uid()` in both `USING` and `WITH CHECK`; split `FOR ALL` into `SELECT`/`INSERT`/`UPDATE`.
     - Drop direct `storage.objects` authenticated `DELETE` policy (matching policy name in `202612250001_storage_owner_rls.sql`).
   - **Section D — FK & CHECK constraint hardening:**
     - Alter `question_source_refs` FK on `chunk_id` from `ON DELETE CASCADE` to `ON DELETE RESTRICT` (drop constraint by looking up `pg_constraint` dynamically in `DO $$` or known name `question_source_refs_chunk_id_fkey`, then recreate).
     - Add safe `CHECK` constraints (using `DO $$` guards): `generation_runs.requested_count > 0`, `accepted_count >= 0`, `review_count >= 0`, `duplicate_policy IN ('PREVENT','ALLOW')`, `model_provider IN ('ollama','gemini','groq')`, `questions.status IN ('AVAILABLE','ACCEPTED','REJECTED','FLAGGED')`, `question_versions.version_number >= 1`, `question_versions.origin IN ('AI_GENERATED','AI_REGENERATED','INSTRUCTOR_EDITED')`, `question_options.option_index >= 0`, `question_source_refs.relevance_score IS NULL OR (relevance_score BETWEEN 0 AND 1)`, `validation_runs.overall_result IN ('PASS','FAIL','REVIEW')`, `validation_checks.result IN ('PASS','FAIL','WARNING','NOT_APPLICABLE')`.
     - Update stale SQL defaults: `generation_runs.model_name DEFAULT 'mistral:latest'`, `validation_runs.validator_version DEFAULT 'v2.0.0'`.
     - Deduplicate existing `duplicate_matches` keeping newest row per `(question_version_id, matched_question_version_id)`, then add `UNIQUE (question_version_id, matched_question_version_id)`.
   - **Section E — `resources.active_processing_run_id` & backfill:**
     - `ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS active_processing_run_id UUID REFERENCES public.resource_processing_runs(id) ON DELETE SET NULL;`
     - Backfill each resource's `active_processing_run_id` to its newest `resource_processing_runs` row with `status = 'READY'`.
   - **Section F — `question_versions.embedding vector(768)` + HNSW + `match_project_questions` RPC:**
     - `ALTER TABLE public.question_versions ADD COLUMN IF NOT EXISTS embedding vector(768);`
     - `CREATE INDEX IF NOT EXISTS idx_question_versions_embedding_hnsw ON public.question_versions USING hnsw (embedding vector_cosine_ops) WHERE embedding IS NOT NULL;`
     - Create `public.match_project_questions(...)` filtering `q.project_id = match_project_id`, `q.archived_at IS NULL`, `p.archived_at IS NULL`, `qv.id = q.current_version_id`, `qv.embedding IS NOT NULL`, `(exclude_question_id IS NULL OR q.id <> exclude_question_id)`, ordered by `qv.embedding <=> query_embedding ASC`, capped `LIMIT GREATEST(1, LEAST(match_count, 200))`.
   - **Section G — Harden `public.match_resource_chunks(...)`:**
     - Recreate as `LANGUAGE plpgsql STABLE SECURITY INVOKER` (same signature/return columns as `202612030001`).
     - Join `public.projects p ON p.id = rc.project_id` requiring `p.archived_at IS NULL`.
     - Require `r.archived_at IS NULL` AND `(r.active_processing_run_id IS NULL OR rc.processing_run_id = r.active_processing_run_id)`.
     - Inside PL/pgSQL, attempt `PERFORM set_config('hnsw.iterative_scan', 'strict_order', true)` inside a `BEGIN ... EXCEPTION WHEN OTHERS THEN NULL; END;` block so pgvector < 0.8 does not fail.
   - **Section H — Missing indexes & drop exact duplicates:**
     - Add: `idx_questions_generation_run (generation_run_id)`, `idx_questions_current_version (current_version_id)`, `idx_question_versions_topic (topic_id)`, `idx_generation_presets_owner_project (owner_id, project_id)`, `idx_resource_chunks_project_run (project_id, processing_run_id)`, `uq_resource_processing_runs_active ON public.resource_processing_runs (resource_id) WHERE status IN ('PENDING', 'RUNNING')`.
     - Add FK indexes: `generation_runs (blueprint_id)`, `generation_runs (created_by)`, `resources (uploaded_by)`, `generation_blueprints (created_by)`, `generation_attempts (generation_run_id)`.
     - Drop exact redundant indexes: `chunk_topics_chunk_idx`, `idx_plan_items_run`, `idx_question_versions_question`, `idx_question_options_version`.
   - **Section I — Atomic `FOR UPDATE` RPCs:**
     - Implement `public.allocate_next_question_sort_order(p_project_id UUID, p_count INTEGER DEFAULT 1)` (`SECURITY INVOKER`, validates caller owns project via RLS / `auth.uid()` check, `SELECT id FROM public.projects WHERE id = p_project_id FOR UPDATE`, computes `COALESCE(MAX(sort_order), 0) + 1`).
     - Implement `public.next_question_version_number(p_question_id UUID)` (`SECURITY INVOKER`, `SELECT id FROM public.questions WHERE id = p_question_id FOR UPDATE`, returns `COALESCE(MAX(version_number), 0) + 1`).
     - Wait: note `allocate_next_question_sort_order` with `p_count` returns the starting `sort_order` (caller assigns `start + 0`, `start + 1`, ...); grant `EXECUTE` to `authenticated` and `service_role`.
2. Create `apps/api/test/db-migrations.test.ts`:
   - Read `supabase/migrations/202612260001_production_hardening_and_question_vectors.sql` and verify statically:
     - Contains `is_system = false` on preset policies and `CHECK (NOT is_system`.
     - Contains zero `FOR ALL` policy definitions.
     - Contains `ON DELETE RESTRICT` for `question_source_refs`.
     - Defines `active_processing_run_id`, `question_versions` `embedding vector(768)`, `match_project_questions`, `match_resource_chunks`, `allocate_next_question_sort_order`, `next_question_version_number`, and `uq_resource_processing_runs_active`.
   - Add an optional `describe.skipIf(!process.env.TEST_DATABASE_URL)` live-DB block documenting/testing RLS enforcement when a local Postgres/Supabase URL is supplied.

## 7. Edge cases, security constraints, and boundaries

- Do NOT modify any existing migration files (`202610080001`–`202612250001`).
- Do NOT drop tables, columns, or existing user rows.
- Do NOT use `SECURITY DEFINER` on `match_project_questions` or `match_resource_chunks` (must remain `SECURITY INVOKER`).
- Do NOT touch `docs/` files or application source code in this task.

## 8. Exact tests and verification commands

- `corepack pnpm --filter @groundq/api test`
- `corepack pnpm --filter @groundq/api typecheck`
- `corepack pnpm lint`

## 9. Acceptance criteria

- `supabase/migrations/202612260001_production_hardening_and_question_vectors.sql` exists, is syntactically valid PostgreSQL, idempotent (`IF NOT EXISTS` / `DROP POLICY IF EXISTS` / `DO $$` guards), and covers Sections A–I.
- Zero `FOR ALL` policies created in the new migration.
- `apps/api/test/db-migrations.test.ts` passes cleanly alongside all existing API tests.

## 10. Required completion note

Report: files created, sections implemented in migration, tests run and exact exit codes/counts, and explicit note that applying `202612250001` + `202612260001` to hosted Supabase remains an operator step.
