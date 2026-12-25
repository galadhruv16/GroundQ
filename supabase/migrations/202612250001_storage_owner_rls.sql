-- GroundQ Storage Tenant Isolation: Restrict 'resources' bucket RLS to user-prefixed object keys
-- Migration: 202612250001_storage_owner_rls.sql
--
-- New uploads store objects under:
--   <auth.uid()>/<project_id>/<resource_id>/<filename>
-- avoiding cross-schema public.projects subqueries inside storage.objects RLS
-- while strictly isolating each authenticated user's objects at the Storage layer.
-- Backend background processing uses the service-role admin client and continues
-- reading legacy unprefixed paths seamlessly.

-- 1. Drop overly broad authenticated policies from 202610120001_storage_bucket_setup.sql
drop policy if exists "Allow authenticated uploads to resources" on storage.objects;
drop policy if exists "Allow authenticated selects to resources" on storage.objects;
drop policy if exists "Allow authenticated updates to resources" on storage.objects;

-- Idempotency guards for re-runs
drop policy if exists "Users can insert own objects in resources" on storage.objects;
drop policy if exists "Users can select own objects in resources" on storage.objects;
drop policy if exists "Users can update own objects in resources" on storage.objects;
drop policy if exists "Users can delete own objects in resources" on storage.objects;

-- 2. Enforce user-prefix ownership (split_part(name, '/', 1) = auth.uid()::text)
create policy "Users can insert own objects in resources"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'resources'
    and split_part(name, '/', 1) = auth.uid()::text
  );

create policy "Users can select own objects in resources"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'resources'
    and split_part(name, '/', 1) = auth.uid()::text
  );

create policy "Users can update own objects in resources"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'resources'
    and split_part(name, '/', 1) = auth.uid()::text
  )
  with check (
    bucket_id = 'resources'
    and split_part(name, '/', 1) = auth.uid()::text
  );

create policy "Users can delete own objects in resources"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'resources'
    and split_part(name, '/', 1) = auth.uid()::text
  );
