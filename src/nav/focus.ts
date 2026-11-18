import { createSignal, untrack, type Accessor } from 'solid-js';

export interface RowSpec { id: string; length: number; columns?: number }
export type Dir = 'up' | 'down' | 'left' | 'right';

export interface FocusModel {
  pos: Accessor<{ row: number; col: number }>;
  move(dir: Dir): boolean;
  setRows(rows: RowSpec[]): void;
  focusRow(id: string, col?: number): void;
  /** Column of a row: live for the focused row, remembered for the others (reactive via pos). */
  colOf(id: string): number;
  save(): FocusState;
  /** Restore by row id; rows that no longer exist are ignored. */
  restore(s: FocusState): void;
}

export interface FocusState { rowId: string | null; col: number; memory: [string, number][] }

/**
 * Row/column focus for TV screens. A row is a horizontal list; a row with `columns` is a grid
 * (col = item index). Rows remember the column they were left at.
 */
export function createFocusModel(initial: RowSpec[]): FocusModel {
  let rows = initial;
  const memory = new Map<string, number>();
  const firstRow = Math.max(0, rows.findIndex((r) => r.length > 0));
  const [pos, setPos] = createSignal({ row: firstRow, col: 0 }, { equals: (a, b) => a.row === b.row && a.col === b.col });

  const clamp = (col: number, r: RowSpec) => Math.max(0, Math.min(col, r.length - 1));

  function enter(row: number, fromCol: number) {
    const r = rows[row];
    const remembered = memory.get(r.id);
    setPos({ row, col: clamp(remembered !== undefined ? remembered : fromCol, r) });
  }

  function leave(step: 1 | -1): boolean {
    const { row, col } = pos();
    for (let i = row + step; i >= 0 && i < rows.length; i += step) {
      if (rows[i].length > 0) {
        memory.set(rows[row].id, col);
        const cur = rows[row];
        enter(i, cur.columns ? col % cur.columns : col);
        return true;
      }
    }
    return false;
  }

  return {
    pos,
    move(dir) {
      const { row, col } = pos();
      const r = rows[row];
      if (!r || r.length === 0) return false;
      if (dir === 'left') { if (col === 0) return false; setPos({ row, col: col - 1 }); return true; }
      if (dir === 'right') { if (col >= r.length - 1) return false; setPos({ row, col: col + 1 }); return true; }
      if (r.columns) {
        const line = Math.floor(col / r.columns);
        const lastLine = Math.floor((r.length - 1) / r.columns);
        if (dir === 'down' && line < lastLine) { setPos({ row, col: Math.min(col + r.columns, r.length - 1) }); return true; }
        if (dir === 'up' && line > 0) { setPos({ row, col: col - r.columns }); return true; }
      }
      return leave(dir === 'down' ? 1 : -1);
    },
    setRows(next) {
      const { row, col } = untrack(pos); // callers run this in effects; don't subscribe them to focus moves
      const id = rows[row]?.id;
      rows = next;
      const idx = next.findIndex((r) => r.id === id);
      if (idx >= 0) { setPos({ row: idx, col: clamp(col, next[idx]) }); return; }
      const fallback = Math.max(0, Math.min(row, next.length - 1));
      if (next[fallback]) setPos({ row: fallback, col: clamp(memory.get(next[fallback].id) ?? 0, next[fallback]) });
    },
    save() {
      const { row, col } = pos();
      const mem: [string, number][] = [];
      memory.forEach((v, k) => mem.push([k, v]));
      return { rowId: rows[row]?.id ?? null, col, memory: mem };
    },
    restore(s) {
      memory.clear();
      s.memory.forEach(([k, v]) => memory.set(k, v));
      const idx = s.rowId === null ? -1 : rows.findIndex((r) => r.id === s.rowId);
      if (idx >= 0) setPos({ row: idx, col: clamp(s.col, rows[idx]) });
    },
    colOf(id) {
      const p = pos();
      if (rows[p.row] && rows[p.row].id === id) return p.col;
      return memory.get(id) ?? 0;
    },
    focusRow(id, col) {
      const idx = rows.findIndex((r) => r.id === id);
      if (idx < 0) return;
      const { row, col: cur } = pos();
      if (rows[row]) memory.set(rows[row].id, cur);
      setPos({ row: idx, col: clamp(col ?? memory.get(id) ?? 0, rows[idx]) });
    },
  };
}
