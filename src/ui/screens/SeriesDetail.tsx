import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
import { useApp } from '../context';
import { useKeys } from '../keys';
import { KEY } from '../../keys';
import { createFocusModel } from '../../nav/focus';
import { favorites, type FavKey } from '../../state/favorites';
import { progressKey, watch, type Progress } from '../../state/watch';
import { flattenEpisodes, type EpisodeRef } from '../../player/policy';
import { defaultEpisode, episodeTitle, formatClock, seasonsOf } from '../detail-data';
import { seriesInfo } from '../info-cache';
import { Art } from '../components/Poster';

const EP_H = 120;
const EP_GAP = 14;

export function SeriesDetail(props: { seriesId: number }) {
  const app = useApp();
  const series = createMemo(() => app.sync.catalog()?.series.find((s) => s.id === props.seriesId));
  const [episodes, setEpisodes] = createSignal<EpisodeRef[] | null>(null);
  const [failed, setFailed] = createSignal(false);
  const [progress, setProgress] = createSignal<Record<number, Progress>>({});
  const [season, setSeason] = createSignal<number | null>(null);

  createEffect(() => {
    const c = app.client();
    if (!c) return;
    seriesInfo(c, props.seriesId).then(async (info) => {
      const eps = flattenEpisodes(info);
      const ps = await Promise.all(eps.map((e) => watch.get(progressKey('episode', e.id))));
      const map: Record<number, Progress> = {};
      ps.forEach((p) => { if (p) map[p.id] = p; });
      setProgress(map);
      setEpisodes(eps);
      const start = defaultEpisode(eps, await watch.lastForSeries(props.seriesId));
      if (start) {
        setSeason(start.season);
        const inSeason = eps.filter((e) => e.season === start.season);
        queueMicrotask(() => focus.focusRow('eps', inSeason.findIndex((e) => e.id === start.id)));
      }
    }).catch(() => setFailed(true));
  });

  const seasons = createMemo(() => seasonsOf(episodes() ?? []));
  const current = createMemo(() => (episodes() ?? []).filter((e) => e.season === season()));
  const favKey = (): FavKey => `series:${props.seriesId}`;

  const focus = createFocusModel([]);
  createEffect(() => focus.setRows([{ id: 'top', length: 1 + seasons().length }, { id: 'eps', length: current().length, columns: 1 }]));
  // Moving along the season tabs switches the list.
  createEffect(() => {
    const p = focus.pos();
    if (p.row === 0 && p.col > 0) setSeason(seasons()[p.col - 1]);
  });

  useKeys((e) => {
    const k = e.keyCode;
    if (k === KEY.UP) focus.move('up');
    else if (k === KEY.DOWN) focus.move('down');
    else if (k === KEY.LEFT) focus.move('left');
    else if (k === KEY.RIGHT) focus.move('right');
    else if (k === KEY.OK) {
      const p = focus.pos();
      if (p.row === 0 && p.col === 0) void favorites.toggle(favKey());
      else if (p.row === 1) {
        const ep = current()[p.col];
        if (ep) app.router.push({ name: 'player', source: { kind: 'episode', episodeId: ep.id, ext: ep.ext, seriesId: props.seriesId, season: ep.season, episode: ep.episode } });
      }
    } else return false;
    return true;
  });

  const status = (e: EpisodeRef) => {
    const p = progress()[e.id];
    if (!p) return '';
    if (p.finished) return 'Visto';
    return `Continuar · ${formatClock(p.position)}`;
  };
  const listOffset = () => (focus.pos().row === 1 ? Math.max(0, focus.pos().col - 2) * (EP_H + EP_GAP) : 0);

  return (
    <div class="screen">
      <Show when={series()} fallback={<div class="center muted" style={{ 'font-size': '28px' }}>{app.sync.catalog() ? 'No encontrado' : 'Cargando…'}</div>}>
        <div style={{ position: 'absolute', left: '96px', top: '130px', width: '520px', display: 'grid', 'row-gap': '22px' }}>
          <div class="poster" style={{ position: 'relative', width: '300px', height: '450px' }}><Art src={series()!.poster} title={series()!.title} /></div>
          <h1 style={{ margin: 0, 'font-family': 'var(--display)', 'font-size': '50px', 'line-height': 1.05 }}>{series()!.title}</h1>
          <div class="muted" style={{ 'font-size': '24px' }}>{[series()!.year, series()!.genre].filter(Boolean).join(' · ')}</div>
          <Show when={series()!.plot}>
            <p style={{ margin: 0, 'font-size': '22px', 'line-height': 1.45, color: 'var(--soft)', 'max-height': '130px', overflow: 'hidden' }}>{series()!.plot}</p>
          </Show>
        </div>
        <div style={{ position: 'absolute', left: '700px', right: '96px', top: '130px', bottom: 0 }}>
          <div style={{ display: 'grid', 'grid-auto-flow': 'column', 'justify-content': 'start', 'column-gap': '14px' }}>
            <div class="btn" classList={{ focused: focus.pos().row === 0 && focus.pos().col === 0 }} style={{ height: '64px', width: '64px', padding: 0, 'font-size': '30px', color: favorites.has(favKey()) ? 'var(--accent)' : 'var(--text)' }}>{favorites.has(favKey()) ? '★' : '☆'}</div>
            <For each={seasons()}>
              {(s, i) => (
                <div class="btn" classList={{ primary: s === season(), focused: focus.pos().row === 0 && focus.pos().col === i() + 1 }} style={{ height: '64px', 'border-radius': '999px', 'font-size': '24px' }}>Temporada {s}</div>
              )}
            </For>
          </div>
          <Show when={episodes()} fallback={<div class="muted" style={{ 'font-size': '26px', 'margin-top': '40px' }}>{failed() ? 'No se pudieron cargar los episodios' : 'Cargando episodios…'}</div>}>
            <div style={{ position: 'absolute', left: 0, right: 0, top: '100px', bottom: 0, overflow: 'hidden' }}>
              <div style={{ position: 'relative', transform: `translateY(${-listOffset()}px)`, transition: 'transform 160ms ease-out' }}>
                <For each={current()}>
                  {(e, i) => (
                    <div class="btn list-item" classList={{ focused: focus.pos().row === 1 && focus.pos().col === i() }} style={{ position: 'absolute', left: '8px', right: '8px', top: `${8 + i() * (EP_H + EP_GAP)}px`, height: `${EP_H}px`, 'justify-content': 'start', 'border-radius': '16px', background: focus.pos().row === 1 && focus.pos().col === i() ? 'var(--surface-2)' : 'var(--surface-3)', padding: '0 28px' }}>
                      <div style={{ display: 'grid', 'row-gap': '6px', 'text-align': 'left' }}>
                        <div class="muted" style={{ 'font-size': '20px', 'font-weight': 400 }}>Episodio {e.episode}</div>
                        <div style={{ 'font-size': '28px' }}>{episodeTitle(e.title, e.episode)}</div>
                        <Show when={status(e)}><div style={{ 'font-size': '20px', 'font-weight': 400, color: progress()[e.id]?.finished ? 'var(--muted)' : 'var(--accent)' }}>{status(e)}</div></Show>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}
