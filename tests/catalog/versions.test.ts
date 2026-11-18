import { describe, expect, it } from 'vitest';
import { normalizeCatalog } from '../../src/catalog/normalize';
import { groupWorks } from '../../src/catalog/versions';
import type { Movie } from '../../src/catalog/model';
import { rawLists } from './helpers';

const movie = (o: Partial<Movie>): Movie => ({ kind: 'movie', id: 1, name: 'X', title: 'X', year: 2000, key: 'x', poster: null, categoryId: '1', tmdbId: null, ext: 'mkv', added: 0, rating: null, quality: 'hd', ...o });

describe('groupWorks', () => {
  const works = groupWorks(normalizeCatalog(rawLists(), 0).movies);

  it('groups by tmdbId', () => {
    const hp1 = works.find((w) => w.best.tmdbId === 671)!;
    expect(hp1.versions.map((v) => v.id).sort()).toEqual([101, 104, 105]);
  });

  it('ranks 4k > hd > latino > cam', () => {
    const ws = groupWorks([movie({ id: 1, quality: 'cam' }), movie({ id: 2, quality: 'latino' }), movie({ id: 3, quality: 'hd' }), movie({ id: 4, quality: '4k' })]);
    expect(ws).toHaveLength(1);
    expect(ws[0].versions.map((v) => v.quality)).toEqual(['4k', 'hd', 'latino', 'cam']);
    expect(ws[0].best.quality).toBe('4k');
  });

  it('falls back to key+year when tmdbId is null', () => {
    const ws = groupWorks([movie({ id: 1, key: 'a', year: 2000 }), movie({ id: 2, key: 'a', year: 2000 }), movie({ id: 3, key: 'a', year: 2001 })]);
    expect(ws.map((w) => w.versions.length)).toEqual([2, 1]);
  });

  it('keeps first-appearance order', () => {
    expect(works[0].best.tmdbId).toBe(671);
  });
});
