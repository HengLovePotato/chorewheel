import { api, ApiError, setAuthToken, setUnauthorizedHandler } from '@/api/client';

const json = (status: number, body: unknown) =>
  Promise.resolve({ status, ok: status < 400, json: () => Promise.resolve(body) } as Response);

describe('api client', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock;
    setAuthToken(null);
    setUnauthorizedHandler(null);
  });

  it('sends the bearer token and query string', async () => {
    fetchMock.mockReturnValue(json(200, { ok: true }));
    setAuthToken('abc');
    await api.get('/tasks', { from: '2026-12-01', to: '2026-12-07', status: undefined });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:4000/api/v1/tasks?from=2026-12-01&to=2026-12-07');
    expect(init.headers.Authorization).toBe('Bearer abc');
  });

  it('turns error envelopes into ApiError with field messages', async () => {
    fetchMock.mockReturnValue(
      json(400, {
        error: { code: 'validation_failed', message: 'Nope', fields: { title: 'Required' } },
      }),
    );
    const err = await api.post('/chores', {}).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 400,
      code: 'validation_failed',
      fields: { title: 'Required' },
    });
  });

  it('reports network failures in plain words', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.get('/household')).rejects.toMatchObject({ code: 'network' });
  });

  it('signs out when a signed-in request gets a 401', async () => {
    const onUnauthorized = jest.fn();
    setUnauthorizedHandler(onUnauthorized);
    setAuthToken('expired');
    fetchMock.mockReturnValue(json(401, { error: { code: 'unauthorized', message: 'Sign in' } }));
    await expect(api.get('/me')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('returns nothing for 204 responses', async () => {
    fetchMock.mockReturnValue(Promise.resolve({ status: 204, ok: true } as Response));
    await expect(api.delete('/chores/1')).resolves.toBeUndefined();
  });
});
