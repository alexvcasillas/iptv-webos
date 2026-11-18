import type { Catalog, Channel } from '../catalog/model';
import type { FavKey } from '../state/favorites';

export interface LiveList { id: string; name: string; channels: Channel[] }

/** "Favoritos" (in the order they were added) then every provider category that has channels. */
export function liveLists(c: Catalog, favorites: FavKey[]): LiveList[] {
  const byId = new Map(c.channels.map((ch) => [ch.id, ch]));
  const fav = favorites
    .filter((k) => k.startsWith('live:'))
    .map((k) => byId.get(Number(k.slice(5))))
    .filter((ch): ch is Channel => !!ch);
  const byCat = new Map<string, Channel[]>();
  for (const ch of c.channels) {
    const l = byCat.get(ch.categoryId);
    if (l) l.push(ch); else byCat.set(ch.categoryId, [ch]);
  }
  const lists: LiveList[] = fav.length ? [{ id: 'fav', name: 'Favoritos', channels: fav }] : [];
  for (const cat of c.categories) {
    if (cat.kind !== 'live') continue;
    const chans = byCat.get(cat.id);
    if (chans && chans.length) lists.push({ id: cat.id, name: cat.name, channels: chans });
  }
  return lists;
}

/** Next/previous channel in the list, wrapping around. */
export function zap(channels: Channel[], currentId: number, dir: 1 | -1): Channel | null {
  if (!channels.length) return null;
  const i = channels.findIndex((c) => c.id === currentId);
  if (i < 0) return channels[0];
  return channels[(i + dir + channels.length) % channels.length];
}
