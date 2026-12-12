import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon, Logo } from '../../app/components/ui';
import { generationManager } from '../../app/services/generation-manager';
import { clearAllSessionCaches } from '../../app/services/session-store';
import { getSupabaseClient } from '../../lib/supabase';

export interface WorkspaceHeaderProps {
  breadcrumb?: ReactNode;
  centerSlot?: ReactNode;
  rightSlot?: ReactNode;
  showSignOut?: boolean;
  userEmail?: string;
}

/**
 * Shared top navigation bar for authenticated workspace and project views.
 * Guarantees complete session cache & background polling cleanup on sign-out.
 */
export function WorkspaceHeader({
  breadcrumb,
  centerSlot,
  rightSlot,
  showSignOut = true,
  userEmail,
}: WorkspaceHeaderProps) {
  const navigate = useNavigate();

  const handleSignOut = async () => {
    try {
      clearAllSessionCaches();
      generationManager.clearAll();
      await getSupabaseClient().auth.signOut();
    } catch {
      // Proceed to sign-in even if signOut fails offline
    }
    navigate('/sign-in', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 h-14 bg-surface/90 backdrop-blur-md border-b border-outline-variant/40 px-4 sm:px-6 flex items-center justify-between gap-4 print:hidden">
      <div className="flex items-center gap-3 min-w-0">
        <Logo to="/app" />
        {breadcrumb && (
          <div className="hidden sm:flex items-center gap-2 text-xs text-on-surface-variant min-w-0">
            <span className="text-outline-variant">/</span>
            {breadcrumb}
          </div>
        )}
      </div>

      {centerSlot && (
        <div className="hidden md:flex items-center gap-2">{centerSlot}</div>
      )}

      <div className="flex items-center gap-3 shrink-0">
        {rightSlot}
        {userEmail && (
          <span
            className="hidden lg:inline-flex items-center gap-1.5 text-xs font-mono text-on-surface-variant bg-surface-container px-2.5 py-1 rounded border border-outline-variant/40 max-w-[220px] truncate"
            title={userEmail}
          >
            <Icon name="verified" size={12} />
            <span className="truncate">{userEmail}</span>
          </span>
        )}
        {showSignOut && (
          <button
            className="text-xs font-medium text-on-surface-variant hover:text-error transition-colors px-2.5 py-1.5 rounded hover:bg-error-container/30"
            onClick={() => void handleSignOut()}
            type="button"
          >
            Sign out
          </button>
        )}
      </div>
    </header>
  );
}

export function WorkspaceBackLink({
  label = 'All projects',
}: {
  label?: string;
}) {
  return (
    <Link
      className="hover:text-primary transition-colors font-medium truncate"
      to="/app"
    >
      {label}
    </Link>
  );
}
