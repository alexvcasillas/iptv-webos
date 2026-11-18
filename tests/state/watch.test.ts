import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetDb } from '../../src/state/db';

async function fresh() {
  vi.resetModules();
  return import('../../src/state/watch');
}

describe('watch progress', () => {
  beforeEach(async () => { await _resetDb(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(1000); });

  it('finished threshold', async () => {
    const { isFinished } = await fresh();
    expect(isFinished(5700, 6000)).toBe(true);   // 95 %
    expect(isFinished(5890, 6000)).toBe(true);   // < 120 s left
    expect(isFinished(3000, 6000)).toBe(false);
    expect(isFinished(10, 0)).toBe(false);       // unknown duration
    expect(isFinished(7000, 6000)).toBe(true);   // past the end
  });

  it('progressKey', async () => {
    const { progressKey } = await fresh();
    expect(progressKey('movie', 5)).toBe('movie:5');
    expect(progressKey('episode', 9)).toBe('episode:9');
  });

  it('save then get, and persists across reloads', async () => {
    const { watch } = await fresh();
    await watch.save({ key: 'movie:5', kind: 'movie', id: 5, ext: 'mkv', position: 1200, duration: 6000 });
    expect(await watch.get('movie:5')).toMatchObject({ position: 1200, finished: false, updatedAt: 1000 });
    const again = await fresh();
    expect((await again.watch.get('movie:5'))?.position).toBe(1200);
  });

  it('continueWatching excludes finished movies, newest first, one entry per series', async () => {
    const { watch } = await fresh();
    vi.setSystemTime(1000);
    await watch.save({ key: 'episode:1', kind: 'episode', id: 1, ext: 'mkv', seriesId: 50, season: 1, episode: 1, position: 100, duration: 3000 });
    vi.setSystemTime(2000);
    await watch.save({ key: 'movie:5', kind: 'movie', id: 5, ext: 'mkv', position: 1200, duration: 6000 });
    vi.setSystemTime(3000);
    await watch.save({ key: 'episode:2', kind: 'episode', id: 2, ext: 'mkv', seriesId: 50, season: 1, episode: 2, position: 500, duration: 3000 });
    vi.setSystemTime(4000);
    await watch.save({ key: 'movie:6', kind: 'movie', id: 6, ext: 'mkv', position: 5990, duration: 6000 });
    const cw = await watch.continueWatching();
    expect(cw.map((p) => p.key)).toEqual(['episode:2', 'movie:5']);
  });

  it('finished episode surfaces the series for the next episode', async () => {
    const { watch } = await fresh();
    await watch.save({ key: 'episode:2', kind: 'episode', id: 2, ext: 'mkv', seriesId: 50, season: 1, episode: 2, position: 2990, duration: 3000 });
    const cw = await watch.continueWatching();
    expect(cw).toHaveLength(1);
    expect(cw[0]).toMatchObject({ key: 'episode:2', finished: true });
  });

  it('lastForSeries returns the most recent episode', async () => {
    const { watch } = await fresh();
    vi.setSystemTime(1000);
    await watch.save({ key: 'episode:1', kind: 'episode', id: 1, ext: 'mkv', seriesId: 50, season: 1, episode: 1, position: 100, duration: 3000 });
    vi.setSystemTime(2000);
    await watch.save({ key: 'episode:2', kind: 'episode', id: 2, ext: 'mkv', seriesId: 50, season: 1, episode: 2, position: 100, duration: 3000 });
    expect((await watch.lastForSeries(50))?.id).toBe(2);
    expect(await watch.lastForSeries(99)).toBeUndefined();
  });

  it('respects limit', async () => {
    const { watch } = await fresh();
    for (let i = 0; i < 5; i++) await watch.save({ key: `movie:${i}`, kind: 'movie', id: i, ext: 'mkv', position: 100, duration: 6000 });
    expect(await watch.continueWatching(3)).toHaveLength(3);
  });

  it('ignores items watched for less than a minute', async () => {
    const { watch } = await fresh();
    await watch.save({ key: 'movie:1', kind: 'movie', id: 1, ext: 'mkv', position: 5, duration: 6000 });
    await watch.save({ key: 'movie:2', kind: 'movie', id: 2, ext: 'mkv', position: 61, duration: 6000 });
    expect((await watch.continueWatching()).map((p) => p.id)).toEqual([2]);
  });

  it('a finished series finale leaves Continue Watching', async () => {
    const { watch } = await fresh();
    await watch.save({ key: 'episode:9', kind: 'episode', id: 9, ext: 'mkv', seriesId: 50, season: 3, episode: 8, position: 2990, duration: 3000 });
    expect(await watch.continueWatching()).toHaveLength(1);
    await watch.save({ key: 'episode:9', kind: 'episode', id: 9, ext: 'mkv', seriesId: 50, season: 3, episode: 8, position: 3000, duration: 3000, seriesDone: true });
    expect(await watch.continueWatching()).toHaveLength(0);
    // watching any episode again brings the series back
    vi.setSystemTime(2000);
    await watch.save({ key: 'episode:8', kind: 'episode', id: 8, ext: 'mkv', seriesId: 50, season: 3, episode: 7, position: 600, duration: 3000 });
    expect((await watch.continueWatching()).map((p) => p.id)).toEqual([8]);
  });

  it('concurrent first saves are all kept', async () => {
    const { watch } = await fresh();
    await Promise.all([
      watch.save({ key: 'movie:1', kind: 'movie', id: 1, ext: 'mkv', position: 100, duration: 6000 }),
      watch.save({ key: 'movie:2', kind: 'movie', id: 2, ext: 'mkv', position: 100, duration: 6000 }),
    ]);
    const again = await fresh();
    expect((await again.watch.continueWatching()).map((p) => p.id).sort()).toEqual([1, 2]);
  });
});
