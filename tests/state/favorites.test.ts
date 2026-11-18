import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetDb } from '../../src/state/db';

async function fresh() {
  vi.resetModules();
  return import('../../src/state/favorites');
}

describe('favorites', () => {
  beforeEach(async () => { await _resetDb(); });

  it('toggle persists', async () => {
    const { favorites } = await fresh();
    await favorites.load();
    await favorites.toggle('movie:5');
    expect(favorites.has('movie:5')).toBe(true);
    const again = await fresh();
    await again.favorites.load();
    expect(again.favorites.has('movie:5')).toBe(true);
  });

  it('toggle twice removes', async () => {
    const { favorites } = await fresh();
    await favorites.load();
    await favorites.toggle('live:9');
    await favorites.toggle('live:9');
    expect(favorites.has('live:9')).toBe(false);
  });

  it('list is newest first', async () => {
    const { favorites } = await fresh();
    await favorites.load();
    await favorites.toggle('movie:1');
    await favorites.toggle('series:2');
    expect(favorites.list()).toEqual(['series:2', 'movie:1']);
  });
});
