import { createSignal, type Accessor } from 'solid-js';
import { AuthError } from '../xtream/client';
import type { Catalog } from './model';
import { loadCachedCatalog, saveCatalog } from './store';

export type SyncStatus = 'idle' | 'refreshing' | 'offline' | 'auth-error';

export interface CatalogSync {
  catalog: Accessor<Catalog | null>;
  status: Accessor<SyncStatus>;
  start(): Promise<void>;
  refresh(): Promise<void>;
  setPaused(p: boolean): void;
}

const STALE_MS = 6 * 3600_000;
const RETRY_MS = [30_000, 60_000, 120_000, 300_000, 600_000];

const hasContent = (c: Catalog | null) => !!c && c.movies.length + c.series.length > 0;

export function createCatalogSync(fetchAndNormalize: () => Promise<Catalog>, now: () => number = Date.now): CatalogSync {
  const [catalog, setCatalog] = createSignal<Catalog | null>(null);
  const [status, setStatus] = createSignal<SyncStatus>('idle');
  let pauseCount = 0;
  let pending = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inflight: Promise<void> | null = null;

  function schedule(fetchedAt: number) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { if (pauseCount > 0) pending = true; else void refresh(); }, Math.max(0, fetchedAt + STALE_MS - now()));
  }

  function scheduleRetry() {
    if (timer) clearTimeout(timer);
    const delay = RETRY_MS[Math.min(failures, RETRY_MS.length) - 1];
    timer = setTimeout(() => { if (pauseCount > 0) pending = true; else void refresh(); }, delay);
  }

  function refresh(): Promise<void> {
    if (inflight) return inflight;
    if (pauseCount > 0) { pending = true; return Promise.resolve(); }
    setStatus('refreshing');
    inflight = fetchAndNormalize()
      .then(async (c) => {
        // Never trade a catalog with content for an empty one (provider glitch, half-broken account).
        if (!hasContent(c) && hasContent(catalog())) throw new Error('empty catalog');
        failures = 0;
        setCatalog(c);
        setStatus('idle');
        schedule(c.fetchedAt);
        try { await saveCatalog(c); } catch { /* storage full or unavailable: keep in memory */ }
      })
      .catch((e) => {
        setStatus(e instanceof AuthError ? 'auth-error' : 'offline');
        failures++;
        scheduleRetry();
      })
      .finally(() => { inflight = null; });
    return inflight;
  }

  return {
    catalog,
    status,
    async start() {
      const cached = await loadCachedCatalog();
      if (!cached) return refresh();
      setCatalog(cached);
      if (now() - cached.fetchedAt >= STALE_MS) void refresh();
      else schedule(cached.fetchedAt);
    },
    refresh,
    // Counted: each player pauses once and unpauses once, in any order.
    setPaused(p: boolean) {
      pauseCount = Math.max(0, pauseCount + (p ? 1 : -1));
      if (pauseCount === 0 && pending) { pending = false; void refresh(); }
    },
  };
}
