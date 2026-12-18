import { AuthContext, type AuthContextValue } from './useAuth';
import { LOCAL_ID } from '@/lib/localId';
const deviceUser = { id: LOCAL_ID, user_metadata: {}, app_metadata: {}, aud: 'local', created_at: '' } as User;
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { errorMessage, toAppError } from '@/lib/errors';
import { requireSupabase, supabaseConfig } from '@/lib/supabase';

function appRedirect(hashPath: string): string {
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}#${hashPath}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = supabaseConfig.configured;
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(configured);
  const [initializing, setInitializing] = useState(false);
  const [initializedUserId, setInitializedUserId] = useState<string | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [initNonce, setInitNonce] = useState(0);

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }
    const client = requireSupabase();
    let cancelled = false;

    client.auth
      .getSession()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setInitError(errorMessage(error));
        setSession(data.session ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setLoading(false);
      if (!nextSession) {
        setInitializedUserId(null);
        setInitializing(false);
        setInitError(null);
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [configured]);

  const userId = configured ? (session?.user?.id ?? null) : LOCAL_ID;

  useEffect(() => {
    if (!userId) {
      setInitializing(false);
      setInitializedUserId(null);
      return;
    }
    let cancelled = false;
    setInitializing(true);
    setInitError(null);
    const client = requireSupabase();
    if (configured && !navigator.onLine && localStorage.getItem('bp.ready.' + userId)) {
      setInitializedUserId(userId);
      setInitializing(false);
      return;
    }
    void Promise.resolve(client.rpc('initialize_user'))
      .then(({ error }) => {
        if (cancelled) return;
        if (error && configured && !navigator.onLine && localStorage.getItem('bp.ready.' + userId))
          setInitializedUserId(userId);
        else if (error) {
          setInitError(errorMessage(error));
        } else {
          localStorage.setItem('bp.ready.' + userId, '1');
          setInitializedUserId(userId);
        }
        setInitializing(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setInitError(errorMessage(error));
        setInitializing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [configured, userId, initNonce]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await requireSupabase().auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw toAppError(error);
    setSession(data.session ?? null);
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName?: string) => {
    const { data, error } = await requireSupabase().auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: displayName?.trim() ? { display_name: displayName.trim() } : undefined,
        emailRedirectTo: appRedirect('/login'),
      },
    });
    if (error) throw toAppError(error);
    setSession(data.session ?? null);
    return { needsEmailConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    const client = requireSupabase();
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    } catch (error) {
      // Always allow the user to leave this device. A local sign-out removes the
      // browser session even when the network request cannot complete.
      try {
        await client.auth.signOut({ scope: 'local' });
      } catch {
        // If even local sign-out fails, still report the original problem.
      }
      throw toAppError(error);
    }
  }, []);

  const resendConfirmation = useCallback(async (email: string) => {
    const { error } = await requireSupabase().auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: appRedirect('/login') },
    });
    if (error) throw toAppError(error);
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: appRedirect('/reset-password'),
    });
    if (error) throw toAppError(error);
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await requireSupabase().auth.updateUser({ password });
    if (error) throw toAppError(error);
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const user = configured ? (session?.user ?? null) : deviceUser;
    const initialized = !user || (initializedUserId === user.id && !initError);
    return {
      configured,
      user,
      session,
      loading,
      ready: !loading && !initializing && initialized,
      initializing,
      initError,
      retryInitialize: () => setInitNonce((n) => n + 1),
      signIn,
      signUp,
      signOut,
      resendConfirmation,
      requestPasswordReset,
      updatePassword,
    };
  }, [
    configured,
    session,
    loading,
    initializing,
    initializedUserId,
    initError,
    signIn,
    signUp,
    signOut,
    resendConfirmation,
    requestPasswordReset,
    updatePassword,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
