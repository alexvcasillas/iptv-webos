import { describe, expect, it } from 'vitest';
import { bannerText, blockingMessage } from '../../src/ui/status';

describe('sync status messages', () => {
  it('offline with a cached copy: non-blocking banner', () => {
    expect(bannerText('offline', true)).toBe('Sin conexión con el servidor · mostrando la última copia');
    expect(blockingMessage('offline', true)).toBeNull();
  });
  it('offline without any copy: blocking message with retry, no "última copia" banner', () => {
    expect(bannerText('offline', false)).toBeNull();
    expect(blockingMessage('offline', false)).toEqual({ text: 'No se puede conectar con el servidor', action: 'Pulsa OK para reintentar' });
  });
  it('auth error: banner with a cache, blocking message pointing to login without', () => {
    expect(bannerText('auth-error', true)).toBe('Revisa tu usuario y contraseña');
    expect(blockingMessage('auth-error', false)).toEqual({ text: 'Usuario o contraseña incorrectos, o la suscripción ha caducado', action: 'Pulsa OK para cambiarlos' });
  });
  it('nothing to show when idle or refreshing', () => {
    expect(bannerText('idle', true)).toBeNull();
    expect(bannerText('refreshing', false)).toBeNull();
    expect(blockingMessage('refreshing', false)).toBeNull();
  });
});
