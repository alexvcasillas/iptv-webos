import { describe, expect, it } from 'vitest';
import { AuthError, NetworkError, createClient } from '../../src/xtream/client';

const creds = { server: 'https://h:8443', username: 'u', password: 'p' };

function fakeFetch(handler: (url: string) => unknown, calls: string[] = []) {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const body = handler(url);
    if (body instanceof Error) throw body;
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
}

describe('xtream client', () => {
  it('builds player_api URLs with encoded credentials', async () => {
    const calls: string[] = [];
    const c = createClient({ server: 'https://h:8443', username: 'a b', password: 'p&q' }, fakeFetch(() => [], calls));
    await c.lists();
    expect(calls.some((u) => u.includes('username=a%20b&password=p%26q&action=get_vod_streams'))).toBe(true);
  });

  it('auth failure is AuthError', async () => {
    await expect(createClient(creds, fakeFetch(() => ({ user_info: { auth: 0 } }))).auth()).rejects.toBeInstanceOf(AuthError);
    await expect(createClient(creds, fakeFetch(() => '<html>nope</html>')).auth()).rejects.toBeInstanceOf(AuthError);
  });

  it('auth success returns limits', async () => {
    const r = await createClient(creds, fakeFetch(() => ({ user_info: { auth: 1, max_connections: '10', exp_date: '1805068799' } }))).auth();
    expect(r).toEqual({ maxConnections: 10, expiresAt: 1805068799000 });
  });

  it('network failure is NetworkError', async () => {
    await expect(createClient(creds, fakeFetch(() => new TypeError('Failed to fetch'))).auth()).rejects.toBeInstanceOf(NetworkError);
  });

  it('lists fetches six actions in parallel', async () => {
    const calls: string[] = [];
    const lists = await createClient(creds, fakeFetch(() => [], calls)).lists();
    const actions = new Set(calls.map((u) => new URL(u).searchParams.get('action')));
    expect(actions).toEqual(new Set(['get_vod_categories', 'get_vod_streams', 'get_series_categories', 'get_series', 'get_live_categories', 'get_live_streams']));
    expect(Object.keys(lists).sort()).toEqual(['live', 'liveCategories', 'series', 'seriesCategories', 'vod', 'vodCategories']);
  });

  it('a non-array list body is an error, not an empty list', async () => {
    await expect(createClient(creds, fakeFetch(() => ({ error: 'x' }))).lists()).rejects.toBeInstanceOf(NetworkError);
    await expect(createClient(creds, fakeFetch(() => '<html>maintenance</html>')).lists()).rejects.toBeInstanceOf(NetworkError);
  });

  it('an auth-failure body on a list call is AuthError', async () => {
    await expect(createClient(creds, fakeFetch(() => ({ user_info: { auth: 0 } }))).lists()).rejects.toBeInstanceOf(AuthError);
  });

  it('HTTP errors are NetworkError', async () => {
    const f = (async () => new Response('bad gateway', { status: 502 })) as typeof fetch;
    await expect(createClient(creds, f).lists()).rejects.toBeInstanceOf(NetworkError);
  });

  it('stream urls', () => {
    const c = createClient(creds);
    expect(c.movieUrl(5, 'mkv')).toBe('https://h:8443/movie/u/p/5.mkv');
    expect(c.liveUrl(7, 'm3u8')).toBe('https://h:8443/live/u/p/7.m3u8');
    expect(c.episodeUrl(9, 'mkv')).toBe('https://h:8443/series/u/p/9.mkv');
  });

  it('seriesInfo passes series_id', async () => {
    const calls: string[] = [];
    await createClient(creds, fakeFetch(() => ({ episodes: {} }), calls)).seriesInfo(501);
    expect(calls[0]).toContain('action=get_series_info&series_id=501');
  });
});
