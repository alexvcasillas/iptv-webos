import type { HomeRow } from './home-data';

// The home rows as last built from the full catalog, kept small in localStorage so the
// home screen can paint immediately on launch while the full catalog loads (~1.1 s on the C1).
const KEY = 'iptv.home';
const VERSION = 1;

let lastWritten: string | null = null;

/** Writes only when the rows changed (it runs on every rows recompute: favorites, progress…). */
export function saveHomeSnapshot(rows: HomeRow[]): void {
  const s = JSON.stringify({ v: VERSION, rows });
  if (s === lastWritten) return;
  try { localStorage.setItem(KEY, s); lastWritten = s; } catch { /* quota or disabled */ }
}

export function _resetSnapshotMemo(): void {
  lastWritten = null;
}

export function loadHomeSnapshot(): HomeRow[] | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as { v?: number; rows?: HomeRow[] };
    return s.v === VERSION && Array.isArray(s.rows) ? s.rows : null;
  } catch {
    return null;
  }
}
