import type { XtreamClient } from '../xtream/client';
import type { RawSeriesInfo, RawVodInfo } from '../xtream/types';

// Per-session memo of provider detail calls (failed calls are retried next time).
const vod = new Map<number, Promise<RawVodInfo>>();
const series = new Map<number, Promise<RawSeriesInfo>>();

function memo<T>(map: Map<number, Promise<T>>, id: number, load: () => Promise<T>): Promise<T> {
  let p = map.get(id);
  if (!p) {
    p = load().catch((e) => { map.delete(id); throw e; });
    map.set(id, p);
  }
  return p;
}

export const vodInfo = (c: XtreamClient, id: number) => memo(vod, id, () => c.vodInfo(id));
export const seriesInfo = (c: XtreamClient, id: number) => memo(series, id, () => c.seriesInfo(id));
