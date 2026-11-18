import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlayerController } from '../../src/player/controller';
import type { Progress } from '../../src/state/watch';
import type { PlaySource } from '../../src/player/types';

class FakeVideo extends EventTarget {
  src = '';
  currentTime = 0;
  duration = NaN;
  paused = true;
  error: { code: number } | null = null;
  audioTracks: { length: number; [i: number]: { language: string; enabled: boolean; label: string; id: string } } = { length: 0 };
  timeAtPlay: number | null = null;
  play() { this.timeAtPlay = this.currentTime; this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  load() {}
  removeAttribute(n: string) { if (n === 'src') this.src = ''; }
  fire(type: string) { this.dispatchEvent(new Event(type)); }
}

const movie: PlaySource = { kind: 'movie', movieId: 5, ext: 'mkv', workKey: 't1' };
const live: PlaySource = { kind: 'live', channelId: 9 };

function setup(savedProgress?: Progress) {
  const video = new FakeVideo();
  const saves: unknown[] = [];
  const paused: boolean[] = [];
  const watch = {
    get: vi.fn(async () => savedProgress),
    save: vi.fn(async (p: unknown) => { saves.push(p); }),
  };
  const ctl = createPlayerController(video as unknown as HTMLVideoElement, {
    urlFor: (src, fmt) => (src.kind === 'live' ? `live/${src.channelId}.${fmt}` : `movie/${(src as { movieId: number }).movieId}.mkv`),
    watch,
    setCatalogPaused: (p) => paused.push(p),
  });
  return { video, ctl, saves, paused, watch };
}

describe('player controller', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sets start position before play', async () => {
    const { video, ctl } = setup({ key: 'movie:5', kind: 'movie', id: 5, ext: 'mkv', position: 1200, duration: 6000, finished: false, updatedAt: 0 });
    await ctl.play(movie);
    expect(video.src).toBe('movie/5.mkv');
    video.duration = 6000;
    video.fire('loadedmetadata');
    expect(video.timeAtPlay).toBe(1200);
  });

  it('enables spanish on loadedmetadata', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    video.audioTracks = { length: 2, 0: { id: '1', label: '', language: 'en', enabled: true }, 1: { id: '2', label: '', language: 'es', enabled: false } };
    video.duration = 6000;
    video.fire('loadedmetadata');
    expect(video.audioTracks[1].enabled).toBe(true);
    expect(ctl.audioTracks().map((t) => t.language)).toEqual(['en', 'es']);
  });

  it('selectAudio switches tracks', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    video.audioTracks = { length: 2, 0: { id: '1', label: '', language: 'es', enabled: true }, 1: { id: '2', label: '', language: 'en', enabled: false } };
    video.fire('loadedmetadata');
    ctl.selectAudio(1);
    expect(video.audioTracks[1].enabled).toBe(true);
  });

  it('saves progress every 10 s and on stop', async () => {
    const { video, ctl, saves } = setup();
    await ctl.play(movie);
    video.duration = 6000;
    video.fire('loadedmetadata');
    video.currentTime = 100;
    await vi.advanceTimersByTimeAsync(25000);
    expect(saves).toHaveLength(2);
    await ctl.stop();
    expect(saves).toHaveLength(3);
    expect(saves[2]).toMatchObject({ key: 'movie:5', kind: 'movie', id: 5, ext: 'mkv', position: 100, duration: 6000 });
  });

  it('does not save before metadata is known', async () => {
    const { ctl, saves } = setup();
    await ctl.play(movie);
    await ctl.stop();
    expect(saves).toHaveLength(0);
  });

  it('live falls back to ts once', async () => {
    const { video, ctl } = setup();
    await ctl.play(live);
    expect(video.src).toBe('live/9.m3u8');
    video.error = { code: 4 };
    video.fire('error');
    expect(video.src).toBe('live/9.ts');
    expect(ctl.error()).toBeNull();
    video.fire('error');
    expect(ctl.error()).toBe('live-unavailable');
    expect(ctl.state()).toBe('error');
  });

  it('live is never saved', async () => {
    const { video, ctl, saves } = setup();
    await ctl.play(live);
    video.duration = Infinity;
    video.fire('loadedmetadata');
    await vi.advanceTimersByTimeAsync(25000);
    await ctl.stop();
    expect(saves).toHaveLength(0);
  });

  it('pauses catalog refresh while playing', async () => {
    const { ctl, paused } = setup();
    await ctl.play(movie);
    await ctl.stop();
    expect(paused).toEqual([true, false]);
  });

  it('tracks state from media events', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    expect(ctl.state()).toBe('loading');
    video.fire('playing');
    expect(ctl.state()).toBe('playing');
    video.fire('pause');
    expect(ctl.state()).toBe('paused');
    video.fire('ended');
    expect(ctl.state()).toBe('ended');
  });

  it('seekBy clamps to the media', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    video.duration = 100;
    video.currentTime = 95;
    ctl.seekBy(30);
    await vi.advanceTimersByTimeAsync(500);
    expect(video.currentTime).toBe(99);
    ctl.seekBy(-500);
    await vi.advanceTimersByTimeAsync(500);
    expect(video.currentTime).toBe(0);
  });

  it('debounces repeated seeks into one jump, showing the target meanwhile', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    video.duration = 6000;
    video.fire('loadedmetadata');
    video.currentTime = 100;
    const writes: number[] = [];
    let ct = 100;
    Object.defineProperty(video, 'currentTime', { get: () => ct, set: (v: number) => { writes.push(v); ct = v; }, configurable: true });
    ctl.seekBy(30); ctl.seekBy(30); ctl.seekBy(30);
    expect(ctl.time().position).toBe(190);
    expect(writes).toEqual([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(writes).toEqual([190]);
  });

  it('recovers from a network error mid-playback at the same position', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    video.duration = 6000;
    video.fire('loadedmetadata');
    video.fire('playing');
    video.currentTime = 900;
    video.src = '';
    video.error = { code: 2 };
    video.fire('error');
    expect(ctl.error()).toBeNull();
    expect(video.src).toBe('movie/5.mkv');
    video.error = null;
    video.timeAtPlay = null;
    video.fire('loadedmetadata');
    expect(video.timeAtPlay).toBe(900);
  });

  it('reports a lost connection after two failed recoveries', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    video.duration = 6000;
    video.fire('loadedmetadata');
    video.fire('playing');
    video.error = { code: 2 };
    video.fire('error');
    video.fire('error');
    expect(ctl.error()).toBeNull();
    video.fire('error');
    expect(ctl.error()).toBe('network');
  });

  it('an unsupported file before playing is unplayable right away', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    video.error = { code: 4 };
    video.fire('error');
    expect(ctl.error()).toBe('unplayable');
  });

  it('restart ignores saved progress', async () => {
    const { video, ctl } = setup({ key: 'movie:5', kind: 'movie', id: 5, ext: 'mkv', position: 1200, duration: 6000, finished: false, updatedAt: 0 });
    await ctl.play({ ...movie, restart: true } as PlaySource);
    video.duration = 6000;
    video.fire('loadedmetadata');
    expect(video.timeAtPlay).toBe(0);
  });

  it('stop releases the stream before waiting for the save', async () => {
    const { video, ctl, watch } = setup();
    await ctl.play(movie);
    video.duration = 6000;
    video.fire('loadedmetadata');
    watch.save.mockImplementation(() => new Promise(() => undefined));
    void ctl.stop();
    expect(video.src).toBe('');
  });

  it('stop still finishes when saving progress fails', async () => {
    const { video, ctl, watch, paused } = setup();
    await ctl.play(movie);
    video.duration = 6000;
    video.fire('loadedmetadata');
    watch.save.mockImplementation(async () => { throw new Error('QuotaExceededError'); });
    await expect(ctl.stop()).resolves.toBeUndefined();
    expect(video.src).toBe('');
    expect(paused).toEqual([true, false]);
    expect(ctl.state()).toBe('idle');
  });

  it('a play() overtaken by stop() does nothing when it resumes', async () => {
    const { video, ctl, watch, saves, paused } = setup();
    let release!: (p: undefined) => void;
    watch.get.mockImplementation(() => new Promise((r) => (release = r)));
    const playing = ctl.play(movie);
    await ctl.stop();
    release(undefined);
    await playing;
    expect(video.src).toBe('');
    await vi.advanceTimersByTimeAsync(30000);
    expect(saves).toHaveLength(0);
    expect(paused).toEqual([true, false]);
  });

  it('stop saves the pending seek target, not the old position', async () => {
    const { video, ctl, saves } = setup();
    await ctl.play(movie);
    video.duration = 6000;
    video.fire('loadedmetadata');
    video.currentTime = 100;
    ctl.seekBy(30); ctl.seekBy(30);
    await ctl.stop();
    expect(saves[saves.length - 1]).toMatchObject({ position: 160 });
  });

  it('a recovery reload keeps the audio track the viewer chose', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    const tracks = () => ({ length: 2, 0: { id: '1', label: '', language: 'es', enabled: true }, 1: { id: '2', label: '', language: 'en', enabled: false } });
    video.audioTracks = tracks();
    video.duration = 6000;
    video.fire('loadedmetadata');
    video.fire('playing');
    ctl.selectAudio(1);
    video.currentTime = 900;
    video.error = { code: 2 };
    video.fire('error');
    video.error = null;
    video.audioTracks = tracks(); // the reloaded file starts on its default (Spanish)
    video.fire('loadedmetadata');
    expect(video.audioTracks[1].enabled).toBe(true);
    expect(video.audioTracks[0].enabled).toBe(false);
  });

  it('the recovery budget refills after a minute of smooth playback', async () => {
    const { video, ctl } = setup();
    await ctl.play(movie);
    video.duration = 6000;
    video.fire('loadedmetadata');
    video.fire('playing');
    const blip = () => { video.error = { code: 2 }; video.fire('error'); video.error = null; video.fire('loadedmetadata'); video.fire('playing'); };
    video.currentTime = 100; blip();
    video.currentTime = 200; blip();
    video.currentTime = 400; video.fire('timeupdate'); // well past the last recovery
    video.currentTime = 500; blip();
    expect(ctl.error()).toBeNull();
  });

  it('the end of a series finale is saved as series done', async () => {
    const video = new FakeVideo();
    const saves: unknown[] = [];
    const ctl = createPlayerController(video as unknown as HTMLVideoElement, {
      urlFor: () => 'series/7.mkv',
      watch: { get: async () => undefined, save: async (p) => { saves.push(p); } },
      setCatalogPaused: () => undefined,
      isFinale: () => true,
    });
    await ctl.play({ kind: 'episode', episodeId: 7, ext: 'mkv', seriesId: 50, season: 3, episode: 8 });
    video.duration = 3000;
    video.fire('loadedmetadata');
    video.currentTime = 3000;
    video.fire('ended');
    await vi.waitFor(() => expect(saves[saves.length - 1]).toMatchObject({ key: 'episode:7', seriesDone: true }));
  });
});
