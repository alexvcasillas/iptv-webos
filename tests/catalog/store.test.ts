import { beforeEach, describe, expect, it } from 'vitest';
import { loadCachedCatalog, saveCatalog } from '../../src/catalog/store';
import { _resetDb, kvGet, kvSet } from '../../src/state/db';
import type { Catalog } from '../../src/catalog/model';

const cat: Catalog = { fetchedAt: 5, categories: [{ id: '1', name: 'A', kind: 'movie' }], movies: [], series: [], channels: [], sagaCategoryIds: [] };

describe('catalog store', () => {
  beforeEach(() => _resetDb());

  it('stores the catalog as an object (measured faster than a JSON string on the C1)', async () => {
    await saveCatalog(cat);
    expect(typeof (await kvGet('catalog'))).toBe('object');
    expect(await loadCachedCatalog()).toEqual(cat);
  });

  it('still reads a catalog stored as a JSON string', async () => {
    await kvSet('catalog', JSON.stringify(cat));
    expect(await loadCachedCatalog()).toEqual(cat);
  });

  it('returns null for a corrupted entry', async () => {
    await kvSet('catalog', '{oops');
    expect(await loadCachedCatalog()).toBeNull();
  });
});
