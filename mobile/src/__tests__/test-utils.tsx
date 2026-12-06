import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SessionProvider, useSession } from '@/auth/session';

type Handler = (body: unknown) => { status?: number; body?: unknown };

/** Route fetch calls by "METHOD /path" (path without /api/v1 and query string). */
export function mockApi(routes: Record<string, Handler>) {
  const calls: { key: string; body: unknown }[] = [];
  globalThis.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace(/^\/api\/v1/, '');
    const key = `${init?.method ?? 'GET'} ${path}`;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ key, body });
    const handler = routes[key];
    const res = handler
      ? handler(body)
      : { status: 404, body: { error: { code: 'not_found', message: key } } };
    const status = res.status ?? 200;
    return { status, ok: status < 400, json: async () => res.body } as Response;
  }) as unknown as typeof fetch;
  return calls;
}

/** Mirrors the (app) layout: screens only mount once the saved session is restored. */
function SignedInGate({ children }: { children: ReactElement }) {
  const { status } = useSession();
  return status === 'signedIn' ? children : null;
}

export function renderWithProviders(ui: ReactElement, { signedIn = false } = {}) {
  // gcTime: Infinity avoids React Query's garbage-collection timers keeping Jest alive.
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <SessionProvider>{signedIn ? <SignedInGate>{ui}</SignedInGate> : ui}</SessionProvider>
    </QueryClientProvider>,
  );
}

export const household = {
  id: 'h1',
  name: 'The Test Family',
  inviteCode: 'MAPLE-2026',
  timezone: 'UTC',
  today: '2026-12-06',
};

export const kid = {
  id: 'kid',
  role: 'child' as const,
  displayName: 'Ivy',
  email: null,
  color: '#A855F7',
  createdAt: '2026-12-01T00:00:00Z',
};
