import { describe, expect, it } from 'vitest';
import { isWorkFavorite, workFavoriteToggle } from '../../src/ui/detail-data';
import type { Movie, Work } from '../../src/catalog/model';

const mv = (id: number): Movie => ({ kind: 'movie', id, name: 'X', title: 'X', year: 2000, key: 'x', poster: null, categoryId: '1', tmdbId: 1, ext: 'mkv', added: 0, rating: null, quality: 'hd' });
const work: Work = { key: 't1', best: mv(3), versions: [mv(3), mv(4)] };

describe('work favorites', () => {
  it('a work is a favorite by its work key or by any legacy version key', () => {
    expect(isWorkFavorite(work, ['work:t1'])).toBe(true);
    expect(isWorkFavorite(work, ['movie:4'])).toBe(true);
    expect(isWorkFavorite(work, ['movie:9'])).toBe(false);
  });
  it('toggling adds the work key, or removes every key of the work', () => {
    expect(workFavoriteToggle(work, [])).toEqual({ add: 'work:t1', remove: [] });
    expect(workFavoriteToggle(work, ['movie:4', 'work:t1', 'live:2'])).toEqual({ add: null, remove: ['movie:4', 'work:t1'] });
  });
});
