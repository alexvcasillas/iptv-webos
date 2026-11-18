import { describe, expect, it } from 'vitest';
import { createMemo, createRoot, createSignal } from 'solid-js';
import { perf } from '../src/perf';

describe('perf', () => {
  it('record inside a memo does not make the memo depend on the measures', () => {
    let runs = 0;
    createRoot(() => {
      const [n, setN] = createSignal(0);
      const m = createMemo(() => { runs++; perf.record('x', n()); return n(); });
      m();
      perf.record('other', 1);
      m();
      setN(1);
      m();
    });
    expect(runs).toBe(2);
  });

  it('keeps the latest value per name, newest first', () => {
    perf.record('a', 1);
    perf.record('b', 2);
    perf.record('a', 3);
    expect(perf.measures().slice(0, 2)).toEqual([{ name: 'a', ms: 3 }, { name: 'b', ms: 2 }]);
  });
});
