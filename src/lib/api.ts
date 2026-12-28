import { dispatchFirestoreRequest } from './firestoreStore';
import { prepareFileForCloud } from './mediaUtils';

const OFFLINE_PREFIX = 'kissuu_cache_v1:';
const CACHEABLE_GET_PREFIXES = [
  '/api/dashboard',
  '/api/diary',
  '/api/office/',
  '/api/tasks',
  '/api/events',
  '/api/moods',
  '/api/memories',
  '/api/goals',
  '/api/habits',
  '/api/notes',
  '/api/future-letters',
  '/api/self-care',
  '/api/recycle-bin',
  '/api/reports/',
];

function isCacheableGet(path: string, method?: string): boolean {
  if ((method || 'GET').toUpperCase() !== 'GET') return false;
  return CACHEABLE_GET_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export function clearOfflineCache(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(OFFLINE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// No-ops preserved for App.tsx compatibility — everything now runs purely via Firebase Auth + Cloud Firestore.
export async function syncCloudSessionCookie(): Promise<void> {
  return;
}

export async function clearCloudSessionCookie(): Promise<void> {
  return;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const parsedBody =
    typeof options.body === 'string' && options.body.trim().startsWith('{')
      ? (JSON.parse(options.body) as Record<string, unknown>)
      : undefined;

  try {
    const firestoreResult = await dispatchFirestoreRequest<T>(method, path, parsedBody);
    if (firestoreResult !== undefined) {
      if (isCacheableGet(path, method)) {
        try {
          localStorage.setItem(OFFLINE_PREFIX + path, JSON.stringify(firestoreResult));
        } catch {
          // Ignore quota exceeded
        }
      }
      return firestoreResult;
    }
  } catch (err) {
    if (isCacheableGet(path, method)) {
      try {
        const cached = localStorage.getItem(OFFLINE_PREFIX + path);
        if (cached) return JSON.parse(cached) as T;
      } catch {
        // Ignore corrupt cache
      }
    }
    throw err;
  }

  throw new ApiError(`Unsupported action: ${method} ${path}`, 404);
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PUT', body: body !== undefined ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: async (file: File, category = 'General'): Promise<{ url: string; name: string; type: string }> => {
    const isAvatar = category === '__avatar__';
    const prepared = await prepareFileForCloud(file, { isAvatar });
    if (isAvatar) {
      return { url: prepared.dataUrl, name: prepared.name, type: prepared.mimeType };
    }
    return request<{ url: string; name: string; type: string }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({
        dataUrl: prepared.dataUrl,
        name: prepared.name,
        type: prepared.mimeType,
        sizeBytes: prepared.sizeBytes,
        category,
      }),
    });
  },
};
