import { createEffect, createMemo, For, onCleanup, Show } from 'solid-js';
import { useApp, prettyName } from '../context';
import { useKeys } from '../keys';
import { KEY } from '../../keys';
import { createFocusModel, type FocusState } from '../../nav/focus';
import { groupWorks } from '../../catalog/versions';
import { Art } from '../components/Poster';
import type { Route } from '../../nav/router';

const COLS = 7;
const W = 220;
const H = 330;
const GAP = 34;
const LINE = H + GAP;

export function Category(props: { kind: 'movie' | 'series'; categoryId: string }) {
  const app = useApp();
  const name = () => app.sync.catalog()?.categories.find((c) => c.id === props.categoryId)?.name ?? '';
  const items = createMemo(() => {
    const c = app.sync.catalog();
    if (!c) return [];
    if (props.kind === 'movie') {
      return groupWorks(c.movies.filter((m) => m.categoryId === props.categoryId))
        .map((w) => ({ id: w.key, title: w.best.title, image: w.best.poster, route: { name: 'movie', workKey: w.key } as Route }));
    }
    return c.series.filter((s) => s.categoryId === props.categoryId)
      .map((s) => ({ id: `s${s.id}`, title: s.title, image: s.poster, route: { name: 'series', seriesId: s.id } as Route }));
  });
  const focus = createFocusModel([]);
  const memo = app.router.memo();
  let restored = false;
  createEffect(() => {
    focus.setRows([{ id: 'g', length: items().length, columns: COLS }]);
    if (!restored && items().length) { restored = true; if (memo.focus) focus.restore(memo.focus as FocusState); }
  });
  onCleanup(() => { memo.focus = focus.save(); });
  const line = () => Math.floor(focus.pos().col / COLS);
  const visible = createMemo(() => {
    const from = Math.max(0, (line() - 2) * COLS);
    return items().slice(from, (line() + 4) * COLS).map((it, k) => ({ it, i: from + k }));
  });

  useKeys((e) => {
    const k = e.keyCode;
    if (k === KEY.UP) focus.move('up');
    else if (k === KEY.DOWN) focus.move('down');
    else if (k === KEY.LEFT) focus.move('left');
    else if (k === KEY.RIGHT) focus.move('right');
    else if (k === KEY.OK) { const it = items()[focus.pos().col]; if (it) app.router.push(it.route); }
    else return false;
    return true;
  });

  return (
    <div class="screen">
      <h1 style={{ position: 'absolute', left: '96px', top: '110px', margin: 0, 'font-size': '40px', 'font-family': 'var(--display)' }}>{prettyName(name())}</h1>
      <Show when={items().length} fallback={<div class="center muted" style={{ 'font-size': '28px' }}>{app.sync.catalog() ? 'No hay títulos en esta categoría' : 'Cargando…'}</div>}>
        <div class="viewport" style={{ top: '190px' }}>
          <div style={{ position: 'absolute', left: '96px', top: '20px', transform: `translateY(${-Math.max(0, line() - 1) * LINE}px)`, transition: 'transform 160ms ease-out' }}>
            <For each={visible()}>
              {(v) => (
                <div class="poster" classList={{ focused: focus.pos().col === v.i }} style={{ left: `${(v.i % COLS) * (W + GAP)}px`, top: `${Math.floor(v.i / COLS) * LINE}px`, width: `${W}px`, height: `${H}px` }}>
                  <Art src={v.it.image} title={v.it.title} />
                </div>
              )}
            </For>
          </div>
        </div>
      </Show>
    </div>
  );
}
