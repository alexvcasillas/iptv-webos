import type { SyncStatus } from '../catalog/sync';

/** Non-blocking banner shown over screens that have catalog data. */
export function bannerText(status: SyncStatus, hasCatalog: boolean): string | null {
  if (!hasCatalog) return null;
  if (status === 'offline') return 'Sin conexión con el servidor · mostrando la última copia';
  if (status === 'auth-error') return 'Revisa tu usuario y contraseña';
  return null;
}

/** Full-screen message when there is nothing to show at all. */
export function blockingMessage(status: SyncStatus, hasCatalog: boolean): { text: string; action: string } | null {
  if (hasCatalog) return null;
  if (status === 'offline') return { text: 'No se puede conectar con el servidor', action: 'Pulsa OK para reintentar' };
  if (status === 'auth-error') return { text: 'Usuario o contraseña incorrectos, o la suscripción ha caducado', action: 'Pulsa OK para cambiarlos' };
  return null;
}
