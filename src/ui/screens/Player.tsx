import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js';
import { useApp } from '../context';
import { useKeys } from '../keys';
import { KEY } from '../../keys';
import { createPlayerController, type PlayerController } from '../../player/controller';
import { nextEpisode } from '../../player/policy';
import { nextInFranchise } from '../../franchise/local';
import { watch } from '../../state/watch';
import { seriesInfo } from '../info-cache';
import { episodeTitle, formatClock } from '../detail-data';
import { Art } from '../components/Poster';
import { perf } from '../../perf';
import type { PlaySource } from '../../player/types';
import type { Movie } from '../../catalog/model';

const LANG: Record<string, string> = { es: 'Español', spa: 'Español', en: 'Inglés', eng: 'Inglés', fr: 'Francés', it: 'Italiano', de: 'Alemán', pt: 'Portugués', ja: 'Japonés', und: 'Desconocido', '': 'Desconocido' };
const QUALITY: Record<Movie['quality'], string> = { '4k': '4K', hd: 'HD', latino: 'Latino', cam: 'Baja calidad' };
const OSD_MS = 4000;
const UPNEXT_WINDOW_S = 60;
const AUTO_NEXT_S = 10;

interface UpNext { source: PlaySource; title: string; poster: string | null }

export function Player(props: { source: PlaySource }) {
  const app = useApp();
  let video!: HTMLVideoElement;
  let ctl!: PlayerController;
  const [osd, setOsd] = createSignal(true);
  const [menu, setMenu] = createSignal<null | 'audio' | 'versions'>(null);
  const [menuIdx, setMenuIdx] = createSignal(0);
  const [upNext, setUpNext] = createSignal<UpNext | null>(null);
  const [countdown, setCountdown] = createSignal<number | null>(null);
  const [ready, setReady] = createSignal(false);
  const [infoLoaded, setInfoLoaded] = createSignal(false);
  let osdTimer: ReturnType<typeof setTimeout> | undefined;
  let countTimer: ReturnType<typeof setInterval> | undefined;

  const work = () => (props.source.kind === 'movie' ? app.workByKey(props.source.workKey) : undefined);
  const series = createMemo(() => (props.source.kind === 'episode' ? app.sync.catalog()?.series.find((s) => s.id === (props.source as { seriesId: number }).seriesId) : undefined));
  const channel = createMemo(() => (props.source.kind === 'live' ? app.sync.catalog()?.channels.find((c) => c.id === (props.source as { channelId: number }).channelId) : undefined));
  const [episodeName, setEpisodeName] = createSignal('');

  const title = () => {
    if (props.source.kind === 'movie') return work()?.best.title ?? '';
    if (props.source.kind === 'episode') return series()?.title ?? '';
    return channel()?.name ?? '';
  };
  const subtitle = () => {
    const s = props.source;
    if (s.kind === 'episode') return `T${s.season} · E${s.episode}${episodeName() ? ` · ${episodeName()}` : ''}`;
    if (s.kind === 'movie') return work()?.best.year ? String(work()!.best.year) : '';
    return 'En directo';
  };

  function poke() {
    setOsd(true);
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => { if (!menu()) setOsd(false); }, OSD_MS);
  }

  onMount(() => {
    const client = app.client();
    ctl = createPlayerController(video, {
      urlFor: (src, fmt) => {
        if (!client) return '';
        if (src.kind === 'movie') return client.movieUrl(src.movieId, src.ext);
        if (src.kind === 'episode') return client.episodeUrl(src.episodeId, src.ext);
        return client.liveUrl(src.channelId, fmt ?? 'm3u8');
      },
      watch,
      setCatalogPaused: (p) => app.sync.setPaused(p),
      isFinale: () => props.source.kind === 'episode' && infoLoaded() && !upNext(),
    });
    setReady(true);
    const t0 = performance.now();
    let measured = false;
    createEffect(on(ctl.state, (s) => {
      if (s === 'playing' && !measured) { measured = true; perf.record('play→playing', performance.now() - t0); }
    }, { defer: true }));
    void ctl.play(props.source);
    poke();

    // Up next: next episode, or next film of the saga.
    const s = props.source;
    if (s.kind === 'episode' && client) {
      seriesInfo(client, s.seriesId).then((info) => {
        const all = Object.values(info.episodes ?? {}).flat();
        const cur = all.find((e) => Number(e.id) === s.episodeId);
        if (cur) setEpisodeName(episodeTitle(cur.title ?? '', s.episode));
        const n = nextEpisode(info, s.episodeId);
        setInfoLoaded(true);
        if (n) setUpNext({ source: { kind: 'episode', episodeId: n.id, ext: n.ext, seriesId: s.seriesId, season: n.season, episode: n.episode }, title: `T${n.season} · E${n.episode} · ${episodeTitle(n.title, n.episode)}`, poster: series()?.poster ?? null });
      }).catch(() => undefined);
    } else if (s.kind === 'movie') {
      const w = work();
      const c = app.sync.catalog();
      const n = w && c ? nextInFranchise(w, app.works(), c.sagaCategoryIds) : null;
      if (n) setUpNext({ source: { kind: 'movie', movieId: n.best.id, ext: n.best.ext, workKey: n.key }, title: n.best.title, poster: n.best.poster });
    }
  });

  onCleanup(() => {
    clearTimeout(osdTimer);
    clearInterval(countTimer);
    if (ctl) { void ctl.stop(); ctl.dispose(); }
  });

  const remaining = () => (ready() ? ctl.time().duration - ctl.time().position : Infinity);
  const showUpNext = () => !!upNext() && ready() && (ctl.state() === 'ended' || (isFinite(remaining()) && ctl.time().duration > 0 && remaining() <= UPNEXT_WINDOW_S));

  function playNext() {
    const n = upNext();
    if (n) app.router.replace({ name: 'player', source: n.source });
  }

  // Episodes advance by themselves 10 s after ending; films wait for OK.
  // Leaving the end (seeking back, replaying) cancels the countdown.
  createEffect(() => {
    if (!ready() || ctl.state() !== 'ended' || !upNext() || props.source.kind !== 'episode') {
      clearInterval(countTimer);
      setCountdown(null);
      return;
    }
    setCountdown(AUTO_NEXT_S);
    clearInterval(countTimer);
    countTimer = setInterval(() => {
      const c = (countdown() ?? 1) - 1;
      setCountdown(c);
      if (c <= 0) { clearInterval(countTimer); playNext(); }
    }, 1000);
  });

  const otherVersions = () => (work()?.versions ?? []).filter((v) => props.source.kind === 'movie' && v.id !== props.source.movieId);
  createEffect(() => { if (ready() && ctl.error() === 'unplayable' && otherVersions().length) { setMenu('versions'); setMenuIdx(0); setOsd(true); } });

  // Leaving is async (progress save); a second Back or key repeat must not pop another screen.
  let exiting = false;
  async function exit() {
    if (exiting) return;
    exiting = true;
    await ctl.stop();
    app.router.back();
  }

  useKeys((e) => {
    const k = e.keyCode;
    if (exiting) return true;
    poke();
    if (menu()) {
      const list = menu() === 'audio' ? ctl.audioTracks().length : otherVersions().length;
      if (k === KEY.UP) setMenuIdx(Math.max(0, menuIdx() - 1));
      else if (k === KEY.DOWN) setMenuIdx(Math.min(list - 1, menuIdx() + 1));
      else if (k === KEY.OK) {
        if (menu() === 'audio') { ctl.selectAudio(menuIdx()); setMenu(null); }
        else { const v = otherVersions()[menuIdx()]; if (v) app.router.replace({ name: 'player', source: { kind: 'movie', movieId: v.id, ext: v.ext, workKey: (props.source as { workKey: string }).workKey } }); }
      } else if (k === KEY.BACK) { if (menu() === 'versions') void exit(); else setMenu(null); }
      return true;
    }
    if (k === KEY.BACK || k === KEY.STOP) { void exit(); return true; }
    // Up next: OK takes it once the title has ended; during the last minute OK still pauses and ▼ takes it.
    if (showUpNext() && ((k === KEY.OK && ctl.state() === 'ended') || k === KEY.DOWN)) { playNext(); return true; }
    if (props.source.kind === 'live') return k === KEY.OK || k === KEY.LEFT || k === KEY.RIGHT;
    switch (k) {
      case KEY.PLAY: ctl.resume(); return true;
      case KEY.PAUSE: ctl.pause(); return true;
      case KEY.OK:
        if (ctl.state() === 'paused' || ctl.state() === 'ended') ctl.resume(); else ctl.pause();
        return true;
      case KEY.LEFT: ctl.seekBy(e.repeat ? -30 : -10); return true;
      case KEY.RIGHT: ctl.seekBy(e.repeat ? 30 : 10); return true;
      case KEY.REWIND: ctl.seekBy(-30); return true;
      case KEY.FAST_FORWARD: ctl.seekBy(30); return true;
      case KEY.UP: case KEY.YELLOW:
        if (ctl.audioTracks().length > 1) { setMenu('audio'); setMenuIdx(Math.max(0, ctl.audioTracks().findIndex((t) => t.enabled))); }
        return true;
      case KEY.DOWN: return true;
    }
    return false;
  });

  const pct = () => (ready() && ctl.time().duration > 0 && isFinite(ctl.time().duration) ? Math.min(100, (ctl.time().position / ctl.time().duration) * 100) : 0);

  return (
    <div class="screen" style={{ background: '#000' }}>
      <video ref={video} style={{ position: 'absolute', left: 0, top: 0, width: '1920px', height: '1080px', background: '#000' }} />

      <Show when={ready() && (ctl.state() === 'loading' || ctl.state() === 'idle') && !ctl.error()}>
        <div class="center muted" style={{ 'font-size': '30px' }}>Cargando…</div>
      </Show>

      <Show when={ready() && ctl.error()}>
        <div class="center" style={{ 'row-gap': '20px', background: 'rgba(0,0,0,0.6)' }}>
          <div style={{ 'font-size': '36px', 'font-weight': 600 }}>{ctl.error() === 'live-unavailable' ? 'Canal no disponible ahora mismo' : ctl.error() === 'network' ? 'Se ha perdido la conexión con el servidor' : 'Este archivo no se puede reproducir en esta TV'}</div>
          <Show when={menu() === 'versions'}>
            <div class="muted" style={{ 'font-size': '26px' }}>Prueba otra versión</div>
            <div style={{ display: 'grid', 'grid-auto-flow': 'column', 'column-gap': '14px' }}>
              <For each={otherVersions()}>
                {(v, i) => <div class="btn" classList={{ focused: menuIdx() === i() }}>{QUALITY[v.quality]}</div>}
              </For>
            </div>
          </Show>
          <div class="muted" style={{ 'font-size': '22px' }}>Pulsa Atrás para volver</div>
        </div>
      </Show>

      <Show when={osd() && ready() && !ctl.error()}>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '420px', background: 'linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.85))' }} />
        <div style={{ position: 'absolute', left: '96px', right: '96px', bottom: '72px', display: 'grid', 'row-gap': '22px' }}>
          <div style={{ display: 'grid', 'row-gap': '8px' }}>
            <div style={{ 'font-size': '24px', color: 'var(--soft)' }}>{subtitle()}</div>
            <div style={{ 'font-family': 'var(--display)', 'font-size': '48px', 'font-weight': 700 }}>{title()}</div>
          </div>
          <Show when={props.source.kind !== 'live'}>
            <div style={{ display: 'grid', 'grid-template-columns': 'auto minmax(0, 1fr) auto', 'align-items': 'center', 'column-gap': '24px', 'font-size': '26px' }}>
              <span>{formatClock(ctl.time().position)}</span>
              <div style={{ position: 'relative', height: '10px', 'border-radius': '5px', background: 'rgba(255,255,255,0.25)' }}>
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct()}%`, 'border-radius': '5px', background: 'var(--accent)' }} />
              </div>
              <span style={{ color: 'var(--soft)' }}>{formatClock(ctl.time().duration || 0)}</span>
            </div>
            <div style={{ display: 'grid', 'grid-auto-flow': 'column', 'justify-content': 'start', 'column-gap': '32px', 'font-size': '22px', color: 'var(--muted)' }}>
              <span>◀ ▶ 10 s</span><span>OK {ctl.state() === 'paused' ? 'reanudar' : 'pausa'}</span>
              <Show when={ctl.audioTracks().length > 1}><span>▲ audio</span></Show>
              <span>Atrás · salir</span>
            </div>
          </Show>
        </div>
      </Show>

      <Show when={menu() === 'audio'}>
        <div style={{ position: 'absolute', right: '96px', top: '96px', width: '420px', padding: '20px', 'border-radius': '18px', background: 'rgba(21,25,35,0.95)', display: 'grid', 'row-gap': '8px' }}>
          <div class="muted" style={{ 'font-size': '22px', padding: '4px 12px 8px' }}>Audio</div>
          <For each={ctl.audioTracks()}>
            {(t, i) => (
              <div class="btn list-item" classList={{ focused: menuIdx() === i() }} style={{ height: '64px', 'justify-content': 'space-between', background: 'transparent' }}>
                <span>{LANG[t.language?.toLowerCase() ?? ''] ?? (t.label || t.language)}</span>
                <span>{t.enabled ? '✓' : ''}</span>
              </div>
            )}
          </For>
        </div>
      </Show>

      <Show when={showUpNext() && !ctl.error()}>
        <div style={{ position: 'absolute', right: '96px', bottom: osd() ? '300px' : '96px', width: '600px', padding: '16px', 'border-radius': '16px', background: 'rgba(21,25,35,0.95)', 'box-shadow': '0 0 0 5px #F2F4F8', display: 'grid', 'grid-template-columns': '88px minmax(0, 1fr)', 'column-gap': '20px', 'align-items': 'center' }}>
          <div class="poster" style={{ position: 'relative', width: '88px', height: '132px' }}><Art src={upNext()!.poster} title="" /></div>
          <div style={{ display: 'grid', 'row-gap': '8px' }}>
            <div style={{ 'font-size': '20px', color: 'var(--accent)', 'font-weight': 600, 'letter-spacing': '1px' }}>A CONTINUACIÓN</div>
            <div style={{ 'font-family': 'var(--display)', 'font-size': '26px', 'font-weight': 600, 'line-height': 1.15 }}>{upNext()!.title}</div>
            <div class="muted" style={{ 'font-size': '20px' }}>{countdown() !== null ? `Empieza en ${countdown()} s · OK para verlo ya` : ctl.state() === 'ended' ? 'Pulsa OK para verlo' : 'Pulsa ▼ para verlo ya'}</div>
          </div>
        </div>
      </Show>
    </div>
  );
}
