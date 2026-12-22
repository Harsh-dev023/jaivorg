import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { ApiError, api, NetworkError } from '../api/client';
import { getJSON, setJSON } from './kv';
import { syncStore } from './store';
import { compressImage, uploadToStorage } from './upload';

/**
 * Forest photos wait here until they reach the server. The compressed file is copied into the
 * app's document folder so the queue survives the app being closed with no signal.
 */
export interface QueuedPhoto {
  id: string;
  forestId: number;
  stage: string;
  slot: number;
  uri: string;
  createdAt: number;
  error?: string;
  attempts: number;
}

const KEY = 'jaivorg.uploadQueue';
let running: Promise<void> | null = null;
const listeners = new Set<(forestId: number) => void>();

export function onPhotoUploaded(fn: (forestId: number) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function load() {
  return getJSON<QueuedPhoto[]>(KEY, []);
}

async function save(items: QueuedPhoto[]) {
  await setJSON(KEY, items);
  publish(items);
}

function publish(items: QueuedPhoto[]) {
  const prev = syncStore.get().uploads;
  const uploads: typeof prev = {};
  for (const it of items) {
    uploads[it.id] = prev[it.id]?.status === 'uploading' ? prev[it.id] : { progress: 0, status: it.error ? 'failed' : 'queued', error: it.error };
  }
  syncStore.set({ uploads });
}

export async function queuedPhotos(forestId?: number) {
  const items = await load();
  return forestId ? items.filter((i) => i.forestId === forestId) : items;
}

async function persistFile(uri: string, id: string) {
  if (Platform.OS === 'web') return uri;
  const dir = new Directory(Paths.document, 'upload-queue');
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = new File(dir, `${id}.jpg`);
  await new File(uri).copy(dest);
  return dest.uri;
}

export async function enqueuePhoto(forestId: number, stage: string, slot: number, pickedUri: string, width?: number) {
  const compressed = await compressImage(pickedUri, width);
  const id = `${forestId}-${stage}-${slot}-${Date.now()}`;
  const uri = await persistFile(compressed, id);
  // a newer picture for the same slot replaces the older queued one
  const items = (await load()).filter((i) => !(i.forestId === forestId && i.stage === stage && i.slot === slot));
  items.push({ id, forestId, stage, slot, uri, createdAt: Date.now(), attempts: 0 });
  await save(items);
  void processQueue();
  return id;
}

export async function retryFailed() {
  const items = (await load()).map((i) => ({ ...i, error: undefined }));
  await save(items);
  return processQueue();
}

function setProgress(id: string, progress: number, status: 'uploading' | 'queued' | 'failed', error?: string) {
  syncStore.set((s) => ({ uploads: { ...s.uploads, [id]: { progress, status, error } } }));
}

export function processQueue(): Promise<void> {
  if (running) return running;
  running = (async () => {
    try {
      for (const item of await load()) {
        if (item.error) continue;
        try {
          setProgress(item.id, 0, 'uploading');
          const key = await uploadToStorage(item.uri, 'forest_photo', (p) => setProgress(item.id, p, 'uploading'));
          await api.post(`/api/forests/${item.forestId}/photos/`, { stage: item.stage, slot: item.slot, key, taken_at: new Date(item.createdAt).toISOString() });
          await save((await load()).filter((i) => i.id !== item.id));
          if (Platform.OS !== 'web') {
            try {
              new File(item.uri).delete();
            } catch {}
          }
          listeners.forEach((l) => l(item.forestId));
        } catch (err) {
          if (err instanceof NetworkError) {
            setProgress(item.id, 0, 'queued');
            break; // no signal: try again when the connection returns
          }
          const message = err instanceof ApiError ? err.message : (err as Error).message;
          const items = (await load()).map((i) => (i.id === item.id ? { ...i, error: message, attempts: i.attempts + 1 } : i));
          await save(items);
        }
      }
    } finally {
      running = null;
    }
  })();
  return running;
}

export async function initUploadQueue() {
  publish(await load());
}
