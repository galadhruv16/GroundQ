import { useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseClient } from '../lib/supabase';

export interface AuthSessionState {
  isAuthenticated: boolean;
  isLoading: boolean;
  session: Session | null;
  user: User | null;
}

/**
 * Shared Supabase session hook that resolves the current session once and
 * subscribes to auth state changes with clean unmount handling.
 */
export function useAuthSession(): AuthSessionState {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let subscription: { unsubscribe: () => void } | undefined;

    try {
      const supabase = getSupabaseClient();

      void supabase.auth
        .getSession()
        .then(({ data }) => {
          if (mounted) {
            setSession(data.session ?? null);
            setIsLoading(false);
          }
        })
        .catch(() => {
          if (mounted) {
            setSession(null);
            setIsLoading(false);
          }
        });

      const listener = supabase.auth.onAuthStateChange(
        (_event, nextSession) => {
          if (mounted) {
            setSession(nextSession ?? null);
            setIsLoading(false);
          }
        },
      );
      subscription = listener?.data?.subscription;
    } catch {
      if (mounted) {
        setSession(null);
        setIsLoading(false);
      }
    }

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  return {
    isAuthenticated: Boolean(session),
    isLoading,
    session,
    user: session?.user ?? null,
  };
}
