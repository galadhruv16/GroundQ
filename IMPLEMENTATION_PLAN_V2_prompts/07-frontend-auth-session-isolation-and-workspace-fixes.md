# TASK-07 — Frontend Auth Provider, User-Scoped Cache Isolation & Workspace Fixes

## 1. Task ID and title

`TASK-07` — Frontend Auth Provider, User-Scoped Cache Isolation & Workspace Fixes (`UI-AUTH`, `UI-WORK`)

## 2. Objective and expected outcome

Eliminate cross-user browser cache leakage, route-change auth spinner flashes, `?redirectTo=` loss, and `401` redirect loops via a single `AuthProvider` context + `userId`-namespaced `session-store`; fix `api-client.ts` HTML-200 swallowing & error-detail dropping; fix `WorkspacePage` zero telemetry, 20-project truncation, archived card 404 links, fake fallback email, and Create modal hidden errors; fix Landing/Auth/ErrorBoundary/Modal/Header defects and a11y gaps.

## 3. Prerequisites and parallel-safety

- **Prerequisites:** `TASK-02` (for real `GET /projects` counts & `+00:00` pagination cursor fix).
- **Parallel-safe:** Yes (with `TASK-03`).

## 4. Exact files to inspect and modify

- **Modify:** `apps/web/src/hooks/useAuthSession.ts`
- **Modify:** `apps/web/src/app/services/session-store.ts`
- **Modify:** `apps/web/src/lib/api-client.ts`, `apps/web/src/lib/download.ts`
- **Modify:** `apps/web/src/app/App.tsx`, `apps/web/src/app/components/AuthGuards.tsx`, `apps/web/src/app/components/ErrorBoundary.tsx`, `apps/web/src/app/components/ui.tsx`
- **Modify:** `apps/web/src/app/pages/AuthPages.tsx`, `apps/web/src/app/pages/LandingPage.tsx`, `apps/web/src/app/pages/WorkspacePage.tsx`
- **Modify:** `apps/web/src/components/ui/Modal.tsx`, `apps/web/src/components/layout/InferenceEngineModal.tsx`, `apps/web/src/components/layout/WorkspaceHeader.tsx`
- **Modify:** `apps/web/src/features/workspace/{ProjectCard,ProjectModals,WorkspaceTelemetryStrip,useWorkspaceProjects}.tsx|.ts`
- **Modify:** `apps/web/src/main.tsx` (wrap `<App />` in `<AuthProvider>` if placed there or inside `App.tsx`)
- **Modify Tests:** `apps/web/test/app.test.tsx`, `apps/web/test/api-client.test.ts`, `apps/web/test/workspace.test.tsx`

## 5. Relevant existing symbols, contracts, and final design decisions

- **`AuthProvider` (`apps/web/src/hooks/useAuthSession.ts`):**
  - Lift `useAuthSession` into React Context (`AuthProvider` + `useAuthSession()` hook consuming context, keeping a safe fallback when rendered standalone in unit tests).
  - Track `prevUserIdRef`: whenever `session?.user?.id` becomes `null` or changes to a different user, call `clearAllSessionCaches()` (`session-store.ts`) and `generationManager.resetAll()` (or clear active runs).
- **`session-store.ts`:**
  - Prefix keys with `userId` (`groundq_v2_${activeUserId}_cache_${projectId}`, `groundq_v2_${activeUserId}_practice_${projectId}`). Expose `setActiveCacheUserId(userId: string | null)` and `clearAllSessionCaches()`.
  - Preserve `undefined` for unvisited slices (`resources`, `topics`, `questions`) instead of coercing missing properties to `[]`!
- **`api-client.ts`:**
  - Export `setUnauthorizedHandler(cb: (() => void) | null)` invoked on HTTP `401` (signs out locally & clears caches before redirect to prevent `GuestRoute` loop).
  - If a non-204 `2xx` response has `content-type: text/html` or fails JSON parsing (when content-type isn't empty/mocked), throw `ApiError('Unexpected non-JSON server response.', response.status, 'INVALID_RESPONSE')` instead of silently returning `undefined`.
  - Append concise field-level Zod `error.details.fieldErrors` summary to `ApiError.message` when present.
- **`download.ts`:** defer `URL.revokeObjectURL(url)` with `window.setTimeout(..., 1000)` to prevent Safari/Chrome truncation.

## 6. Step-by-step implementation instructions

1. Update `session-store.ts`: `userId`-namespaced keys, `setActiveCacheUserId`, `clearAllSessionCaches`, preserve `undefined` vs `[]`, safe `try/catch` around `sessionStorage.setItem` quota errors.
2. Update `api-client.ts` & `download.ts` per Section 5.
3. Update `useAuthSession.ts` to provide `AuthProvider` context + cache clearing on user switch/sign-out + register `setUnauthorizedHandler` calling `supabase.auth.signOut({ scope: 'local' })` and `clearAllSessionCaches()`.
4. Update `App.tsx` & `AuthGuards.tsx`:
   - Wrap app in `<AuthProvider>` and use React Router `<Route element={<ProtectedRoute />}>` (`<Outlet />`) so navigating across pipeline tabs never remounts/flashes `"Loading workspace…"`.
   - Fix `GuestRoute` to redirect to `resolveSafeRedirect(searchParams.get('redirectTo'))` (default `/app`) instead of hardcoding `/app`.
   - Guard `/update-password` or handle loading/unauthenticated cleanly in `UpdatePasswordPage` (disable submit when `isLoading || !isAuthenticated || passwordsMismatch`; pass `showRules` to `PasswordStrengthMeter`).
5. Update `AuthPages.tsx`: trim email, reject whitespace-only `fullName`, enforce displayed password rules (`>=8` chars, upper+lower, number or symbol) on signup, clear caches on sign-in, clear form fields after email-confirm notice.
6. Update `ErrorBoundary.tsx`: gate raw `error.stack` behind `import.meta.env.DEV`.
7. Update `ui.tsx` & `LandingPage.tsx`:
   - Align mobile `Sign in` link breakpoint with `landing.css` (`min-[901px]:hidden` instead of `md:hidden`), add `aria-expanded`/`aria-controls`/Escape close to mobile menu toggle, link `Get started` to `/sign-up`, add `aria-pressed` to `QuestionBlueprint` preview toggles, change `"Save blueprint"` button label to `"Start with this blueprint"` (passing selections or routing cleanly), replace `hello@groundq.local` placeholder with non-dead text/contact note, and scroll to hash on `LandingPage` mount (`useEffect` on `location.hash`).
8. Update `Modal.tsx`, `InferenceEngineModal.tsx`, `WorkspaceHeader.tsx`:
   - `Modal`: add `isBusy` prop disabling backdrop/Escape close, body scroll lock, basic focus trap & focus restoration on close.
   - `InferenceEngineModal`: disable Close X, backdrop, Escape, and provider radios while `isBusy`.
   - `WorkspaceHeader`: remove unused `WorkspaceBackLink` export; make breadcrumb link visible/accessible on small screens (`<640px`); display real `userEmail` from `useAuthSession()` on `ProjectPipelineShell` too; disable `Sign out` while signing out.
9. Update `features/workspace/*` & `WorkspacePage.tsx`:
   - `useWorkspaceProjects.ts`: remove fake `'instructor@groundq.local'` initial state; fetch with `limit=100` and support `"Load more"` cursor pagination; use real `resource_count`/`topic_count`/`question_count` from `GET /projects`; add inline `createError` state inside Create modal (never rendered behind backdrop); reset Create fields on close; disable Close/Cancel while saving/renaming/archiving.
   - `WorkspacePage.tsx`: distinguish empty search result (`"No projects match '<query>'"` + Clear Search) from truly zero projects; add `role="tablist"`/`role="tab"`/`aria-selected` on Active/Archived tabs; remove hardcoded `"Local-First Engine Ready"` claim.
   - `ProjectCard.tsx`: disable/omit `View Resources`, `Topic Map`, `Open Workspace` links on archived projects (show `"Archived — read-only"` note); replace `"Delete Project"` / trash icon with `"Archive Project"` / archive icon; remove hardcoded `"100% Grounded"` / `"Zero hallucinations"` on empty projects.
   - `ProjectModals.tsx`: add `maxLength={120}` on title & `maxLength={1000}` on description; display `createError` inline inside Create modal.

## 7. Edge cases, security constraints, and boundaries

- Keep unit tests standalone-renderable even when rendered outside `<AuthProvider>` (default context value gracefully reads mockable hook or props).
- Do NOT use `lucide-react` or `shadcn/ui`; use existing custom `Icon` SVG component.
- Do NOT touch backend files or protected `docs/`.

## 8. Exact tests and verification commands

- Update/add tests in `apps/web/test/app.test.tsx`, `apps/web/test/api-client.test.ts`, and `apps/web/test/workspace.test.tsx`:
  - `session-store` isolates cached data between `user-a` and `user-b` and preserves `undefined` vs `[]`.
  - `apiRequest` throws `ApiError` on `200 text/html` and invokes unauthorized handler on `401`.
  - `GuestRoute` redirects authenticated user to safe `?redirectTo=/app/projects/123/questions` (never external URL).
  - Create Project modal displays inline error when API rejects, enforces `maxLength={120}`, and Workspace shows real counts & zero-search empty state.
  - Archived `ProjectCard` does not expose broken `Open Workspace` links.
- Run:
  - `corepack pnpm --filter @groundq/web test`
  - `corepack pnpm --filter @groundq/web typecheck`
  - `corepack pnpm lint`

## 9. Acceptance criteria

- Zero cross-user cache leakage; zero remount spinner flash between pipeline tabs.
- `WorkspaceTelemetryStrip` displays real counts from backend; archived cards never link to 404 routes.
- All web tests, typecheck, and lint pass with exit code `0`.

## 10. Required completion note

Report: files modified, Auth/cache isolation changes, tests run and exact results.
