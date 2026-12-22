import { useSyncExternalStore } from 'react';

/** Minimal observable store; enough for sync status without another dependency. */
export function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(patch: Partial<T> | ((s: T) => Partial<T>)) {
      const next = typeof patch === 'function' ? patch(state) : patch;
      state = { ...state, ...next };
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    use<S>(selector: (s: T) => S): S {
      // eslint-disable-next-line react-hooks/rules-of-hooks
      return useSyncExternalStore(this.subscribe, () => selector(state), () => selector(state));
    },
  };
}

export interface SyncState {
  online: boolean;
  pendingDrafts: number;
  syncingDrafts: boolean;
  draftErrors: number;
  uploads: Record<string, { progress: number; status: 'queued' | 'uploading' | 'failed'; error?: string }>;
}

export const syncStore = createStore<SyncState>({
  online: true,
  pendingDrafts: 0,
  syncingDrafts: false,
  draftErrors: 0,
  uploads: {},
});
