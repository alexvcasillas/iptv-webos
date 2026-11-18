import { createMemo, For, Show } from 'solid-js';
import type { HomeItem, HomeRow } from '../home-data';
import { Art } from './Poster';
import { prettyName } from '../context';

export const ROW_LAYOUT = {
  search: { step: 0, width: 760, height: 88, titled: false },
  live: { step: 0, width: 520, height: 88, titled: false },
  cards: { step: 428, width: 400, height: 225, titled: true },
  posters: { step: 224, width: 200, height: 300, titled: true },
} as const;

const TITLE_H = 56;

export function rowHeight(kind: HomeRow['kind']): number {
  const l = ROW_LAYOUT[kind];
  return l.height + (l.titled ? TITLE_H : 0);
}

const BEFORE = 4;
const AFTER = 9;

export function PosterRow(props: { row: HomeRow; col: number; focused: boolean }) {
  const layout = () => ROW_LAYOUT[props.row.kind];
  // Slice the row's own item objects so <For> keeps the DOM of items that stay visible.
  const from = createMemo(() => Math.max(0, props.col - BEFORE));
  const visible = createMemo(() => props.row.items.slice(from(), Math.min(props.row.items.length, props.col + AFTER + 1)));
  const offset = () => Math.max(0, props.col - 1) * layout().step;

  return (
    <div style={{ height: `${rowHeight(props.row.kind)}px` }}>
      <Show when={layout().titled}>
        <h2 class="row-title">{prettyName(props.row.title)}</h2>
      </Show>
      <div class="track" style={{ height: `${layout().height}px` }}>
        <div class="track-inner" style={{ transform: `translateX(${-offset()}px)` }}>
          <For each={visible()}>
            {(item: HomeItem, idx) => {
              const i = () => from() + idx();
              const focused = () => props.focused && props.col === i();
              const left = () => `${i() * layout().step}px`;
              if (props.row.kind === 'search' || props.row.kind === 'live') {
                return (
                  <div class="tile" classList={{ focused: focused() }} style={{ left: left(), width: `${layout().width}px` }}>
                    <Show when={props.row.kind === 'search'} fallback={<span class="live-dot" style={{ width: '16px', height: '16px', 'border-radius': '50%', background: 'var(--live)' }} />}>
                      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                    </Show>
                    {item.title}
                  </div>
                );
              }
              if (props.row.kind === 'cards') {
                return (
                  <div class="card" classList={{ focused: focused() }} style={{ left: left() }}>
                    <Art src={item.image} title="" class="thumb" />
                    <div class="body">
                      <div class="title">{item.title}</div>
                      <div class="sub">{item.subtitle}</div>
                    </div>
                    <Show when={item.progress !== undefined}>
                      <div class="bar"><div style={{ width: `${Math.round((item.progress ?? 0) * 100)}%` }} /></div>
                    </Show>
                  </div>
                );
              }
              const seeAll = item.id.startsWith('all:');
              return (
                <div class="poster" classList={{ focused: focused(), 'see-all': seeAll, logo: item.id.startsWith('live:') }} style={{ left: left() }}>
                  <Show when={!seeAll} fallback={item.title}>
                    <Art src={item.image} title={item.title} />
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
      </div>
    </div>
  );
}
