import type { Movie, Quality, Work } from './model';

const RANK: Record<Quality, number> = { '4k': 0, hd: 1, latino: 2, cam: 3 };

export function workKey(m: Movie): string {
  return m.tmdbId ? `t${m.tmdbId}` : `k${m.key}|${m.year ?? ''}`;
}

/** One Work per film (tmdbId, else title key + year); versions ranked best-first. */
export function groupWorks(movies: Movie[]): Work[] {
  const byKey = new Map<string, Movie[]>();
  for (const m of movies) {
    const k = workKey(m);
    const list = byKey.get(k);
    if (list) list.push(m); else byKey.set(k, [m]);
  }
  const works: Work[] = [];
  byKey.forEach((versions, key) => {
    versions.sort((a, b) => RANK[a.quality] - RANK[b.quality] || b.added - a.added);
    works.push({ key, best: versions[0], versions });
  });
  return works;
}
