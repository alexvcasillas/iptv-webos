import { createSignal, type Accessor } from 'solid-js';
import type { Progress } from '../state/watch';
import { isFinished, progressKey } from '../state/watch';
import { liveAttempts, pickAudioTrack, startPosition } from './policy';
import type { PlaySource } from './types';

export type PlayerState = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';
export type PlayerError = 'unplayable' | 'live-unavailable' | 'network' | null;
export interface AudioTrackInfo { index: number; label: string; language: string; enabled: boolean }

export interface PlayerController {
  state: Accessor<PlayerState>;
  error: Accessor<PlayerError>;
  time: Accessor<{ position: number; duration: number }>;
  audioTracks: Accessor<AudioTrackInfo[]>;
  source: Accessor<PlaySource | null>;
  selectAudio(index: number): void;
  play(src: PlaySource): Promise<void>;
  pause(): void;
  resume(): void;
  seekBy(seconds: number): void;
  stop(): Promise<void>;
  dispose(): void;
}

interface Deps {
  urlFor(src: PlaySource, fmt?: 'm3u8' | 'ts'): string;
  watch: { get(key: string): Promise<Progress | undefined>; save(p: Omit<Progress, 'finished' | 'updatedAt'>): Promise<void> };
  setCatalogPaused(p: boolean): void;
  saveIntervalMs?: number;
  /** True when the current episode is the last one of its series (known once series info loads). */
  isFinale?(): boolean;
}

interface AudioTrackLike { id: string; label: string; language: string; enabled: boolean }
type TrackList = { length: number; [i: number]: AudioTrackLike };

export function createPlayerController(video: HTMLVideoElement, deps: Deps): PlayerController {
  const [state, setState] = createSignal<PlayerState>('idle');
  const [error, setError] = createSignal<PlayerError>(null);
  const [time, setTime] = createSignal({ position: 0, duration: 0 });
  const [audioTracks, setAudioTracks] = createSignal<AudioTrackInfo[]>([]);
  const [source, setSource] = createSignal<PlaySource | null>(null);

  let saved: Progress | undefined;
  let liveFormats: Array<'m3u8' | 'ts'> = [];
  let saveTimer: ReturnType<typeof setInterval> | null = null;
  let metadataKnown = false;
  let hasPlayed = false;
  let recoveries = 0;
  let resumeAt: number | null = null;
  let pendingSeek: number | null = null;
  let seekTimer: ReturnType<typeof setTimeout> | null = null;
  const MAX_RECOVERIES = 2;
  let generation = 0;
  let chosenLanguage: string | null = null;
  let recoveredAt = 0;
  const RECOVERY_REFILL_S = 60;
  let holdsPause = false;
  const SEEK_DEBOUNCE_MS = 400;

  const tracks = (): TrackList | undefined => (video as unknown as { audioTracks?: TrackList }).audioTracks;

  function readTracks() {
    const at = tracks();
    const out: AudioTrackInfo[] = [];
    if (at) for (let i = 0; i < at.length; i++) out.push({ index: i, label: at[i].label, language: at[i].language, enabled: at[i].enabled });
    setAudioTracks(out);
  }

  function enableTrack(index: number) {
    const at = tracks();
    if (!at || !at[index]) return;
    at[index].enabled = true;
    // Some engines don't disable the others automatically.
    for (let i = 0; i < at.length; i++) if (i !== index && at[i].enabled) at[i].enabled = false;
    readTracks();
  }

  function progressFor(src: PlaySource): Omit<Progress, 'finished' | 'updatedAt'> | null {
    const duration = video.duration;
    if (src.kind === 'live' || !metadataKnown || !isFinite(duration) || !(duration > 0)) return null;
    const base = { position: pendingSeek ?? video.currentTime, duration };
    if (src.kind === 'movie') return { key: progressKey('movie', src.movieId), kind: 'movie', id: src.movieId, ext: src.ext, ...base };
    const seriesDone = !!deps.isFinale?.() && isFinished(base.position, duration);
    return { key: progressKey('episode', src.episodeId), kind: 'episode', id: src.episodeId, ext: src.ext, seriesId: src.seriesId, season: src.season, episode: src.episode, ...base, ...(seriesDone ? { seriesDone } : {}) };
  }

  async function saveNow() {
    const src = source();
    const p = src && progressFor(src);
    if (p) await deps.watch.save(p);
  }

  function releasePause() {
    if (holdsPause) { holdsPause = false; deps.setCatalogPaused(false); }
  }

  const on: Record<string, () => void> = {
    loadedmetadata() {
      const src = source();
      metadataKnown = true;
      setTime({ position: video.currentTime, duration: video.duration });
      if (src && src.kind !== 'live') {
        const start = resumeAt ?? startPosition(saved, video.duration);
        resumeAt = null;
        if (start > 0) video.currentTime = start;
      }
      readTracks();
      // Keep the viewer's choice across recovery reloads; otherwise prefer Spanish.
      const chosen = chosenLanguage ? audioTracks().findIndex((t) => t.language === chosenLanguage) : -1;
      const pick = chosen >= 0 ? (audioTracks()[chosen].enabled ? null : chosen) : pickAudioTrack(audioTracks());
      if (pick !== null) enableTrack(pick);
      const p = video.play();
      if (p && p.catch) p.catch(() => undefined);
    },
    playing() { hasPlayed = true; setState('playing'); },
    pause() { if (state() !== 'ended') setState('paused'); },
    ended() { setState('ended'); void saveNow(); },
    timeupdate() {
      if (recoveries > 0 && video.currentTime - recoveredAt >= RECOVERY_REFILL_S) recoveries = 0;
      if (pendingSeek === null) setTime({ position: video.currentTime, duration: video.duration });
    },
    error() {
      const src = source();
      if (!src) return;
      if (src.kind === 'live' && liveFormats.length > 0) {
        video.src = deps.urlFor(src, liveFormats.shift());
        return;
      }
      if (src.kind === 'live') { setError('live-unavailable'); setState('error'); return; }
      // Network hiccups (code 2, e.g. after a burst of seeks) or errors after playback started:
      // reload the same file at the same position, twice at most.
      const code = video.error?.code;
      if ((code === 2 || (hasPlayed && code !== 4)) && recoveries < MAX_RECOVERIES) {
        recoveries++;
        resumeAt = video.currentTime || time().position || null;
        recoveredAt = resumeAt ?? 0;
        setState('loading');
        video.src = deps.urlFor(src);
        return;
      }
      setError(code === 2 ? 'network' : 'unplayable');
      setState('error');
    },
  };
  Object.keys(on).forEach((k) => video.addEventListener(k, on[k]));

  function clearTimer() {
    if (saveTimer) { clearInterval(saveTimer); saveTimer = null; }
    if (seekTimer) { clearTimeout(seekTimer); seekTimer = null; }
    pendingSeek = null;
  }

  async function stop() {
    generation++; // cancels a play() still waiting on storage
    const src = source();
    const progress = src ? progressFor(src) : null; // read before timers and the element are reset
    clearTimer();
    // Release the stream first: the provider may allow a single connection.
    video.pause();
    video.removeAttribute('src');
    try { video.load(); } catch { /* ignore */ }
    setSource(null);
    setState('idle');
    releasePause();
    if (progress) {
      try { await deps.watch.save(progress); } catch { /* storage full or unavailable: never trap the user */ }
    }
  }

  return {
    state, error, time, audioTracks, source,
    selectAudio(index) {
      enableTrack(index);
      chosenLanguage = audioTracks()[index]?.language ?? null;
    },
    async play(src) {
      if (source()) await stop();
      const my = ++generation;
      setSource(src);
      setError(null);
      setState('loading');
      metadataKnown = false;
      hasPlayed = false;
      recoveries = 0;
      chosenLanguage = null;
      resumeAt = null;
      if (!holdsPause) { holdsPause = true; deps.setCatalogPaused(true); }
      if (src.kind === 'live') {
        saved = undefined;
        liveFormats = liveAttempts();
        video.src = deps.urlFor(src, liveFormats.shift());
      } else {
        saved = src.restart ? undefined : await deps.watch.get(src.kind === 'movie' ? progressKey('movie', src.movieId) : progressKey('episode', src.episodeId));
        if (my !== generation) return; // stopped while waiting
        video.src = deps.urlFor(src);
        saveTimer = setInterval(() => { void saveNow(); }, deps.saveIntervalMs ?? 10000);
      }
    },
    pause() { video.pause(); },
    resume() { const p = video.play(); if (p && p.catch) p.catch(() => undefined); },
    seekBy(seconds) {
      // Repeated presses move a pending target (shown right away); one real seek once they stop.
      const d = video.duration;
      const max = isFinite(d) && d > 0 ? d - 1 : Infinity;
      const base = pendingSeek ?? video.currentTime;
      pendingSeek = Math.max(0, Math.min(max, base + seconds));
      setTime({ position: pendingSeek, duration: d });
      if (seekTimer) clearTimeout(seekTimer);
      seekTimer = setTimeout(() => {
        seekTimer = null;
        if (pendingSeek !== null) video.currentTime = pendingSeek;
        pendingSeek = null;
      }, SEEK_DEBOUNCE_MS);
    },
    stop,
    dispose() { clearTimer(); Object.keys(on).forEach((k) => video.removeEventListener(k, on[k])); },
  };
}
