/// <reference lib="webworker" />
// Fetches the provider lists and normalizes them off the UI thread.
import { createClient } from '../xtream/client';
import { normalizeCatalog } from './normalize';
import type { Credentials } from '../config';

self.onmessage = async (e: MessageEvent<Credentials>) => {
  try {
    const raw = await createClient(e.data).lists();
    self.postMessage({ ok: true, catalog: normalizeCatalog(raw, Date.now()) });
  } catch (err) {
    const error = err as Error;
    self.postMessage({ ok: false, name: error?.name || 'Error', message: error?.message || String(err) });
  }
};
