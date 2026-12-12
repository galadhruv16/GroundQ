-- GroundQ Security, Storage, Trigger & Index Hardening
-- Migration: 202612120001_security_and_indexes_hardening.sql

-- 1. Align 'resources' storage bucket limit (100 MB) and digital document MIME types
--    (PDF, DOCX, PPTX) with @groundq/contracts and backend extraction support.
update storage.buckets
set
  file_size_limit = 104857600,
  allowed_mime_types = array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
where id = 'resources';

-- 2. Enforce project ownership in RLS for generation_presets and generation_blueprints
drop policy if exists "presets_manage" on public.generation_presets;
create policy "presets_manage"
  on public.generation_presets for all
  using (
    owner_id = auth.uid()
    and (
      project_id is null
      or exists (
        select 1 from public.projects p
        where p.id = generation_presets.project_id
          and p.owner_id = auth.uid()
      )
    )
  )
  with check (
    owner_id = auth.uid()
    and (
      project_id is null
      or exists (
        select 1 from public.projects p
        where p.id = generation_presets.project_id
          and p.owner_id = auth.uid()
      )
    )
  );

drop policy if exists "blueprints_manage" on public.generation_blueprints;
create policy "blueprints_manage"
  on public.generation_blueprints for all
  using (
    exists (
      select 1 from public.projects p
      where p.id = generation_blueprints.project_id
        and p.owner_id = auth.uid()
    )
  )
  with check (
    created_by = auth.uid()
    and exists (
      select 1 from public.projects p
      where p.id = generation_blueprints.project_id
        and p.owner_id = auth.uid()
    )
  );

-- 3. Add missing updated_at triggers across domain tables
drop trigger if exists topics_set_updated_at on public.topics;
create trigger topics_set_updated_at
  before update on public.topics
  for each row execute procedure public.set_updated_at();

drop trigger if exists generation_presets_set_updated_at on public.generation_presets;
create trigger generation_presets_set_updated_at
  before update on public.generation_presets
  for each row execute procedure public.set_updated_at();

drop trigger if exists generation_blueprints_set_updated_at on public.generation_blueprints;
create trigger generation_blueprints_set_updated_at
  before update on public.generation_blueprints
  for each row execute procedure public.set_updated_at();

drop trigger if exists generation_runs_set_updated_at on public.generation_runs;
create trigger generation_runs_set_updated_at
  before update on public.generation_runs
  for each row execute procedure public.set_updated_at();

drop trigger if exists generation_plan_items_set_updated_at on public.generation_plan_items;
create trigger generation_plan_items_set_updated_at
  before update on public.generation_plan_items
  for each row execute procedure public.set_updated_at();

drop trigger if exists questions_set_updated_at on public.questions;
create trigger questions_set_updated_at
  before update on public.questions
  for each row execute procedure public.set_updated_at();

-- 4. Add query-performance indexes for questions, validation, and provenance lookups
create index if not exists idx_questions_project_status
  on public.questions (project_id, status)
  where archived_at is null;

create index if not exists idx_questions_project_created_at
  on public.questions (project_id, created_at desc)
  where archived_at is null;

create index if not exists idx_validation_runs_version_created
  on public.validation_runs (question_version_id, created_at desc);

create index if not exists idx_validation_checks_run_type
  on public.validation_checks (validation_run_id, check_type);

create index if not exists idx_question_source_refs_chunk
  on public.question_source_refs (chunk_id);
