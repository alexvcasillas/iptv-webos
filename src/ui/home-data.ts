import type { Catalog, Movie, Series } from '../catalog/model';
import { groupWorks, workKey } from '../catalog/versions';
import type { Route } from '../nav/router';
import type { PlaySource } from '../player/types';
import type { FavKey } from '../state/favorites';
import type { Progress } from '../state/watch';

export const ROW_CAP = 30;

export type Target = { type: 'route'; route: Route } | { type: 'play'; source: PlaySource };

export interface HomeItem {
  id: string;
  title: string;
  image: string | null;
  subtitle?: string;
  progress?: number;
  target: Target;
}

export interface HomeRow {
  id: string;
  title: string;
  kind: 'search' | 'cards' | 'posters' | 'live';
  items: HomeItem[];
}

export function minutesLeft(position: number, duration: number): string {
  const m = Math.max(1, Math.round((duration - position) / 60));
  return m >= 60 ? `Quedan ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `Quedan ${m} min`;
}

interface Lookup {
  movies: Map<number, Movie>;
  series: Map<number, Series>;
  channels: Map<number, { id: number; name: string; logo: string | null }>;
}

function lookup(c: Catalog): Lookup {
  return {
    movies: new Map(c.movies.map((m) => [m.id, m])),
    series: new Map(c.series.map((s) => [s.id, s])),
    channels: new Map(c.channels.map((ch) => [ch.id, ch])),
  };
}

function continueItem(p: Progress, l: Lookup): HomeItem | null {
  if (p.kind === 'movie') {
    const m = l.movies.get(p.id);
    if (!m) return null;
    return {
      id: p.key, title: m.title, image: m.poster, subtitle: minutesLeft(p.position, p.duration), progress: p.position / p.duration,
      target: { type: 'play', source: { kind: 'movie', movieId: m.id, ext: p.ext || m.ext, workKey: workKey(m) } },
    };
  }
  const s = p.seriesId != null ? l.series.get(p.seriesId) : undefined;
  if (!s) return null;
  if (p.finished) {
    return { id: p.key, title: s.title, image: s.poster, subtitle: 'Siguiente episodio', target: { type: 'route', route: { name: 'series', seriesId: s.id } } };
  }
  return {
    id: p.key, title: s.title, image: s.poster, progress: p.position / p.duration,
    subtitle: `T${p.season ?? 1} · E${p.episode ?? 1} · ${minutesLeft(p.position, p.duration)}`,
    target: { type: 'play', source: { kind: 'episode', episodeId: p.id, ext: p.ext, seriesId: s.id, season: p.season ?? 1, episode: p.episode ?? 1 } },
  };
}

function favoriteItem(k: FavKey, l: Lookup, works: () => Map<string, Movie>, seenWorks: Set<string>): HomeItem | null {
  const i = k.indexOf(':');
  const kind = k.slice(0, i);
  const rest = k.slice(i + 1);
  const id = Number(rest);
  if (kind === 'work' || kind === 'movie') {
    const m = kind === 'work' ? works().get(rest) : l.movies.get(id);
    if (!m) return null;
    const wk = workKey(m);
    if (seenWorks.has(wk)) return null; // same film favorited by work and by an old version key
    seenWorks.add(wk);
    return { id: `work:${wk}`, title: m.title, image: m.poster, target: { type: 'route', route: { name: 'movie', workKey: wk } } };
  }
  if (kind === 'series') {
    const s = l.series.get(id);
    return s ? { id: k, title: s.title, image: s.poster, target: { type: 'route', route: { name: 'series', seriesId: s.id } } } : null;
  }
  const ch = l.channels.get(id);
  return ch ? { id: k, title: ch.name, image: ch.logo, target: { type: 'route', route: { name: 'live', channelId: ch.id } } } : null;
}

const notNull = <T,>(x: T | null): x is T => x !== null;

/** Home screen rows, top to bottom. Empty rows are left out. */
export function buildHomeRows(c: Catalog, continueWatching: Progress[], favorites: FavKey[], opts: { authError?: boolean } = {}): HomeRow[] {
  const l = lookup(c);
  const rows: HomeRow[] = [];
  if (opts.authError) {
    rows.push({ id: 'account', title: 'Cuenta', kind: 'search', items: [{ id: 'account', title: 'Cambiar usuario y contraseña', image: null, target: { type: 'route', route: { name: 'login' } } }] });
  }
  rows.push({ id: 'search', title: 'Buscar', kind: 'search', items: [{ id: 'search', title: 'Buscar películas, series y canales', image: null, target: { type: 'route', route: { name: 'search' } } }] });

  const cw = continueWatching.map((p) => continueItem(p, l)).filter(notNull);
  if (cw.length) rows.push({ id: 'continue', title: 'Seguir viendo', kind: 'cards', items: cw });

  let bestByWork: Map<string, Movie> | null = null;
  const works = () => (bestByWork ??= new Map(groupWorks(c.movies).map((w) => [w.key, w.best])));
  const seenWorks = new Set<string>();
  const fav = favorites.map((k) => favoriteItem(k, l, works, seenWorks)).filter(notNull);
  if (fav.length) rows.push({ id: 'favorites', title: 'Favoritos', kind: 'posters', items: fav });

  const moviesByCat = new Map<string, Movie[]>();
  for (const m of c.movies) {
    const list = moviesByCat.get(m.categoryId);
    if (list) list.push(m); else moviesByCat.set(m.categoryId, [m]);
  }
  const seriesByCat = new Map<string, Series[]>();
  for (const s of c.series) {
    const list = seriesByCat.get(s.categoryId);
    if (list) list.push(s); else seriesByCat.set(s.categoryId, [s]);
  }

  for (const cat of c.categories) {
    let items: HomeItem[] = [];
    let total = 0;
    if (cat.kind === 'movie') {
      const works = groupWorks(moviesByCat.get(cat.id) || []);
      total = works.length;
      items = works.slice(0, ROW_CAP).map((w) => ({ id: w.key, title: w.best.title, image: w.best.poster, target: { type: 'route', route: { name: 'movie', workKey: w.key } } }));
    } else if (cat.kind === 'series') {
      const list = seriesByCat.get(cat.id) || [];
      total = list.length;
      items = list.slice(0, ROW_CAP).map((s) => ({ id: `series:${s.id}`, title: s.title, image: s.poster, target: { type: 'route', route: { name: 'series', seriesId: s.id } } }));
    } else {
      continue;
    }
    if (!items.length) continue;
    if (total > ROW_CAP) {
      items.push({ id: `all:${cat.id}`, title: 'Ver todo', image: null, target: { type: 'route', route: { name: 'category', kind: cat.kind, categoryId: cat.id } } });
    }
    rows.push({ id: `cat:${cat.id}`, title: cat.name, kind: 'posters', items });
  }

  if (c.channels.length) {
    rows.push({ id: 'live', title: 'TV en directo', kind: 'live', items: [{ id: 'live', title: 'TV en directo', image: null, target: { type: 'route', route: { name: 'live' } } }] });
  }
  return rows;
}
