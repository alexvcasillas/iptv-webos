import { createSignal, type JSX } from 'solid-js';
import { render } from 'solid-js/web';
import { vi } from 'vitest';
import { AppContext, type AppCtx } from '../../src/ui/context';
import { dispatchKey } from '../../src/ui/keys';
import type { Catalog } from '../../src/catalog/model';
import { groupWorks } from '../../src/catalog/versions';
import type { Route } from '../../src/nav/router';

// jsdom has no media playback: give <video> inert methods.
for (const m of ['play', 'pause', 'load'] as const) {
  Object.defineProperty(HTMLMediaElement.prototype, m, { configurable: true, value: m === 'play' ? () => Promise.resolve() : () => undefined });
}

export function fakeApp(catalog: Catalog | null, opts: { status?: 'idle' | 'offline' | 'auth-error'; memo?: Record<string, unknown>; seriesInfo?: unknown } = {}) {
  const [cat, setCatalog] = createSignal(catalog);
  const memo = opts.memo ?? {};
  const router = { current: () => ({ name: 'home' }) as Route, push: vi.fn(), replace: vi.fn(), reset: vi.fn(), back: vi.fn(() => 'popped' as const), memo: () => memo };
  const client = {
    movieUrl: (id: number, ext: string) => `movie/${id}.${ext}`,
    episodeUrl: (id: number, ext: string) => `series/${id}.${ext}`,
    liveUrl: (id: number, fmt: string) => `live/${id}.${fmt}`,
    seriesInfo: async () => (opts.seriesInfo ?? {}), vodInfo: async () => ({}),
  };
  const ctx = {
    router,
    sync: { catalog: cat, status: () => opts.status ?? 'idle', start: async () => undefined, refresh: vi.fn(async () => undefined), setPaused: vi.fn() },
    client: () => client,
    works: () => (cat() ? groupWorks(cat()!.movies) : []),
    workByKey: (k: string) => (cat() ? groupWorks(cat()!.movies).find((w) => w.key === k) : undefined),
    searchIndex: () => null,
    toast: vi.fn(),
    login: vi.fn(),
  } as unknown as AppCtx;
  return { ctx, router, memo, setCatalog };
}

export function mount(ctx: AppCtx, ui: () => JSX.Element) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const dispose = render(() => <AppContext.Provider value={ctx}>{ui()}</AppContext.Provider>, el);
  return { el, dispose: () => { dispose(); el.remove(); } };
}

export function press(keyCode: number) {
  dispatchKey(new KeyboardEvent('keydown', { keyCode }));
}

export const flush = () => new Promise((r) => setTimeout(r, 0));
