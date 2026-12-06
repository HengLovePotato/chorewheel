import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, setAuthToken, setUnauthorizedHandler } from '@/api/client';
import type { AuthResponse, Household, Member } from '@/api/types';
import { storage } from '@/lib/storage';

const TOKEN_KEY = 'chorewheel.token';

type Session = { token: string; member: Member; household: Household };

interface SessionContextValue {
  status: 'loading' | 'signedOut' | 'signedIn';
  session: Session | null;
  isParent: boolean;
  signIn: (auth: AuthResponse) => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<SessionContextValue['status']>('loading');

  const signOut = useCallback(async () => {
    setAuthToken(null);
    await storage.remove(TOKEN_KEY);
    queryClient.clear();
    setSession(null);
    setStatus('signedOut');
  }, [queryClient]);

  const signIn = useCallback(async (auth: AuthResponse) => {
    setAuthToken(auth.token);
    await storage.set(TOKEN_KEY, auth.token);
    setSession(auth);
    setStatus('signedIn');
  }, []);

  // Restore a saved session on launch and make sure the token still works.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = await storage.get(TOKEN_KEY);
      if (!saved) {
        if (!cancelled) setStatus('signedOut');
        return;
      }
      setAuthToken(saved);
      try {
        const me = await api.get<{ member: Member; household: Household }>('/me');
        if (!cancelled) {
          setSession({ token: saved, ...me });
          setStatus('signedIn');
        }
      } catch {
        setAuthToken(null);
        await storage.remove(TOKEN_KEY);
        if (!cancelled) setStatus('signedOut');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  const value = useMemo<SessionContextValue>(
    () => ({
      status,
      session,
      isParent: session?.member.role === 'parent',
      signIn,
      signOut,
    }),
    [status, session, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}

/** For screens that only render when signed in. */
export function useSignedInSession(): Session & { isParent: boolean } {
  const { session, isParent } = useSession();
  if (!session) throw new Error('No active session');
  return { ...session, isParent };
}
