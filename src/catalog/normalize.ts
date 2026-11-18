import type { RawCategory, RawLists } from '../xtream/types';
import type { Catalog, Category, Channel, Movie, Quality, Series } from './model';

const ADULT = /adult|xxx|\+18|18\+|porn|erotic/i;
const TMDB = /^https?:\/\/(?:image\.tmdb\.org|www\.themoviedb\.org)\/t\/p\/[^/]+\/(.+)$/i;

export function isAdultCategory(name: string): boolean {
  return ADULT.test(name || '');
}

export function parseTitle(name: string): { title: string; year: number | null; tags: string[] } {
  const tags: string[] = [];
  let t = (name || '').replace(/\[([^\]]*)\]/g, (_m, tag: string) => { if (tag.trim()) tags.push(tag.trim()); return ' '; });
  let year: number | null = null;
  t = t.replace(/\((\d{4})\)\s*$/, (_m, y: string) => { year = Number(y); return ''; });
  t = t.replace(/\s(4K|UHD)\s*$/i, (_m, tag: string) => { tags.push(tag.toUpperCase()); return ''; });
  return { title: t.replace(/\s+/g, ' ').trim(), year, tags };
}

// Hyphens, apostrophes and middle dots join words ("Spider-Man" → "spiderman", "Ocean's" → "oceans"):
// the on-screen keyboard can't type them. searchKeySpaced keeps the split form for search as well.
export function searchKey(s: string): string {
  return searchKeySpaced((s || '').replace(/['’´`\-·]/g, ''));
}

export function searchKeySpaced(s: string): string {
  return (s || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function posterUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = TMDB.exec(url);
  return m ? `https://image.tmdb.org/t/p/w342/${m[1]}` : url;
}

const num = (x: unknown): number | null => { const n = Number(x); return x === '' || x == null || !isFinite(n) || n === 0 ? null : n; };
const secs = (x: unknown): number => (Number(x) || 0) * 1000;

function quality(tags: string[], categoryName: string): Quality {
  if (/TS ESTRENOS|BAJA CALIDAD|\bCAM\b/i.test(categoryName)) return 'cam';
  if (/LATINO/i.test(categoryName)) return 'latino';
  if (tags.some((t) => /^4K$/i.test(t)) || /\b4K\b/i.test(categoryName)) return '4k';
  return 'hd';
}

function categories(raw: RawCategory[], kind: Category['kind']): Category[] {
  return raw.filter((c) => !isAdultCategory(c.category_name)).map((c) => ({ id: String(c.category_id), name: c.category_name, kind }));
}

export function normalizeCatalog(raw: RawLists, now: number): Catalog {
  const vodCats = categories(raw.vodCategories, 'movie');
  const seriesCats = categories(raw.seriesCategories, 'series');
  const liveCats = categories(raw.liveCategories, 'live');
  const vodName = new Map(vodCats.map((c) => [c.id, c.name]));
  const seriesOk = new Set(seriesCats.map((c) => c.id));
  const liveOk = new Set(liveCats.map((c) => c.id));

  const movies: Movie[] = [];
  for (const v of raw.vod) {
    const catId = String(v.category_id);
    const catName = vodName.get(catId);
    if (catName === undefined || String(v.is_adult) === '1') continue;
    const p = parseTitle(v.name);
    movies.push({
      kind: 'movie', id: Number(v.stream_id), name: v.name, title: p.title, year: p.year, key: searchKey(p.title),
      poster: posterUrl(v.stream_icon), categoryId: catId, tmdbId: num(v.tmdb_id), ext: v.container_extension || 'mkv',
      added: secs(v.added), rating: num(v.rating), quality: quality(p.tags, catName),
    });
  }

  const series: Series[] = [];
  for (const s of raw.series) {
    const catId = String(s.category_id);
    if (!seriesOk.has(catId)) continue;
    const p = parseTitle(s.name);
    const yearFromDate = s.releaseDate ? Number(String(s.releaseDate).slice(0, 4)) || null : null;
    const bd = Array.isArray(s.backdrop_path) ? s.backdrop_path[0] : s.backdrop_path;
    series.push({
      kind: 'series', id: Number(s.series_id), name: s.name, title: p.title, year: p.year ?? yearFromDate, key: searchKey(p.title),
      poster: posterUrl(s.cover), backdrop: bd || null, categoryId: catId, tmdbId: num(s.tmdb_id),
      plot: s.plot || null, genre: s.genre || null, added: secs(s.last_modified), rating: num(s.rating),
    });
  }

  const channels: Channel[] = [];
  for (const l of raw.live) {
    const catId = String(l.category_id);
    if (!liveOk.has(catId) || String(l.is_adult) === '1') continue;
    channels.push({ kind: 'live', id: Number(l.stream_id), name: l.name, key: searchKey(l.name), logo: l.stream_icon || null, categoryId: catId, num: Number(l.num) || 0 });
  }

  return {
    fetchedAt: now,
    categories: [...vodCats, ...seriesCats, ...liveCats],
    movies, series, channels,
    sagaCategoryIds: vodCats.filter((c) => /SAGA/i.test(c.name)).map((c) => c.id),
  };
}
