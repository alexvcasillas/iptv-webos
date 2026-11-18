import { kvGet, kvSet } from '../state/db';
import type { Catalog } from './model';

const KEY = 'catalog';

// Stored as an object. Measured on the C1: ~1.1 s to read back vs ~1.4 s as one JSON string.
// Either is too slow for first paint, so the home screen starts from a small snapshot (ui/home-snapshot.ts).
export async function loadCachedCatalog(): Promise<Catalog | null> {
  try {
    const v = await kvGet<string | Catalog>(KEY);
    if (!v) return null;
    return typeof v === 'string' ? (JSON.parse(v) as Catalog) : v;
  } catch {
    return null;
  }
}

export function saveCatalog(c: Catalog): Promise<void> {
  return kvSet(KEY, c);
}
