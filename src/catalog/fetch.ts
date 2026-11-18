import type { Credentials } from '../config';
import { AuthError, NetworkError } from '../xtream/client';
import type { Catalog } from './model';
// Inline worker (blob URL): webOS serves the app from file://, where separate worker files can be refused.
import CatalogWorker from './worker?worker&inline';

type Reply = { ok: true; catalog: Catalog } | { ok: false; name: string; message: string };

export function workerFetchAndNormalize(c: Credentials): Promise<Catalog> {
  return new Promise((resolve, reject) => {
    const w = new CatalogWorker();
    w.onmessage = (e: MessageEvent<Reply>) => {
      w.terminate();
      const r = e.data;
      if (r.ok) resolve(r.catalog);
      else reject(r.name === 'AuthError' ? new AuthError(r.message) : new NetworkError(r.message));
    };
    w.onerror = (e) => { w.terminate(); reject(new NetworkError(e.message || 'worker error')); };
    w.postMessage(c);
  });
}
