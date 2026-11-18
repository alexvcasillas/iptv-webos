import { isFinished, type Progress } from '../state/watch';
import type { RawEpisode, RawSeriesInfo } from '../xtream/types';

export interface EpisodeRef { id: number; ext: string; season: number; episode: number; title: string }

export function flattenEpisodes(info: RawSeriesInfo): EpisodeRef[] {
  const out: EpisodeRef[] = [];
  const eps = info.episodes;
  if (!eps) return out;
  const groups: [string, RawEpisode[]][] = Array.isArray(eps) ? eps.map((g, i) => [String(i + 1), g]) : Object.keys(eps).map((k) => [k, eps[k]]);
  for (const [seasonKey, list] of groups) {
    for (const e of list || []) {
      out.push({
        id: Number(e.id),
        ext: e.container_extension || 'mkv',
        season: Number(e.season ?? seasonKey) || 0,
        episode: Number(e.episode_num) || 0,
        title: e.title || '',
      });
    }
  }
  return out.sort((a, b) => a.season - b.season || a.episode - b.episode);
}

export function nextEpisode(info: RawSeriesInfo, currentEpisodeId: number): EpisodeRef | null {
  const list = flattenEpisodes(info);
  const i = list.findIndex((e) => e.id === currentEpisodeId);
  return i >= 0 && i + 1 < list.length ? list[i + 1] : null;
}


/** Where to start a VOD: saved position unless finished (judged against the real duration once known). */
export function startPosition(saved: Progress | undefined, duration?: number): number {
  if (!saved || saved.finished) return 0;
  if (duration && isFinite(duration) && isFinished(saved.position, duration)) return 0;
  return saved.position;
}

const SPANISH = /^(es|spa)\b/i;

/** Index of the track to enable for the preferred language, or null to leave the default. */
export function pickAudioTrack(tracks: { language: string; enabled: boolean }[]): number | null {
  const i = tracks.findIndex((t) => SPANISH.test(t.language || ''));
  if (i < 0 || tracks[i].enabled) return null;
  return i;
}

export function liveAttempts(): Array<'m3u8' | 'ts'> {
  return ['m3u8', 'ts'];
}
