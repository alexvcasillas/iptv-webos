export interface Credentials {
  server: string;
  username: string;
  password: string;
}

const KEY = 'iptv.creds';

function clean(c: Credentials): Credentials {
  return { server: c.server.trim().replace(/\/+$/, ''), username: c.username.trim(), password: c.password };
}

function prefill(): Credentials | null {
  return typeof __PREFILL__ !== 'undefined' && __PREFILL__ ? clean(__PREFILL__) : null;
}

export function loadCredentials(): Credentials | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return clean(JSON.parse(raw));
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
