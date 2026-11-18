import { beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetSnapshotMemo, loadHomeSnapshot, saveHomeSnapshot } from '../../src/ui/home-snapshot';
import type { HomeRow } from '../../src/ui/home-data';

const rows: HomeRow[] = [
  { id: 'search', title: 'Buscar', kind: 'search', items: [{ id: 'search', title: 'Buscar', image: null, target: { type: 'route', route: { name: 'search' } } }] },
  { id: 'cat:1', title: 'CINE', kind: 'posters', items: [{ id: 't1', title: 'A', image: 'https://x/a.jpg', target: { type: 'route', route: { name: 'movie', workKey: 't1' } } }] },
];

describe('home snapshot', () => {
  beforeEach(() => { localStorage.clear(); _resetSnapshotMemo(); });

  it('round-trips rows', () => {
    saveHomeSnapshot(rows);
    expect(loadHomeSnapshot()).toEqual(rows);
  });

  it('returns null when missing or corrupted', () => {
    expect(loadHomeSnapshot()).toBeNull();
    localStorage.setItem('iptv.home', '{nope');
    expect(loadHomeSnapshot()).toBeNull();
  });

  it('ignores snapshots from another format version', () => {
    localStorage.setItem('iptv.home', JSON.stringify({ v: 0, rows }));
    expect(loadHomeSnapshot()).toBeNull();
  });

  it('skips writing an identical snapshot', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem');
    saveHomeSnapshot(rows);
    saveHomeSnapshot(JSON.parse(JSON.stringify(rows)));
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
