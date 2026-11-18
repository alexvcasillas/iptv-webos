import { describe, expect, it } from 'vitest';
import { liveLists, zap } from '../../src/ui/live-data';
import { normalizeCatalog } from '../../src/catalog/normalize';
import { rawLists } from '../catalog/helpers';

const cat = normalizeCatalog(rawLists(), 0);

describe('liveLists', () => {
  it('puts favorites first, then provider categories with channels', () => {
    const lists = liveLists(cat, ['live:902', 'movie:101']);
    expect(lists.map((l) => l.id)).toEqual(['fav', '30', '31']);
    expect(lists[0]).toMatchObject({ name: 'Favoritos' });
    expect(lists[0].channels.map((c) => c.id)).toEqual([902]);
    expect(lists[1].channels.map((c) => c.id)).toEqual([901]);
  });

  it('omits favorites when there are none', () => {
    expect(liveLists(cat, []).map((l) => l.id)).toEqual(['30', '31']);
  });
});

describe('zap', () => {
  const chans = cat.channels;
  it('moves to the next and previous channel, wrapping around', () => {
    expect(zap(chans, 901, 1)?.id).toBe(902);
    expect(zap(chans, 902, 1)?.id).toBe(901);
    expect(zap(chans, 901, -1)?.id).toBe(902);
  });
  it('unknown channel → first one', () => {
    expect(zap(chans, 12345, 1)?.id).toBe(901);
  });
  it('empty list → null', () => {
    expect(zap([], 1, 1)).toBeNull();
  });
});
