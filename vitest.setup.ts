import 'fake-indexeddb/auto';

// Node ≥ 25 defines its own (disabled) localStorage global that shadows jsdom's. Restore jsdom's.
const dom = (globalThis as unknown as { jsdom?: { window: Window } }).jsdom;
if (dom && typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', { value: dom.window.localStorage, configurable: true });
}
