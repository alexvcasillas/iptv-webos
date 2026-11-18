import { describe, expect, it } from 'vitest';
import { liveAttempts, pickAudioTrack, startPosition } from '../../src/player/policy';
import type { Progress } from '../../src/state/watch';

const saved = (position: number, duration: number, finished = false): Progress => ({ key: 'movie:1', kind: 'movie', id: 1, ext: 'mkv', position, duration, finished, updatedAt: 0 });

describe('startPosition', () => {
  it('is 0 without saved progress', () => expect(startPosition(undefined)).toBe(0));
  it('resumes unfinished progress', () => expect(startPosition(saved(3000, 6000))).toBe(3000));
  it('restarts finished items', () => expect(startPosition(saved(5980, 6000, true))).toBe(0));
  it('restarts when the saved position is past the real duration', () => expect(startPosition(saved(7000, 8000), 6000)).toBe(0));
  it('restarts when the real duration makes it finished', () => expect(startPosition(saved(5000, 8000), 5010)).toBe(0));
  it('keeps the position when the real duration still leaves room', () => expect(startPosition(saved(3000, 6000), 6000)).toBe(3000));
});

describe('pickAudioTrack', () => {
  const t = (language: string, enabled = false) => ({ language, enabled });
  it('prefers es', () => expect(pickAudioTrack([t('en', true), t('es')])).toBe(1));
  it('leaves it when es is already enabled', () => expect(pickAudioTrack([t('es', true), t('en')])).toBeNull());
  it('leaves it when there is no es', () => expect(pickAudioTrack([t('en', true), t('und')])).toBeNull());
  it('matches spa / es-ES too', () => expect(pickAudioTrack([t('en', true), t('spa')])).toBe(1));
});

describe('liveAttempts', () => {
  it('tries m3u8 then ts', () => expect(liveAttempts()).toEqual(['m3u8', 'ts']));
});
