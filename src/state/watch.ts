import { kvGet, kvSet } from './db';

export interface Progress {
  key: string; kind: 'movie' | 'episode'; id: number; ext: string;
  seriesId?: number; season?: number; episode?: number;
  position: number; duration: number; updatedAt: number; finished: boolean;
  /** Set on a finished episode that has no next episode: the series leaves Continue Watching. */
  seriesDone?: boolean;
}

const KEY = 'watch';
const MIN_WATCHED_S = 60;
// One shared load: concurrent first callers must get the same map or saves get lost.
let cache: Promise<Record<string, Progress>> | null = null;

function all(): Promise<Record<string, Progress>> {
  if (!cache) cache = kvGet<Record<string, Progress>>(KEY).then((m) => m || {}).catch((e) => { cache = null; throw e; });
  return cache;
}

export function progressKey(kind: 'movie' | 'episode', id: number): string {
  return `${kind}:${id}`;
}

/** Finished when ≥ 95 % watched or less than 2 minutes remain. Unknown duration is never finished. */
export function isFinished(position: number, duration: number): boolean {
  if (!(duration > 0)) return false;
  return position >= duration * 0.95 || duration - position < 120;
}

export const watch = {
  async get(key: string): Promise<Progress | undefined> {
    return (await all())[key];
  },

  async save(p: Omit<Progress, 'finished' | 'updatedAt'>): Promise<void> {
    const map = await all();
    map[p.key] = { ...p, finished: isFinished(p.position, p.duration), updatedAt: Date.now() };
    await kvSet(KEY, map);
  },

  /** Unfinished movies plus one entry per series (its latest episode, finished or not), newest first. */
  async continueWatching(limit = 20): Promise<Progress[]> {
    const items = Object.values(await all()).sort((a, b) => b.updatedAt - a.updatedAt);
    const seenSeries = new Set<number>();
    const out: Progress[] = [];
    for (const p of items) {
      if (out.length >= limit) break;
      if (!p.finished && p.position < MIN_WATCHED_S) continue; // opened by accident or auto-played briefly
      if (p.kind === 'episode' && p.seriesId != null) {
        if (seenSeries.has(p.seriesId)) continue;
        seenSeries.add(p.seriesId);
        if (!p.seriesDone) out.push(p);
      } else if (!p.finished) {
        out.push(p);
      }
    }
    return out;
  },

  async lastForSeries(seriesId: number): Promise<Progress | undefined> {
    let best: Progress | undefined;
    for (const p of Object.values(await all())) {
      if (p.seriesId === seriesId && (!best || p.updatedAt > best.updatedAt)) best = p;
    }
    return best;
  },
};
