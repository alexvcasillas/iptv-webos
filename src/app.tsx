import { createMemo, createSignal, Match, onCleanup, onMount, Show, Switch, For } from 'solid-js';
import { loadCredentials, saveCredentials, type Credentials } from './config';
import { createCatalogSync } from './catalog/sync';
import { workerFetchAndNormalize } from './catalog/fetch';
import { groupWorks } from './catalog/versions';
import { createRouter } from './nav/router';
import { createClient, type XtreamClient } from './xtream/client';
import { buildSearchIndex, type SearchIndex } from './search/search';
import type { Catalog } from './catalog/model';
import { Search } from './ui/screens/Search';
import { Category } from './ui/screens/Category';
import { MovieDetail } from './ui/screens/MovieDetail';
import { SeriesDetail } from './ui/screens/SeriesDetail';
import { Player } from './ui/screens/Player';
import { Live } from './ui/screens/Live';
import { bannerText } from './ui/status';
import type { Route } from './nav/router';
import { favorites } from './state/favorites';
import { KEY } from './keys';
import { perf } from './perf';
import { AppContext, type AppCtx } from './ui/context';
import { dispatchKey } from './ui/keys';
import { Home } from './ui/screens/Home';
import { Login } from './ui/screens/Login';

function Clock() {
  const fmt = () => new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const [now, setNow] = createSignal(fmt());
  const t = setInterval(() => setNow(fmt()), 15000);
  onCleanup(() => clearInterval(t));
  return <div class="clock">{now()}</div>;
}

export function App() {
  let creds = loadCredentials();
  const [client, setClient] = createSignal<XtreamClient | null>(creds ? createClient(creds) : null);
  const router = createRouter(creds ? { name: 'home' } : { name: 'login' });
  const sync = createCatalogSync(() => workerFetchAndNormalize(creds!));
  const works = createMemo(() => {
    const c = sync.catalog();
    if (!c) return [];
    const t0 = performance.now();
    const w = groupWorks(c.movies);
    perf.record('group-works', performance.now() - t0);
    return w;
  });
  const worksByKey = createMemo(() => new Map(works().map((w) => [w.key, w])));

  const [toastMsg, setToastMsg] = createSignal('');
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const toast = (m: string) => { setToastMsg(m); clearTimeout(toastTimer); toastTimer = setTimeout(() => setToastMsg(''), 2500); };
  const [showPerf, setShowPerf] = createSignal(false);

  let indexCache: { catalog: Catalog; ix: SearchIndex } | null = null;

  const ctx: AppCtx = {
    router, sync, client, works,
    workByKey: (k) => worksByKey().get(k),
    searchIndex() {
      const c = sync.catalog();
      if (!c) return null;
      if (!indexCache || indexCache.catalog !== c) {
        const t0 = performance.now();
        indexCache = { catalog: c, ix: buildSearchIndex(c) };
        perf.record('search-index', performance.now() - t0);
      }
      return indexCache.ix;
    },
    toast,
    login(c: Credentials) {
      saveCredentials(c);
      creds = c;
      setClient(createClient(c));
      void sync.start();
      router.reset({ name: 'home' });
    },
  };

  onMount(() => {
    void favorites.load();
    perf.record('app-mounted', performance.now());
    // Let the home screen paint from its snapshot first; loading the full catalog blocks for ~1 s.
    if (creds) setTimeout(() => void sync.start().then(() => perf.record('catalog-ready', performance.now())), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.keyCode === KEY.BLUE) { setShowPerf(!showPerf()); e.preventDefault(); return; }
      const t0 = performance.now();
      if (dispatchKey(e)) {
        e.preventDefault();
        // Time from key press to the next painted frame (budget: one frame).
        requestAnimationFrame(() => requestAnimationFrame(() => perf.record('key→frame', performance.now() - t0)));
        return;
      }
      if (e.keyCode === KEY.BACK) {
        e.preventDefault();
        const r = router.back();
        if (r === 'exit-armed') toast('Pulsa Atrás otra vez para salir');
        else if (r === 'exit') window.close();
      }
    };
    document.addEventListener('keydown', onKey);
    onCleanup(() => document.removeEventListener('keydown', onKey));
  });

  const route = () => router.current();
  // Narrowed route for <Match keyed>: a new route object remounts the screen (e.g. saga → next film).
  const as = <N extends Route['name']>(name: N) => {
    const r = route();
    return r.name === name ? (r as Extract<Route, { name: N }>) : undefined;
  };
  const banner = () => bannerText(sync.status(), !!sync.catalog()) ?? '';

  return (
    <AppContext.Provider value={ctx}>
      <Show when={route().name !== 'player' && route().name !== 'live'}>
        <div class="header"><div class="wordmark">IPTV</div><Clock /></div>
      </Show>
      <Show when={banner() && route().name !== 'player' && route().name !== 'login'}>
        <div class="banner">{banner()}</div>
      </Show>
      <Switch>
        <Match when={route().name === 'login'}><Login /></Match>
        <Match when={route().name === 'home'}><Home /></Match>
        <Match when={route().name === 'search'}><Search /></Match>
        <Match when={as('category')} keyed>{(r) => <Category kind={r.kind} categoryId={r.categoryId} />}</Match>
        <Match when={as('movie')} keyed>{(r) => <MovieDetail workKey={r.workKey} />}</Match>
        <Match when={as('series')} keyed>{(r) => <SeriesDetail seriesId={r.seriesId} />}</Match>
        <Match when={as('player')} keyed>{(r) => <Player source={r.source} />}</Match>
        <Match when={as('live')} keyed>{(r) => <Live channelId={r.channelId} />}</Match>
      </Switch>
      <Show when={toastMsg()}><div class="toast">{toastMsg()}</div></Show>
      <Show when={showPerf()}>
        <div class="perf"><For each={perf.measures()}>{(m) => <div>{`${m.name.padEnd(18)} ${m.ms} ms`}</div>}</For></div>
      </Show>
    </AppContext.Provider>
  );
}
