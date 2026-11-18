import { describe, expect, it } from 'vitest';
import { defaultEpisode, episodeTitle, formatClock, resumeVersion, seasonsOf } from '../../src/ui/detail-data';
import type { Movie, Work } from '../../src/catalog/model';
import type { Progress } from '../../src/state/watch';
import type { EpisodeRef } from '../../src/player/policy';

const mv = (id: number, quality: Movie['quality']): Movie => ({ kind: 'movie', id, name: 'X', title: 'X', year: 2000, key: 'x', poster: null, categoryId: '1', tmdbId: 1, ext: 'mkv', added: 0, rating: null, quality });
const work: Work = { key: 't1', best: mv(1, '4k'), versions: [mv(1, '4k'), mv(2, 'hd'), mv(3, 'latino')] };
const p = (id: number, updatedAt: number, finished = false): Progress => ({ key: `movie:${id}`, kind: 'movie', id, ext: 'mkv', position: 600, duration: 6000, finished, updatedAt });

describe('resumeVersion', () => {
  it('defaults to the best version without progress', () => {
    expect(resumeVersion(work, [])).toEqual({ version: work.versions[0], progress: undefined });
  });
  it('picks the version with the most recent unfinished progress', () => {
    const r = resumeVersion(work, [p(1, 10), p(2, 20)]);
    expect(r.version.id).toBe(2);
    expect(r.progress?.updatedAt).toBe(20);
  });
  it('ignores finished progress', () => {
    expect(resumeVersion(work, [p(2, 20, true)]).progress).toBeUndefined();
  });
});

describe('formatClock', () => {
  it('formats h:mm:ss and m:ss', () => {
    expect(formatClock(6850)).toBe('1:54:10');
    expect(formatClock(75)).toBe('1:15');
    expect(formatClock(0)).toBe('0:00');
  });
});

const ep = (id: number, season: number, episode: number): EpisodeRef => ({ id, ext: 'mkv', season, episode, title: `E${episode}` });
const eps = [ep(1, 1, 1), ep(2, 1, 2), ep(3, 2, 1)];
const prog = (id: number, finished: boolean): Progress => ({ key: `episode:${id}`, kind: 'episode', id, ext: 'mkv', seriesId: 9, position: 10, duration: 3000, finished, updatedAt: 1 });

describe('episodes', () => {
  it('seasonsOf lists season numbers in order', () => {
    expect(seasonsOf(eps)).toEqual([1, 2]);
  });
  it('defaultEpisode: first episode without history', () => {
    expect(defaultEpisode(eps, undefined)).toEqual(eps[0]);
  });
  it('defaultEpisode: the last watched one if unfinished', () => {
    expect(defaultEpisode(eps, prog(2, false))).toEqual(eps[1]);
  });
  it('defaultEpisode: the next one if finished, crossing seasons', () => {
    expect(defaultEpisode(eps, prog(2, true))).toEqual(eps[2]);
  });
  it('defaultEpisode: stays on the last episode when the series is done', () => {
    expect(defaultEpisode(eps, prog(3, true))).toEqual(eps[2]);
  });
});

describe('episodeTitle', () => {
  it('drops the series name and SxxEyy prefix', () => {
    expect(episodeTitle('Harry Potter: Los magos de la repostería (2024) S01E01 - Andén 9 y 3/4', 1)).toBe('Andén 9 y 3/4');
    expect(episodeTitle('Vinagre de manzana - S01E02', 2)).toBe('Episodio 2');
    expect(episodeTitle('Serie S02 E10 - Final', 10)).toBe('Final');
  });
  it('keeps titles without a prefix and falls back to the number', () => {
    expect(episodeTitle('El primer vídeo', 1)).toBe('El primer vídeo');
    expect(episodeTitle('', 3)).toBe('Episodio 3');
  });
});
