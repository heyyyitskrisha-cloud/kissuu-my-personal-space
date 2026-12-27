import { auth } from './firebase';
import {
  buildAuthorizedAIContext,
  dispatchFirestoreRequest,
  getAIChatHistory,
  getUserAIPersona,
  saveAIChatTurn,
} from './firestoreStore';
import { prepareFileForCloud } from './mediaUtils';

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

const SERVER_ONLY_PREFIXES = [
  '/api/ai/generate',
  '/api/ai/format-diary',
  '/api/ai/assist',
];

function isCacheableGet(path: string, method?: string): boolean {
  if ((method || 'GET').toUpperCase() !== 'GET') return false;
  return CACHEABLE_GET_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function isServerRoute(path: string): boolean {
  return SERVER_ONLY_PREFIXES.some((prefix) => path.startsWith(prefix));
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

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

// Kept as lightweight no-ops for static Vercel hosting (all files now live privately in Cloud Firestore)
export async function syncCloudSessionCookie(): Promise<void> {
  return;
}

export async function clearCloudSessionCookie(): Promise<void> {
  return;
}

async function serverRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const bearer = await getBearerHeader();
  const headers: Record<string, string> = {
    ...CSRF_HEADER,
    ...bearer,
    ...(!isFormData && options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
      credentials: 'same-origin',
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

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const parsedBody =
    typeof options.body === 'string' && options.body.trim().startsWith('{')
      ? (JSON.parse(options.body) as Record<string, unknown>)
      : undefined;

  // KISSUU AI chat: stores history privately in Firestore & calls Vercel Serverless Gemini function
  if (path === '/api/ai/chat' && method === 'POST' && parsedBody) {
    const conversationId = Number(parsedBody.conversationId);
    const message = String(parsedBody.message || '').trim();
    const useMemory = Boolean(parsedBody.useMemory);
    const [history, persona, extraContext] = await Promise.all([
      getAIChatHistory(conversationId),
      getUserAIPersona(),
      useMemory ? buildAuthorizedAIContext() : Promise.resolve(undefined),
    ]);

    const reply = await serverRequest<{ text: string; provider: string }>('/api/ai/generate', {
      method: 'POST',
      body: JSON.stringify({
        message,
        history,
        extraContext,
        userName: persona.userName,
        language: persona.language,
        persona: persona.persona,
      }),
    });

    const saved = await saveAIChatTurn(conversationId, message, reply.text);
    return {
      userMessage: saved.userMessage,
      assistantMessage: saved.assistantMessage,
      provider: reply.provider,
    } as T;
  }

  // Enrich format-diary & assist calls with user's Firestore AI persona/context
  if ((path === '/api/ai/format-diary' || path === '/api/ai/assist') && method === 'POST' && parsedBody) {
    const persona = await getUserAIPersona();
    const extraContext =
      path === '/api/ai/assist' && parsedBody.useMemory ? await buildAuthorizedAIContext() : undefined;
    return serverRequest<T>(path, {
      ...options,
      body: JSON.stringify({
        ...parsedBody,
        userName: persona.userName,
        language: persona.language,
        persona: persona.persona,
        ...(extraContext ? { extraContext } : {}),
      }),
    });
  }

  if (isServerRoute(path)) {
    return serverRequest<T>(path, options);
  }

  // Route all personal diary, planner, office, mood, memory, vault, notes, reports & backup to Cloud Firestore
  try {
    const firestoreResult = await dispatchFirestoreRequest<T>(method, path, parsedBody);
    if (firestoreResult !== undefined) {
      if (isCacheableGet(path, method) && path !== '/api/vault') {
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

  return serverRequest<T>(path, options);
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
