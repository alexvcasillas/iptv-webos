import type { Movie, Work } from '../catalog/model';
import type { EpisodeRef } from '../player/policy';
import type { Progress } from '../state/watch';
import type { FavKey } from '../state/favorites';

/** The version to offer: the one with the most recent unfinished progress, else the best one. */
export function resumeVersion(work: Work, progress: Progress[]): { version: Movie; progress: Progress | undefined } {
  let latest: Progress | undefined;
  for (const p of progress) if (!p.finished && (!latest || p.updatedAt > latest.updatedAt)) latest = p;
  const version = (latest && work.versions.find((v) => v.id === latest!.id)) || work.best;
  return { version, progress: latest && latest.id === version.id ? latest : undefined };
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function seasonsOf(episodes: EpisodeRef[]): number[] {
  const out: number[] = [];
  for (const e of episodes) if (out.indexOf(e.season) < 0) out.push(e.season);
  return out.sort((a, b) => a - b);
}

/** Episode to focus: the last watched (or the next one when it was finished), else the first. */
export function defaultEpisode(episodes: EpisodeRef[], last: Progress | undefined): EpisodeRef | undefined {
  if (!last) return episodes[0];
  const i = episodes.findIndex((e) => e.id === last.id);
  if (i < 0) return episodes[0];
  return last.finished && i + 1 < episodes.length ? episodes[i + 1] : episodes[i];
}

/** "Serie (2024) S01E01 - Andén 9 y 3/4" → "Andén 9 y 3/4"; no title left → "Episodio N". */
export function episodeTitle(raw: string, episode: number): string {
  const t = (raw || '').replace(/^.*?\bS\d+\s*E\d+\b\s*(?:-\s*)?/i, '').trim();
  return t || `Episodio ${episode}`;
}

// Films are favorited per work ("work:<key>"), so a new 4K/HD copy doesn't create a second favorite.
// Older favorites stored one version id ("movie:<id>") and still count.
function workFavKeys(work: Work, list: FavKey[]): FavKey[] {
  const ids = new Set(work.versions.map((v) => `movie:${v.id}`));
  return list.filter((k) => k === `work:${work.key}` || ids.has(k));
}

export function isWorkFavorite(work: Work, list: FavKey[]): boolean {
  return workFavKeys(work, list).length > 0;
}

export function workFavoriteToggle(work: Work, list: FavKey[]): { add: FavKey | null; remove: FavKey[] } {
  const present = workFavKeys(work, list);
  return present.length ? { add: null, remove: present } : { add: `work:${work.key}`, remove: [] };
}
