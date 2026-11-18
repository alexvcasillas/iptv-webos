import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('config', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
    vi.stubGlobal('__PREFILL__', { server: 'https://a', username: 'u', password: 'p' });
  });

  it('prefers saved credentials over prefill', async () => {
    localStorage.setItem('iptv.creds', JSON.stringify({ server: 'https://b', username: 'u2', password: 'p2' }));
    const { loadCredentials } = await import('../src/config');
    expect(loadCredentials()?.server).toBe('https://b');
  });

  it('falls back to prefill', async () => {
    const { loadCredentials } = await import('../src/config');
    expect(loadCredentials()?.server).toBe('https://a');
  });

  it('strips trailing slash', async () => {
    const { saveCredentials, loadCredentials } = await import('../src/config');
    saveCredentials({ server: 'https://x:8443/', username: 'u', password: 'p' });
    expect(loadCredentials()?.server).toBe('https://x:8443');
  });

  it('returns null with nothing saved and no prefill', async () => {
    vi.stubGlobal('__PREFILL__', null);
    const { loadCredentials } = await import('../src/config');
    expect(loadCredentials()).toBeNull();
  });

  it('adds http:// to a bare host and keeps an explicit scheme', async () => {
    const { saveCredentials, loadCredentials } = await import('../src/config');
    saveCredentials({ server: ' my.host:8080 ', username: 'u', password: 'p' });
    expect(loadCredentials()?.server).toBe('http://my.host:8080');
    saveCredentials({ server: 'HTTPS://x:8443', username: 'u', password: 'p' });
    expect(loadCredentials()?.server).toBe('HTTPS://x:8443');
  });
});
