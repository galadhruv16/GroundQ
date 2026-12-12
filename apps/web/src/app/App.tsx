import { Suspense, lazy } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom';
import { GuestRoute, ProtectedRoute } from './components/AuthGuards';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  CreateAccountPage,
  PasswordRecoveryPage,
  SignInPage,
  UpdatePasswordPage,
} from './pages/AuthPages';
import { LandingPage } from './pages/LandingPage';

const WorkspacePage = lazy(() =>
  import('./pages/WorkspacePage').then((m) => ({ default: m.WorkspacePage })),
);
const ProjectResourcesPage = lazy(() =>
  import('./pages/ProjectResourcesPage').then((m) => ({
    default: m.ProjectResourcesPage,
  })),
);
const ProjectTopicsPage = lazy(() =>
  import('./pages/ProjectTopicsPage').then((m) => ({
    default: m.ProjectTopicsPage,
  })),
);
const ProjectGenerationPage = lazy(() =>
  import('./pages/ProjectGenerationPage').then((m) => ({
    default: m.ProjectGenerationPage,
  })),
);
const ProjectQuestionsPage = lazy(() =>
  import('./pages/ProjectQuestionsPage').then((m) => ({
    default: m.ProjectQuestionsPage,
  })),
);
const ProjectExportStudioPage = lazy(() =>
  import('./pages/ProjectExportStudioPage').then((m) => ({
    default: m.ProjectExportStudioPage,
  })),
);
const ProjectPracticeStudioPage = lazy(() =>
  import('./pages/ProjectPracticeStudioPage').then((m) => ({
    default: m.ProjectPracticeStudioPage,
  })),
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface">
      <div className="flex items-center gap-2 text-on-surface-variant text-body-sm">
        <span className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span>Loading workspace…</span>
      </div>
    </div>
  );
}

function LegacyProjectRedirect() {
  const { projectId, '*': rest } = useParams<{
    projectId: string;
    '*': string;
  }>();
  const location = useLocation();
  const target = `/app/projects/${projectId}/${rest || 'resources'}${location.search}`;
  return <Navigate replace to={target} />;
}

export function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route element={<LandingPage />} path="/" />
            <Route
              element={
                <GuestRoute>
                  <SignInPage />
                </GuestRoute>
              }
              path="/sign-in"
            />
            <Route
              element={
                <GuestRoute>
                  <CreateAccountPage />
                </GuestRoute>
              }
              path="/sign-up"
            />
            <Route
              element={
                <GuestRoute>
                  <PasswordRecoveryPage />
                </GuestRoute>
              }
              path="/password-recovery"
            />
            <Route element={<UpdatePasswordPage />} path="/update-password" />
            <Route
              element={
                <ProtectedRoute>
                  <WorkspacePage />
                </ProtectedRoute>
              }
              path="/app"
            />
            <Route
              element={
                <ProtectedRoute>
                  <ProjectResourcesPage />
                </ProtectedRoute>
              }
              path="/app/projects/:projectId/resources"
            />
            <Route
              element={
                <ProtectedRoute>
                  <ProjectTopicsPage />
                </ProtectedRoute>
              }
              path="/app/projects/:projectId/topics"
            />
            <Route
              element={
                <ProtectedRoute>
                  <ProjectGenerationPage />
                </ProtectedRoute>
              }
              path="/app/projects/:projectId/generation"
            />
            <Route
              element={
                <ProtectedRoute>
                  <ProjectQuestionsPage />
                </ProtectedRoute>
              }
              path="/app/projects/:projectId/questions"
            />
            <Route
              element={
                <ProtectedRoute>
                  <ProjectExportStudioPage />
                </ProtectedRoute>
              }
              path="/app/projects/:projectId/export"
            />
            <Route
              element={
                <ProtectedRoute>
                  <ProjectPracticeStudioPage />
                </ProtectedRoute>
              }
              path="/app/projects/:projectId/practice"
            />
            <Route
              element={
                <ProtectedRoute>
                  <LegacyProjectRedirect />
                </ProtectedRoute>
              }
              path="/projects/:projectId/*"
            />
            <Route element={<Navigate replace to="/app" />} path="*" />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
