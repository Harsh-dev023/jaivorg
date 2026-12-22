import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';

import { syncDrafts } from './drafts';
import { syncStore } from './store';
import { initUploadQueue, processQueue } from './uploadQueue';

let started = false;

/** Runs pending draft saves and photo uploads whenever the phone gets a connection back. */
export function startBackgroundSync() {
  if (started) return;
  started = true;
  void initUploadQueue();
  let wasOnline = true;
  NetInfo.addEventListener((state) => {
    const online = Boolean(state.isConnected && state.isInternetReachable !== false);
    syncStore.set({ online });
    if (online && !wasOnline) flush();
    wasOnline = online;
  });
  AppState.addEventListener('change', (s) => s === 'active' && flush());
  flush();
}

export function flush() {
  void syncDrafts().then(() => processQueue());
}
