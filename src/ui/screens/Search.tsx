import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from 'solid-js';
import { useApp } from '../context';
import { useKeys } from '../keys';
import { KEY } from '../../keys';
import { createFocusModel, type FocusState } from '../../nav/focus';
import { applyKey, KEYBOARD_ROWS } from '../keyboard';
import { search, type Hit } from '../../search/search';
import { Art } from '../components/Poster';
import { perf } from '../../perf';
import { gridMetrics } from '../grid';
import type { Route } from '../../nav/router';

// Results column: 1920 − 2×96 (margins) − 600 (keyboard) − 72 (gap). Sized so the focused
// poster's scale and ring stay inside it on both edges.
const GRID = gridMetrics({ width: 1920 - 96 * 2 - 600 - 72, cols: 5, gap: 28, ratio: 1.5 });
const COLS = GRID.cols;
const CELL_W = GRID.cellW;
const CELL_H = GRID.cellH;
const LINE_H = CELL_H + 40 + 28;

type HitInfo = { title: string; meta: string; image: string | null; route: Route };

// One info object per hit for the session: <For> keys by identity, so results that stay in the
// list keep their card and image instead of being rebuilt on every letter.
const infoCache = new WeakMap<Hit, HitInfo>();
function hitInfoCached(h: Hit): HitInfo {
  let info = infoCache.get(h);
  if (!info) { info = hitInfo(h); infoCache.set(h, info); }
  return info;
}

function hitInfo(h: Hit): HitInfo {
  if (h.kind === 'movie') {
    const b = h.work.best;
    const tags = h.work.versions.some((v) => v.quality === '4k') ? ' · 4K' : '';
    return { title: b.title, meta: `${b.year ?? 'Película'}${tags}`, image: b.poster, route: { name: 'movie', workKey: h.work.key } };
  }
  if (h.kind === 'series') return { title: h.series.title, meta: `Serie${h.series.year ? ` · ${h.series.year}` : ''}`, image: h.series.poster, route: { name: 'series', seriesId: h.series.id } };
  return { title: h.channel.name, meta: 'En directo', image: h.channel.logo, route: { name: 'live', channelId: h.channel.id } };
}

export function Search() {
  const app = useApp();
  const memo = app.router.memo() as { query?: string; region?: 'keys' | 'results'; keys?: FocusState; grid?: FocusState };
  const [query, setQuery] = createSignal(memo.query ?? '');
  // The search runs a moment after typing stops, never inside the key press, so the keyboard
  // focus keeps moving while results update.
  const SEARCH_DELAY_MS = 80;
  const [searched, setSearched] = createSignal(query());
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  createEffect(on(query, (q) => { clearTimeout(searchTimer); searchTimer = setTimeout(() => setSearched(q), SEARCH_DELAY_MS); }, { defer: true }));
  onCleanup(() => clearTimeout(searchTimer));
  const [region, setRegion] = createSignal<'keys' | 'results'>(memo.region ?? 'keys');
  const keys = createFocusModel(KEYBOARD_ROWS.map((r, i) => ({ id: `k${i}`, length: r.length })));
  if (memo.keys) keys.restore(memo.keys);

  const results = createMemo(() => {
    const ix = app.searchIndex();
    const q = searched();
    if (!ix) return [];
    const t0 = performance.now();
    const hits = search(ix, q).map(hitInfoCached);
    if (q) perf.record('search', performance.now() - t0);
    return hits;
  });
  const grid = createFocusModel([]);
  let gridRestored = false;
  createEffect(() => {
    grid.setRows([{ id: 'r', length: results().length, columns: COLS }]);
    if (!gridRestored && results().length) { gridRestored = true; if (memo.grid) grid.restore(memo.grid); }
  });
  onCleanup(() => { memo.query = query(); memo.region = region(); memo.keys = keys.save(); memo.grid = grid.save(); });

  const keyAt = () => KEYBOARD_ROWS[keys.pos().row][keys.pos().col];

  useKeys((e) => {
    const k = e.keyCode;
    if (region() === 'keys') {
      if (k === KEY.UP) keys.move('up');
      else if (k === KEY.DOWN) keys.move('down');
      else if (k === KEY.LEFT) keys.move('left');
      else if (k === KEY.RIGHT) { if (!keys.move('right') && results().length) setRegion('results'); }
      else if (k === KEY.OK) setQuery(applyKey(query(), keyAt()));
      else return false;
      return true;
    }
    const col = grid.pos().col;
    if (k === KEY.LEFT && col % COLS === 0) setRegion('keys');
    else if (k === KEY.LEFT) grid.move('left');
    else if (k === KEY.RIGHT) grid.move('right');
    else if (k === KEY.UP) grid.move('up');
    else if (k === KEY.DOWN) grid.move('down');
    else if (k === KEY.OK) { const r = results()[col]; if (r) app.router.push(r.route); }
    else return false;
    return true;
  });

  const line = () => Math.floor(grid.pos().col / COLS);
  // Only the lines on screen (one above the focus, two below) get cards; the slice keeps the same
  // objects, so moving down adds a line instead of rebuilding the grid.
  const firstLine = () => Math.max(0, line() - 1);
  const visible = createMemo(() => results().slice(firstLine() * COLS, (firstLine() + 3) * COLS));

  return (
    <div class="screen" style={{ display: 'grid', 'grid-template-columns': '600px minmax(0, 1fr)', 'column-gap': '72px', padding: '130px 96px 0' }}>
      <div style={{ display: 'grid', 'align-content': 'start', 'row-gap': '28px' }}>
        <div style={{ height: '88px', padding: '0 28px', 'border-radius': '16px', background: 'var(--surface)', display: 'flex', 'align-items': 'center', 'font-family': 'var(--display)', 'font-size': '44px', 'font-weight': 600 }}>
          {query()}<span style={{ width: '3px', height: '48px', background: 'var(--accent)', 'margin-left': '4px' }} />
        </div>
        <div style={{ display: 'grid', 'grid-template-columns': 'repeat(7, 77px)', gap: '10px' }}>
          <For each={KEYBOARD_ROWS}>
            {(row, r) => (
              <For each={row}>
                {(key, c) => (
                  <div
                    class="btn"
                    classList={{ focused: region() === 'keys' && keys.pos().row === r() && keys.pos().col === c() }}
                    style={{
                      height: '72px', padding: '0', 'font-size': key.length > 1 ? '26px' : '30px',
                      'grid-column': key === 'espacio' ? '1 / span 4' : key === 'borrar' ? '5 / span 3' : c() === 0 ? '1' : 'auto',
                    }}
                  >
                    {key === 'espacio' ? 'Espacio' : key === 'borrar' ? 'Borrar' : key}
                  </div>
                )}
              </For>
            )}
          </For>
        </div>
      </div>

      <div style={{ 'min-width': 0, position: 'relative', overflow: 'hidden' }}>
        <Show when={app.searchIndex()} fallback={<div class="muted" style={{ 'font-size': '28px' }}>Cargando catálogo…</div>}>
          <div class="muted" style={{ 'font-size': '26px', height: '40px' }}>
            {query() ? (results().length ? `${results().length} resultados` : 'Sin resultados') : 'Escribe para buscar'}
          </div>
          <div data-grid style={{ position: 'relative', left: `${GRID.pad}px`, transform: `translateY(${-Math.max(0, line() - 1) * LINE_H}px)`, transition: 'transform 160ms ease-out', 'margin-top': '24px' }}>
            <For each={visible()}>
              {(r, idx) => {
                const i = () => firstLine() * COLS + idx();
                return (
                <div data-cell style={{ position: 'absolute', left: `${(i() % COLS) * GRID.step}px`, top: `${Math.floor(i() / COLS) * LINE_H}px`, width: `${CELL_W}px` }}>
                  <div class="poster" classList={{ focused: region() === 'results' && grid.pos().col === i() }} style={{ position: 'relative', width: `${CELL_W}px`, height: `${CELL_H}px` }}>
                    <Art src={r.image} title={r.title} />
                  </div>
                  <div class="muted" style={{ 'font-size': '20px', 'margin-top': '10px', 'white-space': 'nowrap', overflow: 'hidden', 'text-overflow': 'ellipsis' }}>{r.meta}</div>
                </div>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}
