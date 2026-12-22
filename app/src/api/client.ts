import { API_URL } from '../config';
import { secure } from '../lib/kv';
import type { AuthResponse } from './types';

const ACCESS = 'jaivorg.access';
const REFRESH = 'jaivorg.refresh';

let accessToken: string | null = null;
let refreshToken: string | null = null;
let onSignedOut: (() => void) | null = null;
let refreshing: Promise<boolean> | null = null;

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(status: number, data: any) {
    super(typeof data?.detail === 'string' ? data.detail : `Request failed (${status})`);
    this.status = status;
    this.data = data;
  }
  /** Field-level messages from DRF, e.g. { phone: 'Phone number must be exactly 10 digits.' } */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    if (this.data && typeof this.data === 'object') {
      for (const [k, v] of Object.entries(this.data)) {
        if (k === 'detail' || k === 'code') continue;
        out[k] = Array.isArray(v) ? String(typeof v[0] === 'object' ? JSON.stringify(v[0]) : v[0]) : String(v);
      }
    }
    return out;
  }
}

export class NetworkError extends Error {
  constructor() {
    super('No connection');
  }
}

export async function loadTokens() {
  accessToken = await secure.get(ACCESS);
  refreshToken = await secure.get(REFRESH);
  return Boolean(refreshToken);
}

export async function saveTokens(auth: Pick<AuthResponse, 'access' | 'refresh'>) {
  accessToken = auth.access;
  refreshToken = auth.refresh;
  await secure.set(ACCESS, auth.access);
  await secure.set(REFRESH, auth.refresh);
}

export async function clearTokens() {
  accessToken = null;
  refreshToken = null;
  await secure.remove(ACCESS);
  await secure.remove(REFRESH);
}

export function getRefreshToken() {
  return refreshToken;
}

export function setSignedOutHandler(fn: () => void) {
  onSignedOut = fn;
}

type Query = Record<string, string | number | boolean | (string | number)[] | null | undefined>;

export function buildQuery(query?: Query) {
  if (!query) return '';
  const parts: string[] = [];
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue;
    const values = Array.isArray(v) ? v : [v];
    for (const item of values) parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(item))}`);
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

async function tryRefresh(): Promise<boolean> {
  if (!refreshToken) return false;
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${API_URL}/api/auth/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh: refreshToken }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        await saveTokens({ access: data.access, refresh: data.refresh ?? refreshToken });
        return true;
      } catch {
        return false;
      } finally {
        setTimeout(() => (refreshing = null), 0);
      }
    })();
  }
  return refreshing;
}

export interface RequestOptions {
  body?: unknown;
  query?: Query;
  auth?: boolean;
}

export async function request<T = any>(method: string, path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.auth !== false && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}${buildQuery(opts.query)}`, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new NetworkError();
  }
  if (res.status === 401 && opts.auth !== false && !retried) {
    if (await tryRefresh()) return request<T>(method, path, opts, true);
    await clearTokens();
    onSignedOut?.();
  }
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return { detail: text.slice(0, 200) };
  }
}

export const api = {
  get: <T = any>(path: string, query?: Query) => request<T>('GET', path, { query }),
  post: <T = any>(path: string, body?: unknown) => request<T>('POST', path, { body: body ?? {} }),
  patch: <T = any>(path: string, body: unknown) => request<T>('PATCH', path, { body }),
  put: <T = any>(path: string, body: unknown) => request<T>('PUT', path, { body }),
  del: <T = any>(path: string) => request<T>('DELETE', path),
};

export function errorMessage(err: unknown, fallback: string) {
  if (err instanceof ApiError) {
    if (err.data?.detail) return String(err.data.detail);
    const first = Object.values(err.fieldErrors)[0];
    return first || fallback;
  }
  if (err instanceof NetworkError) return fallback;
  return fallback;
}
