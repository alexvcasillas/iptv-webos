import { describe, expect, it } from 'vitest';
import { createEffect, createRoot } from 'solid-js';
import { createFocusModel } from '../../src/nav/focus';

describe('focus model', () => {
  it('starts at the first item', () => {
    expect(createFocusModel([{ id: 'a', length: 3 }]).pos()).toEqual({ row: 0, col: 0 });
  });

  it('moves right and stops at the edge', () => {
    const f = createFocusModel([{ id: 'a', length: 2 }]);
    expect(f.move('right')).toBe(true);
    expect(f.pos().col).toBe(1);
    expect(f.move('right')).toBe(false);
    expect(f.pos().col).toBe(1);
  });

  it('edges return false', () => {
    const f = createFocusModel([{ id: 'a', length: 3 }, { id: 'b', length: 3 }]);
    expect(f.move('left')).toBe(false);
    expect(f.move('up')).toBe(false);
    f.move('down');
    expect(f.move('down')).toBe(false);
    expect(f.pos()).toEqual({ row: 1, col: 0 });
  });

  it('rows remember their column', () => {
    const f = createFocusModel([{ id: 'a', length: 10 }, { id: 'b', length: 10 }]);
    for (let i = 0; i < 4; i++) f.move('right');
    f.move('down');
    f.move('right');
    f.move('up');
    expect(f.pos()).toEqual({ row: 0, col: 4 });
    f.move('down');
    expect(f.pos()).toEqual({ row: 1, col: 5 });
  });

  it('down clamps column to shorter row', () => {
    const f = createFocusModel([{ id: 'a', length: 10 }, { id: 'b', length: 3 }]);
    for (let i = 0; i < 7; i++) f.move('right');
    f.move('down');
    expect(f.pos()).toEqual({ row: 1, col: 2 });
  });

  it('skips empty rows', () => {
    const f = createFocusModel([{ id: 'a', length: 3 }, { id: 'empty', length: 0 }, { id: 'c', length: 3 }]);
    f.move('down');
    expect(f.pos().row).toBe(2);
    f.move('up');
    expect(f.pos().row).toBe(0);
  });

  it('grid moves within rows of N', () => {
    const f = createFocusModel([{ id: 'top', length: 1 }, { id: 'g', length: 14, columns: 6 }, { id: 'bottom', length: 2 }]);
    f.move('down');
    expect(f.pos()).toEqual({ row: 1, col: 0 });
    for (let i = 0; i < 7; i++) f.move('right');
    expect(f.pos().col).toBe(7);
    f.move('up');
    expect(f.pos()).toEqual({ row: 1, col: 1 });
    f.move('up');
    expect(f.pos().row).toBe(0);
  });

  it('right at the end of a grid line moves to the next line', () => {
    const f = createFocusModel([{ id: 'g', length: 14, columns: 6 }]);
    for (let i = 0; i < 6; i++) f.move('right');
    expect(f.pos().col).toBe(6);
  });

  it('down from the last grid line leaves the grid; down into a partial last line clamps', () => {
    const f = createFocusModel([{ id: 'g', length: 8, columns: 6 }, { id: 'after', length: 3 }]);
    for (let i = 0; i < 5; i++) f.move('right');
    f.move('down');
    expect(f.pos()).toEqual({ row: 0, col: 7 });
    f.move('down');
    expect(f.pos().row).toBe(1);
  });

  it('setRows keeps focus on the same row id when lengths change', () => {
    const f = createFocusModel([{ id: 'a', length: 3 }, { id: 'b', length: 10 }]);
    f.move('down');
    for (let i = 0; i < 8; i++) f.move('right');
    f.setRows([{ id: 'new', length: 2 }, { id: 'a', length: 3 }, { id: 'b', length: 5 }]);
    expect(f.pos()).toEqual({ row: 2, col: 4 });
  });

  it('setRows falls back when the focused row disappears', () => {
    const f = createFocusModel([{ id: 'a', length: 3 }, { id: 'b', length: 3 }]);
    f.move('down');
    f.setRows([{ id: 'a', length: 3 }]);
    expect(f.pos()).toEqual({ row: 0, col: 0 });
  });

  it('focusRow jumps to a row by id', () => {
    const f = createFocusModel([{ id: 'a', length: 3 }, { id: 'b', length: 3 }]);
    f.focusRow('b', 2);
    expect(f.pos()).toEqual({ row: 1, col: 2 });
  });

  it('colOf reports the current or remembered column of a row', () => {
    const f = createFocusModel([{ id: 'a', length: 10 }, { id: 'b', length: 10 }]);
    f.move('right'); f.move('right');
    expect(f.colOf('a')).toBe(2);
    f.move('down');
    expect(f.colOf('a')).toBe(2);
    expect(f.colOf('b')).toBe(2);
    expect(f.colOf('zzz')).toBe(0);
  });

  it('save and restore bring back the row, column and remembered columns', () => {
    const rows = [{ id: 'a', length: 10 }, { id: 'b', length: 10 }, { id: 'c', length: 10 }];
    const f = createFocusModel(rows);
    f.move('right'); f.move('right'); f.move('right');
    f.move('down'); f.move('down'); f.move('right');
    const saved = f.save();
    const g = createFocusModel(rows);
    g.restore(saved);
    expect(g.pos()).toEqual({ row: 2, col: 4 });
    expect(g.colOf('a')).toBe(3);
  });

  it('restore by row id survives rows being reordered or missing', () => {
    const f = createFocusModel([{ id: 'a', length: 3 }, { id: 'b', length: 5 }]);
    f.move('down'); f.move('right');
    const saved = f.save();
    const g = createFocusModel([{ id: 'new', length: 2 }, { id: 'b', length: 5 }]);
    g.restore(saved);
    expect(g.pos()).toEqual({ row: 1, col: 1 });
    const h = createFocusModel([{ id: 'x', length: 2 }]);
    h.restore(saved);
    expect(h.pos()).toEqual({ row: 0, col: 0 });
  });

  it('an effect calling setRows does not re-run on focus moves', () => {
    let runs = 0;
    const f = createRoot(() => {
      const model = createFocusModel([]);
      createEffect(() => { runs++; model.setRows([{ id: 'a', length: 5 }]); });
      return model;
    });
    expect(runs).toBe(1);
    f.move('right'); f.move('right');
    expect(f.pos().col).toBe(2);
    expect(runs).toBe(1);
  });
});
