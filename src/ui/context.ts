import { createContext, useContext, type Accessor } from 'solid-js';
import type { Credentials } from '../config';
import type { CatalogSync } from '../catalog/sync';
import type { Work } from '../catalog/model';
import type { Router } from '../nav/router';
import type { XtreamClient } from '../xtream/client';
import type { SearchIndex } from '../search/search';

export interface AppCtx {
  router: Router;
  sync: CatalogSync;
  client: Accessor<XtreamClient | null>;
  works: Accessor<Work[]>;
  workByKey(key: string): Work | undefined;
  /** Built lazily once per catalog version; null until the catalog has loaded. */
  searchIndex(): SearchIndex | null;
  toast(message: string): void;
  login(c: Credentials): void;
}

export const AppContext = createContext<AppCtx>();

export function useApp(): AppCtx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('AppContext missing');
  return ctx;
}

/** "CINE ESTRENOS" → "Cine estrenos" */
export function prettyName(name: string): string {
  const lower = name.toLocaleLowerCase('es');
  return lower.charAt(0).toLocaleUpperCase('es') + lower.slice(1);
}
