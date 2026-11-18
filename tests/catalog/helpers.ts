import cats from '../fixtures/categories.json';
import vod from '../fixtures/vod_streams.json';
import series from '../fixtures/series.json';
import live from '../fixtures/live_streams.json';
import type { RawLists } from '../../src/xtream/types';

export function rawLists(): RawLists {
  return JSON.parse(JSON.stringify({
    vodCategories: cats.vod, vod, seriesCategories: cats.series, series, liveCategories: cats.live, live,
  }));
}
