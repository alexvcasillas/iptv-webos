import { afterEach, describe, expect, it } from 'vitest';
import { fakeApp, flush, mount, press } from './harness';
import { Player } from '../../src/ui/screens/Player';
import { Live } from '../../src/ui/screens/Live';
import { Home } from '../../src/ui/screens/Home';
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
