# TASK-01 — Harden Supabase Storage RLS and CORS Allowlist

## 1. Task ID and title

`TASK-01` — Harden Supabase Storage RLS and CORS Allowlist (`REV-001`, `REV-010`)

## 2. Objective and expected outcome

Eliminate the Critical cross-tenant Supabase Storage read/upload/overwrite vulnerability in the `resources` bucket and tighten Express CORS origin validation so arbitrary `https://*.vercel.app` origins and production `localhost` origins are rejected when `credentials: true` is enabled.

## 3. Prerequisites and dependency order

- **Prerequisites:** None.
- **Parallel-safe:** Yes (independent of `TASK-02`, `TASK-03`, `TASK-07`).

## 4. Exact files to inspect and create/modify

- **Create:** `supabase/migrations/202612250001_storage_owner_rls.sql`
- **Modify:** `apps/api/src/routes/resources/upload.ts`
- **Modify:** `apps/api/src/app.ts`
- **Create:** `apps/api/test/security-hardening.test.ts`
- **Inspect for context:** `supabase/migrations/202610120001_storage_bucket_setup.sql`, `apps/api/src/config/env.ts`, `apps/web/src/features/resources/useProjectResources.ts` (lines 515–560 confirm frontend uploads to `storage_path` returned by `upload-init`).

## 5. Existing symbols, contracts, and final design decisions

- **Storage path contract (final decision):** Prefix new bucket object keys with `${authUser.id}/`:
  - `bucketObjectKey = "${authUser.id}/${projectId}/${resourceId}/${safeFilename}"`
  - `storagePath = "resources/${bucketObjectKey}"`
  - Why: Avoids failing cross-schema `public.projects` subqueries inside `storage.objects` RLS while guaranteeing strict per-user tenant isolation via `split_part(name, '/', 1) = auth.uid()::text`.
- **Legacy objects:** Backend `processResourcePipeline` uses `createSupabaseAdminClient()`, so legacy objects without `${authUser.id}/` remain readable for processing. Do NOT break `existing.storage_path.startsWith('resources/')` stripping in `upload.ts`.
- **CORS allowlist (final decision):** Treat `env.WEB_ORIGIN` as a comma-separated list of exact allowed origins (`trimmed`, trailing slash removed). Allow `localhost`/`127.0.0.1` ONLY when `env.NODE_ENV !== 'production'`. Remove the wildcard `parsed.hostname.endsWith('.vercel.app')` branch completely.

## 6. Step-by-step implementation instructions

1. Create `supabase/migrations/202612250001_storage_owner_rls.sql`:
   - Drop the overly broad policies from `202610120001_storage_bucket_setup.sql`:
     - `"Allow authenticated uploads to resources"`
     - `"Allow authenticated selects to resources"`
     - `"Allow authenticated updates to resources"`
   - Create user-scoped policies on `storage.objects` for `authenticated`:
     - `INSERT` (`with check (bucket_id = 'resources' and split_part(name, '/', 1) = auth.uid()::text)`)
     - `SELECT` (`using (bucket_id = 'resources' and split_part(name, '/', 1) = auth.uid()::text)`)
     - `UPDATE` (`using (bucket_id = 'resources' and split_part(name, '/', 1) = auth.uid()::text) with check (bucket_id = 'resources' and split_part(name, '/', 1) = auth.uid()::text)`)
     - `DELETE` (`using (bucket_id = 'resources' and split_part(name, '/', 1) = auth.uid()::text)`)
2. In `apps/api/src/routes/resources/upload.ts`:
   - Change `const bucketObjectKey = \`${projectId}/${resourceId}/${safeFilename}\`;` to `const bucketObjectKey = \`${authUser.id}/${projectId}/${resourceId}/${safeFilename}\`;`.
   - Ensure `finalize` (`POST /`) still strips `'resources/'` cleanly and validates object existence via `client.storage.from('resources').list(parentPath, { search: filename })`.
3. In `apps/api/src/app.ts`:
   - Parse `allowedOrigins = env.WEB_ORIGIN.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean)`.
   - Export `isAllowedOrigin(origin: string, allowedOriginConfig: string, nodeEnv: string = env.NODE_ENV): boolean` for direct unit testing.
   - Return `true` only if `allowedOrigins.includes(origin.replace(/\/+$/, ''))`, OR (`nodeEnv !== 'production'` and parsed hostname is `localhost` or `127.0.0.1`).
   - Do not allow `allowedOrigin === '*'` with `credentials: true` in `production`; reject disallowed origins with `new Error('CORS request rejected: unauthorized origin')` (mapped to `403 FORBIDDEN` by `errorHandler`).
4. Create `apps/api/test/security-hardening.test.ts` testing:
   - `isAllowedOrigin` rejects `https://attacker.vercel.app` when `WEB_ORIGIN='https://groundq.vercel.app'` and `nodeEnv='production'`.
   - `isAllowedOrigin` accepts exact origin `https://groundq.vercel.app` and multiple comma-separated origins.
   - `isAllowedOrigin` rejects `http://localhost:5173` when `nodeEnv='production'` (unless explicitly listed) and accepts it in `development`/`test`.
   - Supertest against `createApp()` returns `403` for unauthorized `Origin` header.

## 7. Edge cases, security constraints, and boundaries

- Do not touch `docs/` files.
- Do not weaken `public.*` table RLS policies.
- Do not expose `SUPABASE_SERVICE_ROLE_KEY` to `apps/web`.
- Do not modify existing migration `202610120001_storage_bucket_setup.sql` (always add a new ordered migration).

## 8. Exact tests and verification commands

Run from `D:\QuestionGeneration`:

- `corepack pnpm --filter @groundq/api test`
- `corepack pnpm --filter @groundq/api typecheck`
- `corepack pnpm lint`

## 9. Acceptance criteria

- `supabase/migrations/202612250001_storage_owner_rls.sql` exists and enforces `split_part(name, '/', 1) = auth.uid()::text` on `SELECT`, `INSERT`, `UPDATE`, `DELETE` for `resources`.
- `apps/api/src/routes/resources/upload.ts` prefixes new `bucketObjectKey` with `${authUser.id}/`.
- `isAllowedOrigin` rejects `https://attacker.vercel.app` in production and passes all new tests in `security-hardening.test.ts`.
- All API tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Append a `TASK-01` section to `IMPLEMENTATION_REPORT.md` recording: files created/modified, exact behavior implemented, exact commands run and pass/fail outputs, and any deviations or blockers (including a note that the new SQL migration must be applied to the hosted Supabase project during deployment).
