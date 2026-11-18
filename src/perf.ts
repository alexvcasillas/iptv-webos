import { createSignal, untrack } from 'solid-js';

const marks: Record<string, number> = {};
const [measures, setMeasures] = createSignal<{ name: string; ms: number }[]>([]);

export const perf = {
  mark(name: string) { marks[name] = performance.now(); },
  record(name: string, ms: number) {
    // untrack: callers may record from inside memos, which must not start depending on the measures.
    setMeasures([{ name, ms: Math.round(ms) }, ...untrack(measures).filter((m) => m.name !== name)].slice(0, 12));
    try { console.info(`[perf] ${name}: ${Math.round(ms)} ms`); } catch { /* ignore */ }
  },
  measure(name: string, from: string): number {
    const start = marks[from];
    const ms = start === undefined ? -1 : performance.now() - start;
    if (ms >= 0) perf.record(name, ms);
    return ms;
  },
  measures,
};

// Readable from the remote debugger (scripts/tv-cdp.mjs).
(globalThis as unknown as { __iptvPerf?: typeof perf }).__iptvPerf = perf;
