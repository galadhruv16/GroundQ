import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthSession } from '../../hooks/useAuthSession';

interface AuthGuardProps {
  children: ReactNode;
}

/**
 * Route guard that requires an active Supabase authentication session.
 * Redirects unauthenticated users to /sign-in while preserving pathname and query string.
 */
export function ProtectedRoute({ children }: AuthGuardProps) {
  const { isAuthenticated, isLoading } = useAuthSession();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="flex items-center gap-2 text-on-surface-variant text-body-sm">
          <span className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span>Loading workspace…</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const returnUrl = `${location.pathname}${location.search}`;
    return (
      <Navigate
        replace
        to={`/sign-in?redirectTo=${encodeURIComponent(returnUrl)}`}
      />
    );
  }

  return <>{children}</>;
}

/**
 * Route guard for public guest routes (Sign in, Sign up, Forgot Password).
 * Redirects authenticated users directly to /app.
 */
export function GuestRoute({ children }: AuthGuardProps) {
  const { isAuthenticated, isLoading } = useAuthSession();

  if (isLoading) {
    return null;
  }

  if (isAuthenticated) {
    return <Navigate replace to="/app" />;
  }

  return <>{children}</>;
}
