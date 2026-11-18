import { createSignal, type Accessor } from 'solid-js';
import type { PlaySource } from '../player/types';

export type Route =
  | { name: 'login' }
  | { name: 'home' }
  | { name: 'search' }
  | { name: 'category'; kind: 'movie' | 'series'; categoryId: string }
  | { name: 'movie'; workKey: string }
  | { name: 'series'; seriesId: number }
  | { name: 'player'; source: PlaySource }
  | { name: 'live'; channelId?: number };

export interface Router {
  current: Accessor<Route>;
  push(r: Route): void;
  replace(r: Route): void;
  /** Replace the whole stack with one route (e.g. after logging in). */
  reset(r: Route): void;
  back(): 'popped' | 'exit-armed' | 'exit';
  /** Scratch state of the current stack entry (focus, typed query…), kept while it stays in the stack. */
  memo(): Record<string, unknown>;
}

interface Entry { route: Route; memo: Record<string, unknown> }

const EXIT_WINDOW_MS = 2000;

export function createRouter(initial: Route, now: () => number = Date.now): Router {
  const entry = (route: Route): Entry => ({ route, memo: {} });
  const [stack, setStack] = createSignal<Entry[]>([entry(initial)]);
  let armedAt: number | null = null;
  const top = () => stack()[stack().length - 1];

  return {
    current: () => top().route,
    memo: () => top().memo,
    push(r) { armedAt = null; setStack([...stack(), entry(r)]); },
    replace(r) { armedAt = null; setStack([...stack().slice(0, -1), entry(r)]); },
    reset(r) { armedAt = null; setStack([entry(r)]); },
    back() {
      const s = stack();
      if (s.length > 1) { armedAt = null; setStack(s.slice(0, -1)); return 'popped'; }
      const t = now();
      if (armedAt !== null && t - armedAt <= EXIT_WINDOW_MS) return 'exit';
      armedAt = t;
      return 'exit-armed';
    },
  };
}
