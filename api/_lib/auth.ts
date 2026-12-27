import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface ServerlessRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function resolveProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
  if (!raw.projectId) {
    throw new Error('FIREBASE_PROJECT_ID is missing. Set it in Vercel Environment Variables.');
  }
  return raw.projectId;
}

function getAdminAuth() {
  const app = getApps().length ? getApp() : initializeApp({ projectId: resolveProjectId() });
  return getAuth(app);
}

export function parseJsonBody(body: unknown): Record<string, unknown> {
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (body && typeof body === 'object') {
    return body as Record<string, unknown>;
  }
  return {};
}

export async function requireVerifiedFirebaseUser(
  req: ServerlessRequest,
  res: ServerlessResponse
): Promise<{ uid: string; email: string } | null> {
  const rawHeader = req.headers.authorization || req.headers.Authorization;
  const authHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader || '';

  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return null;
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Please verify your email address first.' });
      return null;
    }
    return { uid: decoded.uid, email: decoded.email || '' };
  } catch {
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    return null;
  }
}
