import { describe, expect, it } from 'vitest';
import { buildHomeRows, ROW_CAP } from '../../src/ui/home-data';
import { normalizeCatalog } from '../../src/catalog/normalize';
import type { Progress } from '../../src/state/watch';
import type { Catalog, Movie } from '../../src/catalog/model';
import { rawLists } from '../catalog/helpers';

const cat = normalizeCatalog(rawLists(), 0);
const prog = (o: Partial<Progress>): Progress => ({ key: 'movie:102', kind: 'movie', id: 102, ext: 'mkv', position: 3000, duration: 6000, finished: false, updatedAt: 1, ...o });

describe('buildHomeRows', () => {
  it('orders rows: search, continue, favorites, movie categories, series categories, live', () => {
    const rows = buildHomeRows(cat, [prog({})], ['movie:108']);
    expect(rows.map((r) => r.id)).toEqual(['search', 'continue', 'favorites', 'cat:10', 'cat:11', 'cat:12', 'cat:13', 'cat:14', 'cat:16', 'cat:20', 'cat:21', 'live']);
  });

  it('hides empty continue and favorites rows', () => {
    const rows = buildHomeRows(cat, [], []);
    expect(rows.map((r) => r.id)).not.toContain('continue');
    expect(rows.map((r) => r.id)).not.toContain('favorites');
  });

  it('continue watching: movie plays directly with time left', () => {
    const row = buildHomeRows(cat, [prog({})], []).find((r) => r.id === 'continue')!;
    expect(row.items[0]).toMatchObject({ title: 'Harry Potter y la cámara secreta', subtitle: 'Quedan 50 min', progress: 0.5, target: { type: 'play', source: { kind: 'movie', movieId: 102, ext: 'mkv' } } });
  });

  it('continue watching: unfinished episode plays, finished episode opens the series', () => {
    const ep = prog({ key: 'episode:7002', kind: 'episode', id: 7002, seriesId: 501, season: 1, episode: 2, position: 600, duration: 3000 });
    const row = buildHomeRows(cat, [ep], []).find((r) => r.id === 'continue')!;
    expect(row.items[0]).toMatchObject({ title: 'Vinagre de manzana', subtitle: 'T1 · E2 · Quedan 40 min', target: { type: 'play', source: { kind: 'episode', episodeId: 7002, seriesId: 501 } } });
    const done = buildHomeRows(cat, [{ ...ep, finished: true }], []).find((r) => r.id === 'continue')!;
    expect(done.items[0]).toMatchObject({ subtitle: 'Siguiente episodio', target: { type: 'route', route: { name: 'series', seriesId: 501 } } });
  });

  it('continue watching skips items no longer in the catalog', () => {
    expect(buildHomeRows(cat, [prog({ id: 999999, key: 'movie:999999' })], []).find((r) => r.id === 'continue')).toBeUndefined();
  });

  it('favorites map to routes', () => {
    const row = buildHomeRows(cat, [], ['live:901', 'series:501', 'movie:104']).find((r) => r.id === 'favorites')!;
    expect(row.items.map((i) => i.target)).toEqual([
      { type: 'route', route: { name: 'live', channelId: 901 } },
      { type: 'route', route: { name: 'series', seriesId: 501 } },
      { type: 'route', route: { name: 'movie', workKey: 't671' } },
    ]);
  });

  it('category rows show one poster per work and a "Ver todo" tile past the cap', () => {
    const many: Movie[] = Array.from({ length: ROW_CAP + 5 }, (_, i) => ({ ...cat.movies[0], id: 5000 + i, tmdbId: 80000 + i, categoryId: '10' }));
    const big: Catalog = { ...cat, movies: [...cat.movies, ...many] };
    const row = buildHomeRows(big, [], []).find((r) => r.id === 'cat:10')!;
    expect(row.items).toHaveLength(ROW_CAP + 1);
    expect(row.items[ROW_CAP]).toMatchObject({ title: 'Ver todo', target: { type: 'route', route: { name: 'category', kind: 'movie', categoryId: '10' } } });
    const hp = buildHomeRows(cat, [], []).find((r) => r.id === 'cat:11')!;
    expect(hp.items).toHaveLength(3);
  });

  it('row kinds', () => {
    const rows = buildHomeRows(cat, [prog({})], ['movie:108']);
    const kinds = Object.fromEntries(rows.map((r) => [r.id, r.kind]));
    expect(kinds).toMatchObject({ search: 'search', continue: 'cards', favorites: 'posters', 'cat:10': 'posters', live: 'live' });
  });

  it('auth error adds an account row on top that opens the login screen', () => {
    const rows = buildHomeRows(cat, [], [], { authError: true });
    expect(rows[0]).toMatchObject({ id: 'account', kind: 'search', items: [{ title: 'Cambiar usuario y contraseña', target: { type: 'route', route: { name: 'login' } } }] });
    expect(buildHomeRows(cat, [], [])[0].id).toBe('search');
  });

  it('work favorites open the film and survive new versions; legacy movie favorites are merged', () => {
    const only = buildHomeRows(cat, [], ['work:t671']).find((r) => r.id === 'favorites')!;
    expect(only.items.map((i) => i.target)).toEqual([{ type: 'route', route: { name: 'movie', workKey: 't671' } }]);
    const merged = buildHomeRows(cat, [], ['work:t671', 'movie:104', 'movie:108']).find((r) => r.id === 'favorites')!;
    expect(merged.items.map((i) => i.target)).toEqual([
      { type: 'route', route: { name: 'movie', workKey: 't671' } },
      { type: 'route', route: { name: 'movie', workKey: 't395814' } },
    ]);
  });
});
