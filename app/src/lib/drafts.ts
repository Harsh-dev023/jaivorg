import { ApiError, api, NetworkError } from '../api/client';
import type { FoodForest, ForestFields } from '../api/types';
import { getJSON, setJSON } from './kv';
import { syncStore } from './store';

/**
 * Registration drafts are written to the phone first and then to the server, so a farmer can
 * fill the form with no signal and continue later on the same page.
 */
export interface LocalDraft {
  localId: string;
  serverId?: number;
  code?: string;
  data: Partial<ForestFields>;
  step: number;
  dirty: boolean;
  updatedAt: number;
  errors?: Record<string, string>;
  mode: 'register' | 'edit';
}

const KEY = 'jaivorg.drafts';
let syncing: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

async function all(): Promise<Record<string, LocalDraft>> {
  return getJSON<Record<string, LocalDraft>>(KEY, {});
}

async function write(drafts: Record<string, LocalDraft>) {
  await setJSON(KEY, drafts);
  const list = Object.values(drafts);
  syncStore.set({ pendingDrafts: list.filter((d) => d.dirty).length, draftErrors: list.filter((d) => d.errors && Object.keys(d.errors).length).length });
}

export async function getDraft(localId: string) {
  return (await all())[localId];
}

export async function listDrafts() {
  return Object.values(await all());
}

export async function putDraft(draft: LocalDraft) {
  const drafts = await all();
  drafts[draft.localId] = draft;
  await write(drafts);
}

export async function saveDraft(localId: string, data: Partial<ForestFields>, step: number, mode: LocalDraft['mode'] = 'register') {
  const drafts = await all();
  const prev = drafts[localId];
  drafts[localId] = { ...prev, localId, mode: prev?.mode ?? mode, data, step, dirty: true, updatedAt: Date.now() };
  await write(drafts);
  scheduleSync();
  return drafts[localId];
}

export async function removeDraft(localId: string) {
  const drafts = await all();
  delete drafts[localId];
  await write(drafts);
}

/** Drop empty strings so a half-typed number is sent as "not filled" instead of failing. */
export function toPayload(data: Partial<ForestFields>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (k === 'field_sketch' && typeof v === 'string' && v.startsWith('http')) continue;
    out[k] = v === '' && !['plot_address', 'location', 'land_type'].includes(k) ? null : v;
  }
  if (Array.isArray(out.plants)) {
    out.plants = (out.plants as any[])
      .filter((p) => p.plant && Number(p.count) > 0)
      .map(({ id, ...p }) => ({ ...p, count: Number(p.count) }));
  }
  // enums must be either a valid value or empty string, never null
  for (const k of ['land_type', 'slope_details', 'present_stage', 'water_source', 'irrigation_method', 'soil_type', 'wind_condition', 'compost_vendor', 'food_forest_type']) {
    if (out[k] === null) out[k] = '';
  }
  return out;
}

async function syncOne(d: LocalDraft): Promise<LocalDraft> {
  const body = { ...toPayload(d.data), ...(d.mode === 'register' ? { draft_step: Math.min(9, d.step + 1) } : {}) };
  try {
    const res = d.serverId
      ? await api.patch<FoodForest>(`/api/forests/${d.serverId}/`, body)
      : await api.post<FoodForest>('/api/forests/', body);
    return { ...d, serverId: res.id, code: res.code, dirty: false, errors: undefined };
  } catch (err) {
    if (err instanceof NetworkError) throw err;
    if (err instanceof ApiError && err.status === 400) return { ...d, dirty: false, errors: err.fieldErrors };
    if (err instanceof ApiError && err.status === 404) return { ...d, serverId: undefined };
    throw err;
  }
}

export function scheduleSync(delay = 800) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void syncDrafts(), delay);
}

export function syncDrafts(): Promise<void> {
  if (syncing) return syncing;
  syncing = (async () => {
    syncStore.set({ syncingDrafts: true });
    try {
      const drafts = await all();
      for (const d of Object.values(drafts)) {
        if (!d.dirty) continue;
        try {
          const updated = await syncOne(d);
          const latest = (await all())[d.localId];
          // keep edits typed while this request was in flight
          const merged = latest && latest.updatedAt > d.updatedAt ? { ...latest, serverId: updated.serverId, code: updated.code } : updated;
          const current = await all();
          current[d.localId] = merged;
          await write(current);
        } catch (err) {
          if (err instanceof NetworkError) break;
        }
      }
    } finally {
      syncStore.set({ syncingDrafts: false });
      syncing = null;
    }
  })();
  return syncing;
}

/** Waits for the draft to exist on the server (needed before submit or photo upload). */
export async function ensureSynced(localId: string): Promise<LocalDraft | undefined> {
  await syncDrafts();
  const d = await getDraft(localId);
  if (d?.dirty) {
    await syncDrafts();
    return getDraft(localId);
  }
  return d;
}
