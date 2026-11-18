import { createSignal } from 'solid-js';
import { kvGet, kvSet } from './db';

export type FavKey = `work:${string}` | `movie:${number}` | `series:${number}` | `live:${number}`;

const KEY = 'favorites';
const [list, setList] = createSignal<FavKey[]>([]);

export const favorites = {
  list,
  has(k: FavKey): boolean {
    return list().indexOf(k) >= 0;
  },
  async load(): Promise<void> {
    setList((await kvGet<FavKey[]>(KEY)) || []);
  },
  /** Add one key and remove others in a single write. */
  async update(add: FavKey | null, remove: FavKey[]): Promise<void> {
    const next = list().filter((x) => remove.indexOf(x) < 0);
    if (add && next.indexOf(add) < 0) next.unshift(add);
    setList(next);
    await kvSet(KEY, next);
  },
  async toggle(k: FavKey): Promise<void> {
    const cur = list();
    const next = cur.indexOf(k) >= 0 ? cur.filter((x) => x !== k) : [k, ...cur];
    setList(next);
    await kvSet(KEY, next);
  },
};
