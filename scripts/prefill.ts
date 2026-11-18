import type { Credentials } from '../src/config';

/**
 * Credentials baked into a build so the login screen is prefilled. Off unless IPTV_PREFILL=1
 * (scripts/tv.sh sets it for local installs), so ordinary builds never carry them.
 */
export function prefillFrom(env: Record<string, string | undefined>, readLocal: () => string | null): Credentials | null {
  if (env.IPTV_PREFILL !== '1') return null;
  const raw = readLocal();
  if (!raw) return null;
  const c = JSON.parse(raw) as Credentials;
  return { server: c.server, username: c.username, password: c.password };
}
