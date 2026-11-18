import { describe, expect, it } from 'vitest';
import { franchiseKey, nextInFranchise } from '../../src/franchise/local';
import { flattenEpisodes, nextEpisode } from '../../src/player/policy';
import { groupWorks } from '../../src/catalog/versions';
import { searchKey } from '../../src/catalog/normalize';
import type { Movie, Quality, Work } from '../../src/catalog/model';
import seriesInfo from '../fixtures/series_info.json';

let nextId = 1;
function mv(title: string, year: number | null, o: Partial<Movie> = {}): Movie {
  const id = nextId++;
  return { kind: 'movie', id, name: title, title, year, key: searchKey(title), poster: null, categoryId: '1', tmdbId: 9000 + id, ext: 'mkv', added: 0, rating: null, quality: 'hd' as Quality, ...o };
}
const works = (...ms: Movie[]) => groupWorks(ms);
const find = (ws: Work[], title: string) => ws.find((w) => w.best.title === title)!;
const next = (ws: Work[], title: string, saga: string[] = []) => nextInFranchise(find(ws, title), ws, saga)?.best.title ?? null;

describe('franchiseKey', () => {
  it('cuts at connectors, subtitles and sequel numbers', () => {
    expect(franchiseKey('Harry Potter y la piedra filosofal')).toBe('harry potter');
    expect(franchiseKey('Harry Potter y las Reliquias de la Muerte - Parte 2')).toBe('harry potter');
    expect(franchiseKey('Misión Imposible: Nación secreta')).toBe('mision imposible');
    expect(franchiseKey('Toy Story 2')).toBe('toy story');
    expect(franchiseKey('Rocky II')).toBe('rocky');
    expect(franchiseKey('')).toBeNull();
  });
});

describe('nextInFranchise', () => {
  it('harry potter chain', () => {
    const ws = works(
      mv('Harry Potter y la cámara secreta', 2002),
      mv('Harry Potter y la piedra filosofal', 2001),
      mv('Harry Potter y el prisionero de Azkaban', 2004),
      mv('LEGO Harry Potter', null),
      mv('Harry Potter, 20º Aniversario: Regreso a Hogwarts', 2022),
    );
    expect(next(ws, 'Harry Potter y la piedra filosofal')).toBe('Harry Potter y la cámara secreta');
    expect(next(ws, 'Harry Potter y la cámara secreta')).toBe('Harry Potter y el prisionero de Azkaban');
    expect(next(ws, 'Harry Potter y el prisionero de Azkaban')).toBeNull();
  });

  it('numbered sequels', () => {
    const ws = works(mv('Toy Story', 1995), mv('Toy Story 2', 1999), mv('Rocky', 1976), mv('Rocky II', 1979));
    expect(next(ws, 'Toy Story')).toBe('Toy Story 2');
    expect(next(ws, 'Rocky')).toBe('Rocky II');
  });

  it('not confident → null', () => {
    const ws = works(mv('El sexto sentido', 1999), mv('Alien', 1979), mv('Alien Nation', 1988), mv('Sombras', 2001), mv('Sombras tenebrosas', 2012));
    expect(next(ws, 'El sexto sentido')).toBeNull();
    expect(next(ws, 'Alien')).toBeNull();
    expect(next(ws, 'Sombras')).toBeNull();
  });

  it('remakes are not sequels', () => {
    const ws = works(mv('El rey león', 1994), mv('El rey león', 2019, { tmdbId: 420818 }), mv('Heidi', 1937), mv('Heidi', 2015, { tmdbId: 1 }));
    expect(nextInFranchise(ws.find((w) => w.best.year === 1994)!, ws, [])).toBeNull();
    expect(nextInFranchise(ws.find((w) => w.best.year === 1937)!, ws, [])).toBeNull();
  });

  it('skips other versions of the same work', () => {
    const hp1hd = mv('Harry Potter y la piedra filosofal', 2001, { tmdbId: 671 });
    const hp1uhd = mv('Harry Potter y la piedra filosofal', 2001, { tmdbId: 671, quality: '4k' });
    const ws = works(hp1hd, hp1uhd, mv('Harry Potter y la cámara secreta', 2002, { tmdbId: 672 }));
    expect(next(ws, 'Harry Potter y la piedra filosofal')).toBe('Harry Potter y la cámara secreta');
  });

  it('requires distinct years', () => {
    const ws = works(mv('Indiana Jones y el templo maldito', 1984), mv('Indiana Jones y la última cruzada', 1984));
    expect(next(ws, 'Indiana Jones y el templo maldito')).toBeNull();
  });

  it('unknown year → null', () => {
    const ws = works(mv('Toy Story', null), mv('Toy Story 2', 1999));
    expect(next(ws, 'Toy Story')).toBeNull();
  });

  it('saga category accepts one-word franchises with subtitles', () => {
    const ws = works(mv('Shrek', 2001, { categoryId: 'saga' }), mv('Shrek: Felices para siempre', 2010, { categoryId: 'saga' }));
    expect(next(ws, 'Shrek')).toBeNull();
    expect(next(ws, 'Shrek', ['saga'])).toBe('Shrek: Felices para siempre');
  });

  it('saga category does not join different franchises sharing a first word', () => {
    const ws = works(mv('Alien³', 1992, { categoryId: 'saga' }), mv('Alien Nación: Horizontes oscuros', 1994, { categoryId: 'saga' }));
    expect(next(ws, 'Alien³', ['saga'])).toBeNull();
  });

  it('articles do not count as franchise words', () => {
    const ws = works(mv('El americano', 2010), mv('El Americano: The Movie', 2016), mv('Los juegos del hambre', 2012), mv('Los juegos del hambre: En llamas', 2013));
    expect(next(ws, 'El americano')).toBeNull();
    expect(next(ws, 'Los juegos del hambre')).toBe('Los juegos del hambre: En llamas');
  });
});

describe('episodes', () => {
  it('flattenEpisodes orders by season then episode', () => {
    expect(flattenEpisodes(seriesInfo).map((e) => [e.season, e.episode, e.id, e.ext])).toEqual([[1, 1, 7001, 'mkv'], [1, 2, 7002, 'mkv'], [2, 1, 7101, 'mp4']]);
  });
  it('nextEpisode crosses seasons', () => {
    expect(nextEpisode(seriesInfo, 7001)?.id).toBe(7002);
    expect(nextEpisode(seriesInfo, 7002)?.id).toBe(7101);
    expect(nextEpisode(seriesInfo, 7101)).toBeNull();
    expect(nextEpisode(seriesInfo, 1)).toBeNull();
  });
  it('handles missing or array-shaped episodes', () => {
    expect(flattenEpisodes({})).toEqual([]);
    expect(flattenEpisodes({ episodes: [[{ id: '1', episode_num: '1', season: '1' }]] }).map((e) => e.id)).toEqual([1]);
  });
});
