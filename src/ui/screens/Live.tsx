import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import { useApp, prettyName } from '../context';
import { useKeys } from '../keys';
import { KEY } from '../../keys';
import { favorites, type FavKey } from '../../state/favorites';
import { watch } from '../../state/watch';
import { createPlayerController, type PlayerController } from '../../player/controller';
import { liveLists, zap } from '../live-data';
import { Art } from '../components/Poster';
import { perf } from '../../perf';
import type { Channel } from '../../catalog/model';

const ROW_H = 76;
const ROW_GAP = 10;
const VISIBLE_ROWS = 11;

export function Live(props: { channelId?: number }) {
  const app = useApp();
  let video!: HTMLVideoElement;
  let ctl: PlayerController | undefined;
  const lists = createMemo(() => { const c = app.sync.catalog(); return c ? liveLists(c, favorites.list()) : []; });
  const [region, setRegion] = createSignal<'cats' | 'channels'>('channels');
  const [catIdx, setCatIdx] = createSignal(0);
  const [chIdx, setChIdx] = createSignal(0);
  const [playing, setPlaying] = createSignal<Channel | null>(null);
  const [full, setFull] = createSignal(false);
  const [banner, setBanner] = createSignal(false);
  // ctl is created in onMount; this signal lets the template react once it exists.
  const [ready, setReady] = createSignal(false);
  let bannerTimer: ReturnType<typeof setTimeout> | undefined;
  let zapStart = 0;

  const list = () => lists()[catIdx()];
  const channels = () => list()?.channels ?? [];
  const favKey = (ch: Channel): FavKey => `live:${ch.id}`;

  function play(ch: Channel) {
    if (!ctl) return;
    setPlaying(ch);
    zapStart = performance.now();
    void ctl.play({ kind: 'live', channelId: ch.id });
    setBanner(true);
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => setBanner(false), 3000);
  }

  onMount(() => {
    const client = app.client();
    ctl = createPlayerController(video, {
      urlFor: (src, fmt) => (client && src.kind === 'live' ? client.liveUrl(src.channelId, fmt ?? 'm3u8') : ''),
      watch,
      setCatalogPaused: (p) => app.sync.setPaused(p),
    });
    setReady(true);
    video.addEventListener('playing', () => { if (zapStart) { perf.record('live zap', performance.now() - zapStart); zapStart = 0; } });
  });

  // Opened for a specific channel (favorite or search): select and start it as soon as the
  // channel lists exist (they may still be loading when the screen opens from the home snapshot).
  let pendingChannel = props.channelId;
  createEffect(() => {
    const ls = lists();
    if (pendingChannel == null || !ready() || !ls.length) return;
    const li = ls.findIndex((l) => l.channels.some((c) => c.id === pendingChannel));
    if (li < 0) return;
    const ci = ls[li].channels.findIndex((c) => c.id === pendingChannel);
    pendingChannel = undefined;
    setCatIdx(li);
    setChIdx(ci);
    play(ls[li].channels[ci]);
  });

  onCleanup(() => {
    clearTimeout(bannerTimer);
    if (ctl) { void ctl.stop(); ctl.dispose(); }
  });

  useKeys((e) => {
    const k = e.keyCode;
    if (full()) {
      const cur = playing();
      if ((k === KEY.CH_UP || k === KEY.UP || k === KEY.CH_DOWN || k === KEY.DOWN) && cur) {
        const next = zap(channels(), cur.id, k === KEY.CH_UP || k === KEY.UP ? -1 : 1);
        if (next) { setChIdx(channels().indexOf(next)); play(next); }
      } else if (k === KEY.GREEN && cur) void favorites.toggle(favKey(cur));
      else if (k === KEY.BACK) setFull(false);
      else if (k === KEY.OK) { setBanner(true); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => setBanner(false), 3000); }
      else return false;
      return true;
    }
    if (k === KEY.LEFT) setRegion('cats');
    else if (k === KEY.RIGHT) setRegion('channels');
    else if (k === KEY.UP || k === KEY.DOWN || k === KEY.CH_UP || k === KEY.CH_DOWN) {
      const d = k === KEY.UP || k === KEY.CH_UP ? -1 : 1;
      if (region() === 'cats') { setCatIdx(Math.max(0, Math.min(lists().length - 1, catIdx() + d))); setChIdx(0); }
      else setChIdx(Math.max(0, Math.min(channels().length - 1, chIdx() + d)));
    } else if (k === KEY.OK) {
      if (region() === 'cats') { setRegion('channels'); return true; }
      const ch = channels()[chIdx()];
      if (!ch) return true;
      if (playing()?.id === ch.id && !ctl?.error()) setFull(true);
      else play(ch);
    } else if (k === KEY.GREEN) {
      const ch = channels()[chIdx()];
      if (ch) void favorites.toggle(favKey(ch));
    } else return false;
    return true;
  });

  const first = () => Math.max(0, Math.min(chIdx() - 4, channels().length - VISIBLE_ROWS));
  const visible = createMemo(() => channels().slice(first(), first() + VISIBLE_ROWS));

  const videoStyle = () => (full()
    ? { left: '0px', top: '0px', width: '1920px', height: '1080px', 'border-radius': '0px' }
    : { left: '1100px', top: '196px', width: '724px', height: '407px', 'border-radius': '16px' });

  return (
    <div class="screen" style={{ background: full() ? '#000' : undefined }}>
      <Show when={!full()}>
        <h1 style={{ position: 'absolute', left: '96px', top: '110px', margin: 0, 'font-family': 'var(--display)', 'font-size': '44px' }}>TV en directo</h1>
        <div style={{ position: 'absolute', left: '96px', top: '196px', width: '340px', display: 'grid', 'row-gap': '8px' }}>
          <For each={lists().slice(Math.max(0, catIdx() - 8), Math.max(0, catIdx() - 8) + 11)}>
            {(l) => {
              const i = () => lists().indexOf(l);
              return (
                <div class="btn list-item" classList={{ focused: region() === 'cats' && catIdx() === i() }} style={{ height: '64px', 'justify-content': 'start', padding: '0 20px', 'font-size': '24px', background: catIdx() === i() ? 'var(--surface-2)' : 'transparent', color: catIdx() === i() ? 'var(--text)' : 'var(--muted)' }}>
                  {l.id === 'fav' ? '★ Favoritos' : prettyName(l.name)}
                </div>
              );
            }}
          </For>
        </div>
        <div style={{ position: 'absolute', left: '484px', top: '196px', width: '580px', height: `${VISIBLE_ROWS * (ROW_H + ROW_GAP)}px`, overflow: 'hidden' }}>
          <For each={visible()}>
            {(ch, i) => {
              const idx = () => first() + i();
              return (
                <div class="btn list-item" classList={{ focused: region() === 'channels' && chIdx() === idx() }} style={{ position: 'absolute', left: 0, right: 0, top: `${i() * (ROW_H + ROW_GAP)}px`, height: `${ROW_H}px`, padding: '0 18px', 'justify-content': 'start', 'column-gap': '18px', background: playing()?.id === ch.id ? 'var(--surface-2)' : 'var(--surface-3)' }}>
                  <span class="muted" style={{ width: '56px', 'font-size': '22px', 'font-weight': 400 }}>{ch.num}</span>
                  <div class="logo" style={{ position: 'relative', width: '72px', height: '48px', 'border-radius': '8px', overflow: 'hidden', background: '#2B2F3A' }}><Art src={ch.logo} title="" /></div>
                  <span style={{ 'font-size': '24px', 'white-space': 'nowrap', overflow: 'hidden', 'text-overflow': 'ellipsis', 'max-width': '330px' }}>{ch.name}</span>
                  <Show when={favorites.has(favKey(ch))}><span style={{ color: 'var(--accent)' }}>★</span></Show>
                </div>
              );
            }}
          </For>
        </div>
        <div style={{ position: 'absolute', left: '1100px', top: '196px', width: '724px', height: '407px', 'border-radius': '16px', background: '#1D2433' }} />
        <div style={{ position: 'absolute', left: '1100px', top: '630px', width: '724px', display: 'grid', 'row-gap': '12px' }}>
          <div style={{ 'font-family': 'var(--display)', 'font-size': '36px', 'font-weight': 700 }}>{playing()?.name ?? 'Elige un canal'}</div>
          <div class="muted" style={{ 'font-size': '22px' }}>OK pantalla completa · CH+/CH− cambiar canal · Verde favorito</div>
        </div>
      </Show>
      <video ref={video} style={{ position: 'absolute', background: '#000', ...videoStyle() }} />
      <Show when={ready() && playing() && ctl!.error()}>
        <div style={{ position: 'absolute', ...videoStyle(), display: 'grid', 'align-content': 'center', 'justify-items': 'center', 'font-size': full() ? '34px' : '26px', 'text-align': 'center', padding: '24px' }}>Canal no disponible ahora mismo</div>
      </Show>
      <Show when={ready() && playing() && !ctl!.error() && ctl!.state() === 'loading'}>
        <div class="muted" style={{ position: 'absolute', ...videoStyle(), display: 'grid', 'align-content': 'center', 'justify-items': 'center', 'font-size': '26px' }}>Cargando…</div>
      </Show>
      <Show when={full() && banner() && playing()}>
        <div style={{ position: 'absolute', left: '96px', bottom: '72px', padding: '20px 28px', 'border-radius': '16px', background: 'rgba(21,25,35,0.92)', display: 'grid', 'grid-auto-flow': 'column', 'align-items': 'center', 'column-gap': '20px' }}>
          <span style={{ 'font-size': '30px', color: 'var(--muted)' }}>{playing()!.num}</span>
          <span style={{ 'font-family': 'var(--display)', 'font-size': '34px', 'font-weight': 700 }}>{playing()!.name}</span>
          <Show when={favorites.has(favKey(playing()!))}><span style={{ color: 'var(--accent)', 'font-size': '30px' }}>★</span></Show>
          <span style={{ padding: '4px 12px', 'border-radius': '8px', background: 'var(--live)', 'font-size': '18px', 'font-weight': 700 }}>EN DIRECTO</span>
        </div>
      </Show>
    </div>
  );
}
