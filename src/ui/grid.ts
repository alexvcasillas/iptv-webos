/**
 * Poster grid sizes that fit a width, leaving room on both sides for the focused poster
 * (scale 1.06 grows 3% per side, plus the 6 px ring) so the outer columns are never clipped.
 */
export function gridMetrics(o: { width: number; cols: number; gap: number; ratio: number }) {
  const growth = (cellW: number) => Math.ceil(cellW * 0.03 + 6);
  let pad = 12;
  let cellW = 0;
  for (let i = 0; i < 3; i++) {
    cellW = Math.floor((o.width - 2 * pad - (o.cols - 1) * o.gap) / o.cols);
    pad = Math.max(pad, growth(cellW));
  }
  return { cols: o.cols, gap: o.gap, pad, cellW, cellH: Math.round(cellW * o.ratio), step: cellW + o.gap };
}
