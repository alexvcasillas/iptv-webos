import type { Credentials } from '../config';
import type { RawCategory, RawLists, RawLive, RawSeries, RawSeriesInfo, RawVod, RawVodInfo } from './types';

export class AuthError extends Error { constructor(msg = 'auth failed') { super(msg); this.name = 'AuthError'; } }
export class NetworkError extends Error { constructor(msg = 'network error') { super(msg); this.name = 'NetworkError'; } }

const TIMEOUT_MS = 60000;

export function createClient(c: Credentials, fetchFn: typeof fetch = (...a) => fetch(...a)) {
  const enc = encodeURIComponent;
  const base = `${c.server}/player_api.php?username=${enc(c.username)}&password=${enc(c.password)}`;

  async function getText(action?: string, extra = ''): Promise<string> {
    const url = action ? `${base}&action=${action}${extra}` : base;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
    try {
      const res = await fetchFn(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (res.status === 401 || res.status === 403) throw new AuthError(`HTTP ${res.status}`);
      if (!res.ok) throw new NetworkError(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (e instanceof AuthError || e instanceof NetworkError) throw e;
      throw new NetworkError((e as Error)?.message || String(e));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function getJson<T>(action?: string, extra = ''): Promise<T | null> {
    const text = await getText(action, extra);
    try { return JSON.parse(text) as T; } catch { return null; }
  }

  // Anything but a JSON array is a failure: treating it as an empty list would wipe the cached catalog.
  async function list<T>(action: string): Promise<T[]> {
    const j = await getJson<{ user_info?: { auth?: unknown } }>(action);
    if (Array.isArray(j)) return j as T[];
    if (j && j.user_info && Number(j.user_info.auth) !== 1) throw new AuthError();
    throw new NetworkError(`unexpected response for ${action}`);
  }

  const stream = (kind: string, id: number, ext: string) => `${c.server}/${kind}/${enc(c.username)}/${enc(c.password)}/${id}.${ext}`;

  return {
    async auth(): Promise<{ maxConnections: number; expiresAt: number | null }> {
      const j = await getJson<{ user_info?: { auth?: number | string; max_connections?: string | number; exp_date?: string | number | null } }>();
      if (!j || !j.user_info || Number(j.user_info.auth) !== 1) throw new AuthError();
      const exp = Number(j.user_info.exp_date);
      return { maxConnections: Number(j.user_info.max_connections) || 1, expiresAt: exp ? exp * 1000 : null };
    },
    async lists(): Promise<RawLists> {
      const [vodCategories, vod, seriesCategories, series, liveCategories, live] = await Promise.all([
        list<RawCategory>('get_vod_categories'), list<RawVod>('get_vod_streams'),
        list<RawCategory>('get_series_categories'), list<RawSeries>('get_series'),
        list<RawCategory>('get_live_categories'), list<RawLive>('get_live_streams'),
      ]);
      return { vodCategories, vod, seriesCategories, series, liveCategories, live };
    },
    async seriesInfo(seriesId: number): Promise<RawSeriesInfo> {
      return (await getJson<RawSeriesInfo>('get_series_info', `&series_id=${seriesId}`)) || {};
    },
    async vodInfo(vodId: number): Promise<RawVodInfo> {
      return (await getJson<RawVodInfo>('get_vod_info', `&vod_id=${vodId}`)) || {};
    },
    movieUrl: (id: number, ext: string) => stream('movie', id, ext),
    episodeUrl: (id: number, ext: string) => stream('series', id, ext),
    liveUrl: (id: number, fmt: 'm3u8' | 'ts') => stream('live', id, fmt),
  };
}

export type XtreamClient = ReturnType<typeof createClient>;
