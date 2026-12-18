export interface Credentials {
  server: string;
  username: string;
  password: string;
}

const KEY = 'iptv.creds';

function clean(c: Credentials): Credentials {
  let server = c.server.trim().replace(/\/+$/, '');
  if (server && !/^[a-z][a-z0-9+.-]*:\/\//i.test(server)) server = `http://${server}`; // Xtream default
  return { server, username: c.username.trim(), password: c.password };
}

function prefill(): Credentials | null {
  return typeof __PREFILL__ !== 'undefined' && __PREFILL__ ? clean(__PREFILL__) : null;
}

export function loadCredentials(): Credentials | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = clean(JSON.parse(raw));
      // A build with prefill for the same user carries the current server (e.g. the provider moved port).
      const pre = prefill();
      return pre && pre.username === saved.username ? pre : saved;
    }
  } catch {
    // corrupted or unavailable storage: fall through to prefill
  }
  return prefill();
}

export function saveCredentials(c: Credentials): void {
  localStorage.setItem(KEY, JSON.stringify(clean(c)));
}

export function clearCredentials(): void {
  localStorage.removeItem(KEY);
}
