import { describe, expect, it } from 'vitest';
import { isAdultCategory, normalizeCatalog, parseTitle, posterUrl, searchKey } from '../../src/catalog/normalize';
import { rawLists } from './helpers';

describe('parseTitle', () => {
  it('extracts year and tags', () => {
    expect(parseTitle('[4K] La rinoceronte Lulu (2025)')).toEqual({ title: 'La rinoceronte Lulu', year: 2025, tags: ['4K'] });
  });
  it('keeps numeric titles', () => {
    expect(parseTitle('24 horas para vivir (2017)')).toEqual({ title: '24 horas para vivir', year: 2017, tags: [] });
  });
  it('treats a trailing 4K as a tag', () => {
    expect(parseTitle('Yesterday 4K')).toEqual({ title: 'Yesterday', year: null, tags: ['4K'] });
    expect(parseTitle('Dune 4K (2021)')).toEqual({ title: 'Dune', year: 2021, tags: ['4K'] });
  });
  it('handles no year', () => {
    expect(parseTitle('Planeta Tierra II')).toEqual({ title: 'Planeta Tierra II', year: null, tags: [] });
  });
});

describe('searchKey', () => {
  it('folds accents and punctuation', () => {
    expect(searchKey('Pokémon: ¡Atrápalos!')).toBe('pokemon atrapalos');
    expect(searchKey('Spider-Man')).toBe('spiderman');
    expect(searchKey("Ocean's Eleven")).toBe('oceans eleven');
    expect(searchKey('L·A')).toBe('la');
    expect(searchKey('España')).toBe('espana');
  });
  it('drops bracket tags', () => {
    expect(searchKey('[4K] La rinoceronte Lulu')).toBe('la rinoceronte lulu');
  });
});

describe('isAdultCategory', () => {
  it('detects provider adult categories', () => {
    expect(isAdultCategory('CINE PELÍCULAS XXX')).toBe(true);
    expect(isAdultCategory('ADULTOS XXX (+18)')).toBe(true);
    expect(isAdultCategory('CINE SAGAS')).toBe(false);
    expect(isAdultCategory('ESPAÑA')).toBe(false);
  });
});

describe('posterUrl', () => {
  it('rewrites tmdb sizes', () => {
    expect(posterUrl('https://image.tmdb.org/t/p/original/x.jpg')).toBe('https://image.tmdb.org/t/p/w342/x.jpg');
    expect(posterUrl('https://www.themoviedb.org/t/p/w600_and_h900_bestv2/x.jpg')).toBe('https://image.tmdb.org/t/p/w342/x.jpg');
  });
  it('leaves other hosts and handles empty', () => {
    expect(posterUrl('https://i.ibb.co/x.jpg')).toBe('https://i.ibb.co/x.jpg');
    expect(posterUrl('')).toBeNull();
    expect(posterUrl(null)).toBeNull();
  });
});

describe('normalizeCatalog', () => {
  const c = normalizeCatalog(rawLists(), 1234);

  it('drops adult categories and their items', () => {
    expect(c.categories.some((x) => /XXX/.test(x.name))).toBe(false);
    expect(c.movies.some((m) => m.id === 107)).toBe(false);
    expect(c.channels.some((ch) => ch.id === 903)).toBe(false);
  });

  it('quality from tags and category', () => {
    const q = (id: number) => c.movies.find((m) => m.id === id)!.quality;
    expect(q(104)).toBe('4k');
    expect(q(105)).toBe('latino');
    expect(q(106)).toBe('cam');
    expect(q(101)).toBe('hd');
  });

  it('builds compact movie records', () => {
    const m = c.movies.find((x) => x.id === 104)!;
    expect(m).toMatchObject({ kind: 'movie', title: 'Harry Potter y la piedra filosofal', year: 2001, key: 'harry potter y la piedra filosofal', tmdbId: 671, ext: 'mkv', categoryId: '12', poster: 'https://image.tmdb.org/t/p/w342/hp1.jpg', added: 1700000004000, rating: 7.9 });
    expect(c.movies.find((x) => x.id === 105)!.poster).toBeNull();
    expect(c.movies.find((x) => x.id === 106)!.tmdbId).toBeNull();
  });

  it('builds series and channels', () => {
    const s = c.series.find((x) => x.id === 501)!;
    expect(s).toMatchObject({ kind: 'series', title: 'Vinagre de manzana', year: 2025, genre: 'Drama', backdrop: 'https://image.tmdb.org/t/p/original/vm_bd.jpg', tmdbId: 250001 });
    expect(c.series.find((x) => x.id === 502)!.year).toBe(2016);
    expect(c.channels.find((x) => x.id === 901)).toMatchObject({ kind: 'live', name: 'La 1 HD 1080', key: 'la 1 hd 1080', num: 1, categoryId: '30' });
  });

  it('keeps category order and kind', () => {
    expect(c.categories.filter((x) => x.kind === 'movie').map((x) => x.id)).toEqual(['10', '11', '12', '13', '14', '16']);
    expect(c.categories.filter((x) => x.kind === 'live').map((x) => x.id)).toEqual(['30', '31']);
  });

  it('sagaCategoryIds and fetchedAt', () => {
    expect(c.sagaCategoryIds).toEqual(['11']);
    expect(c.fetchedAt).toBe(1234);
  });
});
