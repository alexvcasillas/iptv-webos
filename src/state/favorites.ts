import { createSignal } from 'solid-js';
import { kvGet, kvSet } from './db';

export type FavKey = `movie:${number}` | `series:${number}` | `live:${number}`;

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
  async toggle(k: FavKey): Promise<void> {
    const cur = list();
    const next = cur.indexOf(k) >= 0 ? cur.filter((x) => x !== k) : [k, ...cur];
    setList(next);
    await kvSet(KEY, next);
  },
};
