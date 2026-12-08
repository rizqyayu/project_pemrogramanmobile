import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  authenticateUser,
  clearLocalSessionOnly,
  getSavedSession,
  loginAsDemo,
  logout,
  mapSupabaseSessionToAuthSession,
  saveSession,
  signInWithSupabase,
  signUpWithSupabase,
} from '../services/authService';
import { AuthSession, LoginResult, User, UserRole } from '../types';

/**
 * =========================================================================
 * GLOBAL AUTH CONTEXT (Modul 4: Rehidrasi Sesi & Real-Time Auth Listener)
 * - Memulihkan sesi dari Expo SecureStore saat aplikasi dibuka (cold start)
 * - Berlangganan supabase.auth.onAuthStateChange() untuk pembaruan sesi langsung
 * =========================================================================
 */

interface AuthContextValue {
  session: AuthSession | null;
  user: User | null;
  isLoading: boolean;
  isSupabaseReady: boolean;
  signIn: (email: string, password: string) => Promise<LoginResult>;
  signUp: (params: {
    email: string;
    password: string;
    name: string;
    role: UserRole;
  }) => Promise<LoginResult & { needsEmailConfirmation?: boolean }>;
  signInLegacy: (username: string, password: string) => Promise<LoginResult>;
  signInDemo: (roleKey: 'admin' | 'staff' | 'manager') => Promise<AuthSession>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  updateSessionUser: (patch: Partial<Pick<User, 'name' | 'email'>>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const sessionRef = useRef<AuthSession | null>(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    let isMounted = true;

    async function hydrateSession() {
      try {
        const restored = await getSavedSession();
        if (isMounted) {
          setSession(restored);
        }
      } catch (error) {
        console.warn('AuthContext hydrateSession error:', error);
        if (isMounted) {
          setSession(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    hydrateSession();

    if (!isSupabaseConfigured) {
      return () => {
        isMounted = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, sbSession) => {
      if (!isMounted) return;

      if (sbSession) {
        const mapped = mapSupabaseSessionToAuthSession(sbSession);
        await saveSession(mapped);
        if (isMounted) {
          setSession(mapped);
        }
      } else if (event === 'SIGNED_OUT') {
        await clearLocalSessionOnly();
        if (isMounted) {
          setSession(null);
        }
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<LoginResult> => {
    const result = await signInWithSupabase(email, password);
    if (result.success && result.session) {
      sessionRef.current = result.session;
      setSession(result.session);
    }
    return result;
  }, []);

  const signUp = useCallback(
    async (params: {
      email: string;
      password: string;
      name: string;
      role: UserRole;
    }): Promise<LoginResult & { needsEmailConfirmation?: boolean }> => {
      const result = await signUpWithSupabase(params);
      if (result.success && result.session) {
        sessionRef.current = result.session;
        setSession(result.session);
      }
      return result;
    },
    []
  );

  const signInLegacy = useCallback(async (username: string, password: string): Promise<LoginResult> => {
    const result = await authenticateUser(username, password);
    if (result.success && result.session) {
      sessionRef.current = result.session;
      setSession(result.session);
    }
    return result;
  }, []);

  const signInDemo = useCallback(
    async (roleKey: 'admin' | 'staff' | 'manager'): Promise<AuthSession> => {
      const demoSession = await loginAsDemo(roleKey);
      sessionRef.current = demoSession;
      setSession(demoSession);
      return demoSession;
    },
    []
  );

  const signOut = useCallback(async (): Promise<void> => {
    await logout();
    sessionRef.current = null;
    setSession(null);
  }, []);

  const refreshSession = useCallback(async (): Promise<void> => {
    const restored = await getSavedSession();
    sessionRef.current = restored;
    setSession(restored);
  }, []);

  const updateSessionUser = useCallback(
    async (patch: Partial<Pick<User, 'name' | 'email'>>): Promise<void> => {
      const activeSession = sessionRef.current;
      if (!activeSession) return;
      const updatedSession: AuthSession = {
        ...activeSession,
        user: {
          ...activeSession.user,
          ...patch,
        },
      };
      sessionRef.current = updatedSession;
      setSession(updatedSession);
      await saveSession(updatedSession);
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isLoading,
      isSupabaseReady: isSupabaseConfigured,
      signIn,
      signUp,
      signInLegacy,
      signInDemo,
      signOut,
      refreshSession,
      updateSessionUser,
    }),
    [
      session,
      isLoading,
      signIn,
      signUp,
      signInLegacy,
      signInDemo,
      signOut,
      refreshSession,
      updateSessionUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus dipanggil di dalam <AuthProvider>.');
  }
  return ctx;
}
