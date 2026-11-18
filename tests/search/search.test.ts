import { describe, expect, it } from 'vitest';
import { normalizeCatalog, searchKey } from '../../src/catalog/normalize';
import { buildSearchIndex, search, type Hit } from '../../src/search/search';
import type { Catalog, Movie, Series, Channel } from '../../src/catalog/model';
import { rawLists } from '../catalog/helpers';

const label = (h: Hit) => (h.kind === 'movie' ? h.work.best.title : h.kind === 'series' ? h.series.title : h.channel.name);
const ix = buildSearchIndex(normalizeCatalog(rawLists(), 0));

describe('search', () => {
  it('prefix of a word matches', () => {
    const hits = search(ix, 'harr');
    expect(hits.slice(0, 3).map(label)).toEqual([
      'Harry Potter y el prisionero de Azkaban',
      'Harry Potter y la cámara secreta',
      'Harry Potter y la piedra filosofal',
    ]);
  });

  it('multi-word AND', () => {
    expect(search(ix, 'harry cam').map(label)).toEqual(['Harry Potter y la cámara secreta']);
  });

  it('accent-insensitive', () => {
    expect(search(ix, 'camara').map(label)).toContain('Harry Potter y la cámara secreta');
  });

  it('ranking: title start > word start > substring', () => {
    const c: Catalog = { fetchedAt: 0, categories: [], series: [], channels: [], sagaCategoryIds: [], movies: [
      mv(1, 'Mi pelo', 2020), mv(2, 'Pelota', 2001), mv(3, 'Superpelotas', 2024),
    ] };
    expect(search(buildSearchIndex(c), 'pelo').map(label)).toEqual(['Pelota', 'Mi pelo', 'Superpelotas']);
  });

  it('newer year first among ties', () => {
    const c: Catalog = { fetchedAt: 0, categories: [], series: [], channels: [], sagaCategoryIds: [], movies: [mv(1, 'Dune', 1984), mv(2, 'Dune', 2021, 999)] };
    expect(search(buildSearchIndex(c), 'dune').map((h) => (h.kind === 'movie' ? h.work.best.year : 0))).toEqual([2021, 1984]);
  });

  it('one hit per work', () => {
    expect(search(ix, 'piedra filosofal')).toHaveLength(1);
  });

  it('finds series and channels', () => {
    expect(search(ix, 'vinagre').map((h) => h.kind)).toEqual(['series']);
    expect(search(ix, 'la 1').some((h) => h.kind === 'live')).toBe(true);
  });

  it('typing forward and backspacing give consistent results', () => {
    const fresh = buildSearchIndex(normalizeCatalog(rawLists(), 0));
    search(fresh, 'h'); search(fresh, 'ha'); search(fresh, 'har');
    const forward = search(fresh, 'harry').map(label);
    search(fresh, 'harrz');
    expect(search(fresh, 'harry').map(label)).toEqual(forward);
  });

  it('empty query returns []', () => {
    expect(search(ix, '')).toEqual([]);
    expect(search(ix, '  ¡! ')).toEqual([]);
  });

  it('respects limit', () => {
    expect(search(ix, 'a', 2)).toHaveLength(2);
  });

  it('finds hyphenated and apostrophe titles typed with or without the gap', () => {
    const movies = [mv(1, 'Spider-Man: No Way Home', 2021), mv(2, "Ocean's Eleven", 2001)].map((m) => ({ ...m, key: searchKey(m.title) }));
    const ix2 = buildSearchIndex({ fetchedAt: 0, categories: [], series: [], channels: [], sagaCategoryIds: [], movies });
    expect(search(ix2, 'spiderman').map(label)).toEqual(['Spider-Man: No Way Home']);
    expect(search(ix2, 'spider man').map(label)).toEqual(['Spider-Man: No Way Home']);
    expect(search(ix2, 'oceans').map(label)).toEqual(["Ocean's Eleven"]);
  });

  it('performance on a full-size catalog', () => {
    const words = ['harry', 'potter', 'noche', 'casa', 'amor', 'guerra', 'tierra', 'rojo', 'azul', 'mar', 'sol', 'luna', 'perdidos', 'ciudad', 'sombra', 'fuego'];
    const name = (i: number) => `${words[i % 16]} ${words[(i * 7) % 16]} ${words[(i * 13) % 16]} ${i}`;
    const movies: Movie[] = Array.from({ length: 15000 }, (_, i) => mv(i, name(i), 1950 + (i % 75), i));
    const series: Series[] = Array.from({ length: 5000 }, (_, i) => ({ kind: 'series', id: i, name: name(i), title: name(i), year: 2000, key: name(i), poster: null, backdrop: null, categoryId: '1', tmdbId: null, plot: null, genre: null, added: 0, rating: null }));
    const channels: Channel[] = Array.from({ length: 8000 }, (_, i) => ({ kind: 'live', id: i, name: name(i), key: name(i), logo: null, categoryId: '1', num: i }));
    const big = buildSearchIndex({ fetchedAt: 0, categories: [], movies, series, channels, sagaCategoryIds: [] });
    for (const q of ['h', 'ha', 'har', 'harr']) {
      const t0 = performance.now();
      search(big, q);
      expect(performance.now() - t0).toBeLessThan(30);
    }
  });
});

function mv(id: number, title: string, year: number, tmdbId: number | null = null): Movie {
  return { kind: 'movie', id, name: title, title, year, key: title.toLowerCase(), poster: null, categoryId: '1', tmdbId: tmdbId ?? id + 100000, ext: 'mkv', added: 0, rating: null, quality: 'hd' };
}
