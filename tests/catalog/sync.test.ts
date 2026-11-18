import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCatalogSync } from '../../src/catalog/sync';
import { loadCachedCatalog, saveCatalog } from '../../src/catalog/store';
import { _resetDb } from '../../src/state/db';
import { AuthError, NetworkError } from '../../src/xtream/client';
import type { Catalog } from '../../src/catalog/model';

const H = 3600_000;
const cat = (fetchedAt: number, tag = 'x'): Catalog => ({ fetchedAt, categories: [{ id: tag, name: tag, kind: 'movie' }], movies: [], series: [], channels: [], sagaCategoryIds: [] });

describe('catalog sync', () => {
  beforeEach(async () => {
    await _resetDb();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(100 * H);
  });
  afterEach(() => vi.useRealTimers());

  it('serves cache immediately', async () => {
    await saveCatalog(cat(100 * H - 7 * H, 'cached'));
    let resolveFetch!: (c: Catalog) => void;
    const fetcher = vi.fn(() => new Promise<Catalog>((r) => (resolveFetch = r)));
    const s = createCatalogSync(fetcher);
    await s.start();
    expect(s.catalog()?.categories[0].id).toBe('cached');
    expect(fetcher).toHaveBeenCalledTimes(1);
    resolveFetch(cat(100 * H, 'fresh'));
    await vi.waitFor(() => expect(s.catalog()?.categories[0].id).toBe('fresh'));
  });

  it('refreshes when stale and saves', async () => {
    await saveCatalog(cat(100 * H - 7 * H, 'cached'));
    const fetcher = vi.fn(async () => cat(100 * H, 'fresh'));
    const s = createCatalogSync(fetcher);
    await s.start();
    await vi.waitFor(() => expect(s.catalog()?.categories[0].id).toBe('fresh'));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect((await loadCachedCatalog())?.categories[0].id).toBe('fresh');
  });

  it('does not refresh when fresh', async () => {
    await saveCatalog(cat(100 * H - 1 * H));
    const fetcher = vi.fn(async () => cat(100 * H));
    await createCatalogSync(fetcher).start();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('awaits the first fetch when there is no cache', async () => {
    const fetcher = vi.fn(async () => cat(100 * H, 'first'));
    const s = createCatalogSync(fetcher);
    await s.start();
    expect(s.catalog()?.categories[0].id).toBe('first');
  });

  it('serves cache when refresh fails', async () => {
    await saveCatalog(cat(100 * H - 7 * H, 'cached'));
    const s = createCatalogSync(async () => { throw new NetworkError(); });
    await s.start();
    await vi.waitFor(() => expect(s.status()).toBe('offline'));
    expect(s.catalog()?.categories[0].id).toBe('cached');
  });

  it('auth error status', async () => {
    const s = createCatalogSync(async () => { throw new AuthError(); });
    await s.start();
    expect(s.status()).toBe('auth-error');
    expect(s.catalog()).toBeNull();
  });

  it('paused defers scheduled refresh', async () => {
    await saveCatalog(cat(100 * H));
    const fetcher = vi.fn(async () => cat(Date.now()));
    const s = createCatalogSync(fetcher);
    await s.start();
    s.setPaused(true);
    await vi.advanceTimersByTimeAsync(7 * H);
    expect(fetcher).not.toHaveBeenCalled();
    s.setPaused(false);
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  });

  it('schedules the next refresh after a successful one', async () => {
    const fetcher = vi.fn(async () => cat(Date.now()));
    const s = createCatalogSync(fetcher);
    await s.start();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(6 * H + 1000);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('never replaces a non-empty cache with an empty catalog', async () => {
    await saveCatalog({ ...cat(100 * H - 7 * H, 'cached'), movies: [{ id: 1 } as never] });
    const s = createCatalogSync(async () => cat(100 * H, 'empty'));
    await s.start();
    await vi.waitFor(() => expect(s.status()).toBe('offline'));
    expect(s.catalog()?.categories[0].id).toBe('cached');
    expect((await loadCachedCatalog())?.categories[0].id).toBe('cached');
  });

  it('retries after a failure with backoff', async () => {
    let calls = 0;
    const s = createCatalogSync(async () => { calls++; if (calls < 3) throw new NetworkError(); return cat(Date.now(), 'ok'); });
    await s.start();
    expect(s.status()).toBe('offline');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(calls).toBe(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toBe(3);
    expect(s.status()).toBe('idle');
    expect(s.catalog()?.categories[0].id).toBe('ok');
  });

  it('pauses are counted, so a late unpause from an old player cannot unpause a new one', async () => {
    await saveCatalog(cat(100 * H));
    const fetcher = vi.fn(async () => cat(Date.now()));
    const s = createCatalogSync(fetcher);
    await s.start();
    s.setPaused(true);   // old player
    s.setPaused(true);   // new player starts before the old one finished stopping
    s.setPaused(false);  // old player's stop
    await vi.advanceTimersByTimeAsync(7 * H);
    expect(fetcher).not.toHaveBeenCalled();
    s.setPaused(false);  // new player's stop
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
  });
});
