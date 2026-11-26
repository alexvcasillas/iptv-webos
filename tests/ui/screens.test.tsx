import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeApp, flush, mount, press } from './harness';
import { Player } from '../../src/ui/screens/Player';
import { Live } from '../../src/ui/screens/Live';
import { Home } from '../../src/ui/screens/Home';
import { Category } from '../../src/ui/screens/Category';
import { MovieDetail } from '../../src/ui/screens/MovieDetail';
import { Search } from '../../src/ui/screens/Search';
import { favorites } from '../../src/state/favorites';
import { buildSearchIndex } from '../../src/search/search';
import seriesInfo from '../fixtures/series_info.json';
import { normalizeCatalog } from '../../src/catalog/normalize';
import { _resetDb } from '../../src/state/db';
import { KEY } from '../../src/keys';
import { rawLists } from '../catalog/helpers';

let cleanup: (() => void) | null = null;
afterEach(async () => { cleanup?.(); cleanup = null; await _resetDb(); });

describe('Player screen', () => {
  it('Back pressed twice leaves the player only once', async () => {
    const { ctx, router } = fakeApp(normalizeCatalog(rawLists(), 0));
    const m = mount(ctx, () => <Player source={{ kind: 'movie', movieId: 101, ext: 'mkv', workKey: 't671' }} />);
    cleanup = m.dispose;
    await flush();
    press(KEY.BACK);
    press(KEY.BACK);
    await flush(); await flush();
    expect(router.back).toHaveBeenCalledTimes(1);
  });
});

describe('Live screen', () => {
  it('shows "Canal no disponible ahora mismo" when both formats fail', async () => {
    const { ctx } = fakeApp(normalizeCatalog(rawLists(), 0));
    const m = mount(ctx, () => <Live channelId={901} />);
    cleanup = m.dispose;
    await flush();
    const video = m.el.querySelector('video')!;
    expect(video.getAttribute('src') ?? video.src).toContain('live/901.m3u8');
    video.dispatchEvent(new Event('error'));
    video.dispatchEvent(new Event('error'));
    await flush();
    expect(m.el.textContent).toContain('Canal no disponible ahora mismo');
  });
});

describe('Home screen', () => {
  it('Back returns to the row and poster you left', async () => {
    localStorage.clear();
    const catalog = normalizeCatalog(rawLists(), 0);
    const { ctx, memo } = fakeApp(catalog);
    let m = mount(ctx, () => <Home />);
    await flush();
    press(KEY.DOWN); press(KEY.DOWN); press(KEY.RIGHT);
    await flush();
    const before = m.el.querySelector('.focused')?.innerHTML;
    m.dispose();
    m = mount(fakeApp(catalog, { memo }).ctx, () => <Home />);
    cleanup = m.dispose;
    await flush();
    expect(m.el.querySelector('.focused')?.innerHTML).toBe(before);
  });

  it('cold cache and offline: blocking message, OK retries', async () => {
    localStorage.clear();
    const { ctx } = fakeApp(null, { status: 'offline' });
    const m = mount(ctx, () => <Home />);
    cleanup = m.dispose;
    await flush();
    expect(m.el.textContent).toContain('No se puede conectar con el servidor');
    press(KEY.OK);
    expect(ctx.sync.refresh).toHaveBeenCalled();
  });

  it('cold cache and auth error: OK opens the login screen', async () => {
    localStorage.clear();
    const { ctx, router } = fakeApp(null, { status: 'auth-error' });
    const m = mount(ctx, () => <Home />);
    cleanup = m.dispose;
    await flush();
    press(KEY.OK);
    expect(router.push).toHaveBeenCalledWith({ name: 'login' });
  });
});

const episode = (id: number, episode: number) => ({ kind: 'episode' as const, episodeId: id, ext: 'mkv', seriesId: 501, season: 1, episode });

async function playerWith(source: ReturnType<typeof episode>) {
  const app = fakeApp(normalizeCatalog(rawLists(), 0), { seriesInfo });
  const m = mount(app.ctx, () => <Player source={source} />);
  cleanup = m.dispose;
  await flush(); await flush();
  const video = m.el.querySelector('video')!;
  Object.defineProperty(video, 'duration', { configurable: true, value: 3000 });
  video.dispatchEvent(new Event('loadedmetadata'));
  video.dispatchEvent(new Event('playing'));
  return { ...app, m, video };
}

describe('Player remote keys', () => {
  it('PAUSE only pauses and PLAY only plays', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
    const { video } = await playerWith(episode(7001, 1));
    play.mockClear(); pause.mockClear();
    press(KEY.PAUSE);
    expect(pause).toHaveBeenCalledTimes(1);
    video.dispatchEvent(new Event('pause'));
    press(KEY.PAUSE);
    expect(play).not.toHaveBeenCalled();
    press(KEY.PLAY);
    expect(play).toHaveBeenCalledTimes(1);
    play.mockRestore(); pause.mockRestore();
  });

  it('in the last minute OK pauses; Down starts the next one', async () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
    const { video, router, m } = await playerWith(episode(7001, 1));
    Object.defineProperty(video, 'currentTime', { configurable: true, writable: true, value: 2970 });
    video.dispatchEvent(new Event('timeupdate'));
    await flush();
    expect(m.el.textContent).toContain('A CONTINUACIÓN');
    pause.mockClear();
    press(KEY.OK);
    expect(router.replace).not.toHaveBeenCalled();
    expect(pause).toHaveBeenCalled();
    press(KEY.DOWN);
    expect(router.replace).toHaveBeenCalledWith({ name: 'player', source: expect.objectContaining({ episodeId: 7002 }) });
    pause.mockRestore();
  });

  it('the auto-advance countdown stops when playback resumes after the end', async () => {
    const { video, router, m } = await playerWith(episode(7001, 1));
    vi.useFakeTimers();
    try {
      video.dispatchEvent(new Event('ended'));
      await vi.advanceTimersByTimeAsync(0);
      expect(m.el.textContent).toContain('Empieza en');
      video.dispatchEvent(new Event('playing')); // viewer seeked back
      await vi.advanceTimersByTimeAsync(12000);
      expect(m.el.textContent).not.toContain('Empieza en');
      expect(router.replace).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
});

describe('Category screen', () => {
  it('an empty category says so instead of loading forever', async () => {
    const catalog = normalizeCatalog(rawLists(), 0);
    catalog.categories.push({ id: 'empty', name: 'VACÍA', kind: 'movie' });
    const m = mount(fakeApp(catalog).ctx, () => <Category kind="movie" categoryId="empty" />);
    cleanup = m.dispose;
    await flush();
    expect(m.el.textContent).toContain('No hay títulos en esta categoría');
  });
});

describe('Live screen, opened before the catalog loads', () => {
  it('starts the requested channel once the catalog arrives', async () => {
    const { ctx, setCatalog } = fakeApp(null);
    const m = mount(ctx, () => <Live channelId={901} />);
    cleanup = m.dispose;
    await flush();
    setCatalog(normalizeCatalog(rawLists(), 0));
    await flush();
    expect(m.el.querySelector('video')!.getAttribute('src') ?? '').toContain('live/901.m3u8');
  });
});

describe('Movie detail favorites', () => {
  it('the star saves the film as a work, not as one version', async () => {
    await favorites.load();
    const m = mount(fakeApp(normalizeCatalog(rawLists(), 0)).ctx, () => <MovieDetail workKey="t671" />);
    cleanup = m.dispose;
    await flush(); await flush();
    press(KEY.RIGHT); // Reproducir → ★
    press(KEY.OK);
    await flush();
    expect(favorites.list()).toEqual(['work:t671']);
  });
});

describe('Search results grid', () => {
  it('the right-most column, focused and scaled, fits inside the results area', async () => {
    const catalog = normalizeCatalog(rawLists(), 0);
    const app = fakeApp(catalog);
    (app.ctx as { searchIndex: () => unknown }).searchIndex = () => buildSearchIndex(catalog);
    const m = mount(app.ctx, () => <Search />);
    cleanup = m.dispose;
    await flush();
    press(KEY.OK); // types "a": plenty of results
    await new Promise((r) => setTimeout(r, 150)); // the search runs just after the key press
    const cells = Array.from(m.el.querySelectorAll<HTMLElement>('[data-cell]'));
    expect(cells.length).toBeGreaterThanOrEqual(5);
    const area = 1920 - 96 * 2 - 600 - 72; // results column width
    const right = Math.max(...cells.map((c) => parseFloat(c.style.left) + parseFloat(c.style.width) * 1.03 + 6));
    const offset = parseFloat(m.el.querySelector<HTMLElement>('[data-grid]')!.style.left);
    expect(offset + right).toBeLessThanOrEqual(area);
  });
});

describe('Search typing stays responsive', () => {
  function searchApp() {
    const catalog = normalizeCatalog(rawLists(), 0);
    const app = fakeApp(catalog);
    const ix = buildSearchIndex(catalog);
    (app.ctx as { searchIndex: () => unknown }).searchIndex = () => ix;
    return app;
  }

  it('results that stay in the list keep their DOM (no rebuild per letter)', async () => {
    const m = mount(searchApp().ctx, () => <Search />);
    cleanup = m.dispose;
    await flush();
    press(KEY.DOWN); press(KEY.OK); // "h"
    await new Promise((r) => setTimeout(r, 300));
    const before = Array.from(m.el.querySelectorAll('[data-cell]'));
    expect(before.length).toBeGreaterThan(0);
    press(KEY.UP); press(KEY.OK); // "ha"
    await new Promise((r) => setTimeout(r, 300));
    const after = Array.from(m.el.querySelectorAll('[data-cell]'));
    const kept = after.filter((el) => before.includes(el));
    expect(kept.length).toBe(after.length);
  });

  it('a letter press returns at once; the keyboard focus moves before results update', async () => {
    const m = mount(searchApp().ctx, () => <Search />);
    cleanup = m.dispose;
    await flush();
    press(KEY.OK); // "a"
    expect(m.el.textContent).toContain('a');
    expect(m.el.querySelectorAll('[data-cell]').length).toBe(0); // results not built inside the key press
    press(KEY.RIGHT);
    expect(m.el.querySelector('.btn.focused')?.textContent).toBe('b');
    await new Promise((r) => setTimeout(r, 300));
    expect(m.el.querySelectorAll('[data-cell]').length).toBeGreaterThan(0);
  });
});

describe('Search renders only what is visible', () => {
  it('builds at most three lines of result cards, more as focus moves down', async () => {
    const catalog = normalizeCatalog(rawLists(), 0);
    const many = Array.from({ length: 40 }, (_, i) => ({ ...catalog.movies[7], id: 9000 + i, tmdbId: 90000 + i, title: `Aaa ${i}`, key: `aaa ${i}`, year: 2000 + i }));
    const big = { ...catalog, movies: [...catalog.movies, ...many] };
    const app = fakeApp(big);
    const ix = buildSearchIndex(big);
    (app.ctx as { searchIndex: () => unknown }).searchIndex = () => ix;
    const m = mount(app.ctx, () => <Search />);
    cleanup = m.dispose;
    await flush();
    press(KEY.OK); // "a"
    await new Promise((r) => setTimeout(r, 150));
    expect(m.el.textContent).toContain('40 resultados');
    expect(m.el.querySelectorAll('[data-cell]').length).toBeLessThanOrEqual(15);
  });
});
