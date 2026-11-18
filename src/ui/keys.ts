import { onCleanup } from 'solid-js';

/** Return true when the key was handled. */
export type KeyHandler = (e: KeyboardEvent) => boolean | void;

let stack: KeyHandler[] = [];

/** Register a key handler for the lifetime of the calling component. The newest one gets keys first. */
export function useKeys(handler: KeyHandler): void {
  stack.push(handler);
  onCleanup(() => { stack = stack.filter((h) => h !== handler); });
}

export function dispatchKey(e: KeyboardEvent): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i](e) === true) return true;
  }
  return false;
}
