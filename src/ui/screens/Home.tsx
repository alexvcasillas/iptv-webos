import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js';
import { useApp } from '../context';
import { useKeys } from '../keys';
import { KEY } from '../../keys';
import { createFocusModel, type FocusState } from '../../nav/focus';
import { blockingMessage } from '../status';
import { buildHomeRows, type HomeItem } from '../home-data';
import { PosterRow, rowHeight } from '../components/PosterRow';
import { favorites } from '../../state/favorites';
import { watch, type Progress } from '../../state/watch';
import { perf } from '../../perf';
import { loadHomeSnapshot, saveHomeSnapshot } from '../home-snapshot';

const ROW_GAP = 56;

export function Home() {
  const app = useApp();
  const [continueList, setContinueList] = createSignal<Progress[]>([]);
  const [winRow, setWinRow] = createSignal(0);
  onMount(() => { void watch.continueWatching().then(setContinueList); });

  const snapshot = loadHomeSnapshot();
  const rows = createMemo(() => {
    const c = app.sync.catalog();
    if (!c) return snapshot ?? [];
    const t0 = performance.now();
    const r = buildHomeRows(c, continueList(), favorites.list(), { authError: app.sync.status() === 'auth-error' });
    perf.record('home-rows', performance.now() - t0);
    saveHomeSnapshot(r);
    return r;
  });
  const focus = createFocusModel([]);
  // Back returns here with the focus where it was: kept in this stack entry's memo.
  const memo = app.router.memo();
  let restored = false;
  createEffect(() => {
    focus.setRows(rows().map((r) => ({ id: r.id, length: r.items.length })));
    if (!restored && rows().length > 0) {
      restored = true;
      const saved = memo.focus as FocusState | undefined;
      if (saved) { focus.restore(saved); setWinRow(focus.pos().row); }
    }
  });
  onCleanup(() => { memo.focus = focus.save(); });
  const block = () => (rows().length ? null : blockingMessage(app.sync.status(), false));

  const tops = createMemo(() => {
    let y = 0;
    return rows().map((r) => { const t = y; y += rowHeight(r.kind) + ROW_GAP; return t; });
  });

  let marked = false;
  createEffect(() => {
    if (!marked && rows().length > 1) {
      marked = true;
      // performance.now() counts from page start, so this includes loading and parsing the bundle.
      requestAnimationFrame(() => perf.record('launch→home', performance.now()));
    }
  });

  function activate(item: HomeItem) {
    if (item.target.type === 'route') app.router.push(item.target.route);
    else app.router.push({ name: 'player', source: item.target.source });
  }

  useKeys((e) => {
    const b = block();
    if (b) {
      if (e.keyCode !== KEY.OK) return false;
      if (app.sync.status() === 'auth-error') app.router.push({ name: 'login' });
      else void app.sync.refresh();
      return true;
    }
    switch (e.keyCode) {
      case KEY.UP: focus.move('up'); return true;
      case KEY.DOWN: focus.move('down'); return true;
      case KEY.LEFT: focus.move('left'); return true;
      case KEY.RIGHT: focus.move('right'); return true;
      case KEY.OK: {
        const p = focus.pos();
        const item = rows()[p.row]?.items[p.col];
        if (item) activate(item);
        return true;
      }
    }
    return false;
  });

  // Rows mounted around the focus. The window follows the focus a moment later, so a key press only
  // moves focus and scrolls (the target row is already mounted) and new rows mount after that frame.
  // (declared above the effects that use it)
  let winTimer: ReturnType<typeof setTimeout> | undefined;
  createEffect(on(() => focus.pos().row, (r) => { clearTimeout(winTimer); winTimer = setTimeout(() => setWinRow(r), 80); }));
  onCleanup(() => clearTimeout(winTimer));
  const inWindow = (i: number) => (i >= winRow() - 2 && i <= winRow() + 4) || i === focus.pos().row;

  return (
    <div class="screen">
      <Show when={rows().length > 0} fallback={
        <div class="center">
          <Show when={block()} fallback={<div class="muted" style={{ 'font-size': '30px' }}>Cargando catálogo…</div>}>
            <div style={{ 'font-size': '36px', 'font-weight': 600 }}>{block()!.text}</div>
            <div class="btn primary focused">{block()!.action}</div>
          </Show>
        </div>
      }>
        <div class="viewport">
        <div class="rows" style={{ transform: `translateY(${-(tops()[focus.pos().row] ?? 0)}px)` }}>
          <For each={rows()}>
            {(row, i) => (
              <Show when={inWindow(i())}>
                <div class="row" style={{ top: `${tops()[i()]}px` }}>
                  <PosterRow row={row} col={focus.colOf(row.id)} focused={focus.pos().row === i()} />
                </div>
              </Show>
            )}
          </For>
        </div>
        </div>
      </Show>
    </div>
  );
}
