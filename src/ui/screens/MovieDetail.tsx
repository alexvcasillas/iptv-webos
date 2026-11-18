import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
import { useApp, prettyName } from '../context';
import { useKeys } from '../keys';
import { KEY } from '../../keys';
import { createFocusModel } from '../../nav/focus';
import { favorites } from '../../state/favorites';
import { progressKey, watch, type Progress } from '../../state/watch';
import { nextInFranchise } from '../../franchise/local';
import { formatClock, isWorkFavorite, resumeVersion, workFavoriteToggle } from '../detail-data';
import { vodInfo } from '../info-cache';
import { Art } from '../components/Poster';
import type { Movie, Quality } from '../../catalog/model';
import type { RawVodInfo } from '../../xtream/types';

const QUALITY: Record<Quality, string> = { '4k': '4K', hd: 'HD', latino: 'Latino', cam: 'Baja calidad' };

type Action = 'play' | 'restart' | 'fav';

function str(x: unknown): string { return typeof x === 'string' ? x : ''; }

export function MovieDetail(props: { workKey: string }) {
  const app = useApp();
  const work = () => app.workByKey(props.workKey);
  const [progress, setProgress] = createSignal<Progress[]>([]);
  const [picked, setPicked] = createSignal<Movie | null>(null);
  const [info, setInfo] = createSignal<RawVodInfo['info'] | null>(null);

  createEffect(() => {
    const w = work();
    if (!w) return;
    void Promise.all(w.versions.map((v) => watch.get(progressKey('movie', v.id)))).then((ps) => setProgress(ps.filter((p): p is Progress => !!p)));
    const c = app.client();
    if (c) vodInfo(c, w.best.id).then((r) => setInfo(r.info ?? null)).catch(() => undefined);
  });

  const resume = createMemo(() => (work() ? resumeVersion(work()!, progress()) : null));
  const version = () => picked() ?? resume()?.version ?? work()?.best;
  const versionProgress = () => progress().find((p) => p.id === version()?.id && !p.finished);
  const next = createMemo(() => {
    const w = work();
    const c = app.sync.catalog();
    return w && c ? nextInFranchise(w, app.works(), c.sagaCategoryIds) : null;
  });
  const isFav = () => !!work() && isWorkFavorite(work()!, favorites.list());
  const actions = (): Action[] => (versionProgress() ? ['play', 'restart', 'fav'] : ['play', 'fav']);
  const versions = () => work()?.versions ?? [];

  const focus = createFocusModel([]);
  createEffect(() => focus.setRows([
    { id: 'actions', length: actions().length },
    { id: 'versions', length: versions().length > 1 ? versions().length : 0 },
    { id: 'saga', length: next() ? 1 : 0 },
  ]));
  const rowId = () => (['actions', 'versions', 'saga'] as const)[focus.pos().row];
  const isFocused = (row: string, col: number) => rowId() === row && focus.pos().col === col;

  function play(restart: boolean) {
    const v = version();
    if (!v) return;
    app.router.push({ name: 'player', source: { kind: 'movie', movieId: v.id, ext: v.ext, workKey: props.workKey, restart } });
  }

  useKeys((e) => {
    const k = e.keyCode;
    if (k === KEY.UP) focus.move('up');
    else if (k === KEY.DOWN) focus.move('down');
    else if (k === KEY.LEFT) focus.move('left');
    else if (k === KEY.RIGHT) focus.move('right');
    else if (k === KEY.OK) {
      const { col } = focus.pos();
      if (rowId() === 'actions') {
        const a = actions()[col];
        if (a === 'play') play(false);
        else if (a === 'restart') play(true);
        else if (work()) { const t = workFavoriteToggle(work()!, favorites.list()); void favorites.update(t.add, t.remove); }
      } else if (rowId() === 'versions') {
        setPicked(versions()[col]);
      } else if (rowId() === 'saga' && next()) {
        app.router.replace({ name: 'movie', workKey: next()!.key });
      }
    } else if (k === KEY.PLAY) play(false);
    else return false;
    return true;
  });

  const backdrop = () => {
    const b = info()?.backdrop_path;
    return Array.isArray(b) ? str(b[0]) : str(b);
  };
  const category = () => app.sync.catalog()?.categories.find((c) => c.id === version()?.categoryId)?.name ?? '';
  const meta = () => {
    const w = work();
    const i = info();
    const parts: string[] = [];
    if (w?.best.year) parts.push(String(w.best.year));
    if (str(i?.duration)) parts.push(str(i?.duration).replace(/^0?(\d+):(\d\d):\d\d$/, (_m, h, m) => (Number(h) ? `${Number(h)} h ${m} min` : `${Number(m)} min`)));
    if (w?.best.rating) parts.push(`★ ${String(w.best.rating).replace('.', ',')}`);
    if (str(i?.genre)) parts.push(str(i?.genre));
    return parts;
  };

  return (
    <div class="screen">
      <Show when={work()} fallback={<div class="center muted" style={{ 'font-size': '28px' }}>{app.sync.catalog() ? 'No encontrado' : 'Cargando…'}</div>}>
        <Show when={backdrop()}>
          <img src={backdrop()} alt="" style={{ position: 'absolute', right: 0, top: 0, width: '1200px', height: '675px', 'object-fit': 'cover', opacity: 0.55 }} />
          <div style={{ position: 'absolute', right: 0, top: 0, width: '1200px', height: '675px', background: 'linear-gradient(90deg, #0B0D12 0%, rgba(11,13,18,0) 45%), linear-gradient(0deg, #0B0D12 0%, rgba(11,13,18,0) 40%)' }} />
        </Show>
        <div style={{ position: 'absolute', left: '96px', top: '140px', width: '1040px', display: 'grid', 'row-gap': '26px' }}>
          <div style={{ 'font-size': '24px', color: 'var(--accent)', 'font-weight': 600, 'letter-spacing': '1px' }}>{prettyName(category()).toUpperCase()}</div>
          <h1 style={{ margin: 0, 'font-family': 'var(--display)', 'font-size': '72px', 'line-height': 1.03, 'font-weight': 700 }}>{work()!.best.title}</h1>
          <div style={{ display: 'grid', 'grid-auto-flow': 'column', 'justify-content': 'start', 'column-gap': '24px', 'font-size': '26px', color: 'var(--muted)' }}>
            <For each={meta()}>{(m) => <span>{m}</span>}</For>
          </div>
          <Show when={str(info()?.plot)}>
            <p style={{ margin: 0, 'font-size': '26px', 'line-height': 1.45, color: 'var(--soft)', 'max-height': '152px', overflow: 'hidden' }}>{str(info()?.plot)}</p>
          </Show>
          <div style={{ display: 'grid', 'grid-auto-flow': 'column', 'justify-content': 'start', 'column-gap': '20px', 'margin-top': '8px' }}>
            <For each={actions()}>
              {(a, i) => (
                <div class="btn" classList={{ primary: a === 'play', focused: isFocused('actions', i()) }} style={a === 'fav' ? { width: '80px', padding: '0' } : {}}>
                  {a === 'play'
                    ? <>▶ {versionProgress() ? `Continuar · ${formatClock(versionProgress()!.position)}` : 'Reproducir'}</>
                    : a === 'restart' ? 'Desde el principio'
                    : <span style={{ color: isFav() ? 'var(--accent)' : 'var(--text)', 'font-size': '34px' }}>{isFav() ? '★' : '☆'}</span>}
                </div>
              )}
            </For>
          </div>
          <Show when={versionProgress()}>
            <div style={{ height: '8px', width: '520px', 'border-radius': '4px', background: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
              <div style={{ height: '8px', width: `${Math.round((versionProgress()!.position / versionProgress()!.duration) * 100)}%`, background: 'var(--accent)' }} />
            </div>
          </Show>
          <Show when={versions().length > 1}>
            <div style={{ display: 'grid', 'row-gap': '14px', 'margin-top': '10px' }}>
              <div class="muted" style={{ 'font-size': '24px' }}>Versiones</div>
              <div style={{ display: 'grid', 'grid-auto-flow': 'column', 'justify-content': 'start', 'column-gap': '14px' }}>
                <For each={versions()}>
                  {(v, i) => (
                    <div class="btn" classList={{ focused: isFocused('versions', i()) }} style={{ height: '56px', padding: '0 24px', 'border-radius': '999px', 'font-size': '24px', 'box-shadow': version()?.id === v.id && !isFocused('versions', i()) ? 'inset 0 0 0 2px #F2F4F8' : undefined }}>
                      {QUALITY[v.quality]}
                    </div>
                  )}
                </For>
              </div>
            </div>
          </Show>
        </div>
        <Show when={next()}>
          <div style={{ position: 'absolute', right: '96px', bottom: '80px', width: '560px', display: 'grid', 'row-gap': '14px' }}>
            <div class="muted" style={{ 'font-size': '24px' }}>Siguiente de la saga</div>
            <div class="btn" classList={{ focused: isFocused('saga', 0) }} style={{ height: 'auto', padding: '16px', 'justify-content': 'start', 'column-gap': '20px', 'border-radius': '16px', background: 'var(--surface)' }}>
              <div class="poster" style={{ position: 'relative', width: '96px', height: '144px' }}><Art src={next()!.best.poster} title="" /></div>
              <div style={{ display: 'grid', 'row-gap': '8px', 'text-align': 'left' }}>
                <div style={{ 'font-family': 'var(--display)', 'font-size': '28px', 'font-weight': 600, 'line-height': 1.15 }}>{next()!.best.title}</div>
                <div class="muted" style={{ 'font-size': '22px', 'font-weight': 400 }}>{next()!.best.year ?? ''}</div>
              </div>
            </div>
          </div>
        </Show>
      </Show>
    </div>
  );
}
