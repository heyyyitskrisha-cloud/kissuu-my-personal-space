const CSRF_HEADER = { 'X-Requested-With': 'kissuu-web' };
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
  '/api/vault',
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

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...CSRF_HEADER,
    ...(!isFormData && options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (networkErr) {
    if (isCacheableGet(path, options.method)) {
      try {
        const cached = localStorage.getItem(OFFLINE_PREFIX + path);
        if (cached) return JSON.parse(cached) as T;
      } catch {
        // Ignore corrupt cache
      }
    }
    throw networkErr;
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const msg =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  if (isCacheableGet(path, options.method) && contentType.includes('application/json')) {
    try {
      localStorage.setItem(OFFLINE_PREFIX + path, JSON.stringify(data));
    } catch {
      // Ignore quota exceeded
    }
  }
  return data as T;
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
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });
    return request<{ url: string; name: string; type: string }>('/api/uploads', {
      method: 'POST',
      body: JSON.stringify({ dataUrl, name: file.name, type: file.type, category }),
    });
  },
};
