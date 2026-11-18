import { describe, expect, it } from 'vitest';
import { createRouter } from '../../src/nav/router';

describe('router', () => {
  it('back stack', () => {
    const r = createRouter({ name: 'home' });
    r.push({ name: 'search' });
    r.push({ name: 'series', seriesId: 5 });
    expect(r.back()).toBe('popped');
    expect(r.current()).toEqual({ name: 'search' });
  });

  it('replace swaps the current screen', () => {
    const r = createRouter({ name: 'login' });
    r.replace({ name: 'home' });
    expect(r.current()).toEqual({ name: 'home' });
    expect(r.back()).toBe('exit-armed');
  });

  it('double back exits at root', () => {
    let t = 0;
    const r = createRouter({ name: 'home' }, () => t);
    expect(r.back()).toBe('exit-armed');
    t = 1500;
    expect(r.back()).toBe('exit');
  });

  it('exit arming expires after 2 s', () => {
    let t = 0;
    const r = createRouter({ name: 'home' }, () => t);
    r.back();
    t = 2500;
    expect(r.back()).toBe('exit-armed');
  });

  it('navigating resets the exit arming', () => {
    let t = 0;
    const r = createRouter({ name: 'home' }, () => t);
    r.back();
    r.push({ name: 'search' });
    r.back();
    t = 100;
    expect(r.back()).toBe('exit-armed');
  });

  it('each stack entry keeps its own memo across navigation', () => {
    const r = createRouter({ name: 'home' });
    r.memo().focus = 'row 12';
    r.push({ name: 'search' });
    expect(r.memo().focus).toBeUndefined();
    r.memo().query = 'harry';
    r.push({ name: 'movie', workKey: 't1' });
    r.back();
    expect(r.memo().query).toBe('harry');
    r.back();
    expect(r.memo().focus).toBe('row 12');
  });

  it('reset leaves a single entry', () => {
    const r = createRouter({ name: 'home' });
    r.push({ name: 'login' });
    r.reset({ name: 'home' });
    expect(r.current()).toEqual({ name: 'home' });
    expect(r.back()).toBe('exit-armed');
  });
});
