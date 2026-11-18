import type { Catalog, Channel, Series, Work } from '../catalog/model';
import { searchKey, searchKeySpaced } from '../catalog/normalize';
import { groupWorks } from '../catalog/versions';

export type Hit = { kind: 'movie'; work: Work } | { kind: 'series'; series: Series } | { kind: 'live'; channel: Channel };

interface Entry { key: string; alt: string | null; year: number; hit: Hit }

export interface SearchIndex {
  entries: Entry[];
  /** Matches of the previous query, reused when the user keeps typing forward. */
  last: { q: string; matches: number[] } | null;
}

const JOINERS = /['’´`\-·]/;

// Titles with joining punctuation get both forms ("spiderman" / "spider man"), recomputed here so a
// catalog cached by an older version still matches; all other titles reuse their stored key (fast on the TV).
function entry(title: string, storedKey: string, year: number, hit: Hit): Entry {
  if (!JOINERS.test(title)) return { key: storedKey, alt: null, year, hit };
  return { key: searchKey(title), alt: searchKeySpaced(title), year, hit };
}

export function buildSearchIndex(c: Catalog): SearchIndex {
  const entries: Entry[] = [];
  for (const work of groupWorks(c.movies)) entries.push(entry(work.best.title, work.best.key, work.best.year ?? 0, { kind: 'movie', work }));
  for (const s of c.series) entries.push(entry(s.title, s.key, s.year ?? 0, { kind: 'series', series: s }));
  for (const ch of c.channels) entries.push(entry(ch.name, ch.key, 0, { kind: 'live', channel: ch }));
  return { entries, last: null };
}

// 0 = whole query starts the title, 1 = every term starts a word, 2 = every term appears somewhere, -1 = no match.
function score(key: string, q: string, terms: string[]): number {
  if (key.startsWith(q)) return 0;
  let wordStart = true;
  for (const t of terms) {
    if (key.indexOf(t) < 0) return -1;
    if (wordStart && !key.startsWith(t) && key.indexOf(' ' + t) < 0) wordStart = false;
  }
  return wordStart ? 1 : 2;
}

export function search(ix: SearchIndex, query: string, limit = 40): Hit[] {
  const q = searchKey(query);
  if (!q) { ix.last = null; return []; }
  const terms = q.split(' ');

  // Narrow the candidates when the new query extends the previous one.
  const pool = ix.last && q.startsWith(ix.last.q) ? ix.last.matches : null;
  const matches: number[] = [];
  const scored: { i: number; s: number }[] = [];
  const consider = (i: number) => {
    const e = ix.entries[i];
    const a = score(e.key, q, terms);
    const b = e.alt ? score(e.alt, q, terms) : -1;
    const s = a < 0 ? b : b < 0 ? a : Math.min(a, b);
    if (s >= 0) { matches.push(i); scored.push({ i, s }); }
  };
  if (pool) for (const i of pool) consider(i);
  else for (let i = 0; i < ix.entries.length; i++) consider(i);
  ix.last = { q, matches };

  scored.sort((a, b) => a.s - b.s || ix.entries[b.i].year - ix.entries[a.i].year);
  const out: Hit[] = [];
  for (let k = 0; k < scored.length && out.length < limit; k++) out.push(ix.entries[scored[k].i].hit);
  return out;
}
