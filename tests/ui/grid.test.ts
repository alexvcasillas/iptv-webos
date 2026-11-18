import { describe, expect, it } from 'vitest';
import { gridMetrics } from '../../src/ui/grid';

describe('gridMetrics', () => {
  it('fits N columns plus the focus ring and scale inside the width', () => {
    const m = gridMetrics({ width: 1056, cols: 5, gap: 28, ratio: 1.5 });
    const focusGrowth = m.cellW * 0.03 + 6; // scale(1.06) grows 3% per side, plus the 6 px ring
    expect(m.pad).toBeGreaterThanOrEqual(Math.ceil(focusGrowth));
    expect(m.pad + m.cols * m.cellW + (m.cols - 1) * m.gap + m.pad).toBeLessThanOrEqual(1056);
    expect(m.cellH).toBe(Math.round(m.cellW * 1.5));
  });
  it('step is cell width plus gap', () => {
    const m = gridMetrics({ width: 1056, cols: 5, gap: 28, ratio: 1.5 });
    expect(m.step).toBe(m.cellW + 28);
  });
});
