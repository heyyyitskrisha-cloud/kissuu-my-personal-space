import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { getApp, getApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { z } from 'zod';
import { generateKissuuReply, generateStructuredDiary } from './server/ai.ts';
import {
  UPLOADS_DIR,
  db,
  generateRecoveryCode,
  generateSessionToken,
  hashSecret,
  hashToken,
  seedStarterWorkspace,
  todayISO,
  verifySecret,
} from './server/db.ts';

dotenv.config();

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseAppletConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
};
const adminApp = getApps().length
  ? getApp()
  : initializeAdminApp({ projectId: firebaseAppletConfig.projectId });
const adminAuth = getAdminAuth(adminApp);

const app = express();
const PORT = Number(process.env.PORT || 3000);
const COOKIE_NAME = 'kissuu_session';
const CLOUD_COOKIE_NAME = 'kissuu_cloud_session';
const SESSION_DAYS = 30;

app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

interface AuthUser {
  id: number;
  email: string;
  name: string;
  bio: string;
  location: string;
  avatar_url: string;
  theme: string;
  accent: string;
  language: string;
  ai_persona: string;
  notify_reminders: number;
  ai_memory_consent: number;
  ollama_url: string;
  ollama_model: string;
  ui_lang: string;
  app_lock_enabled: number;
  has_app_lock: boolean;
  created_at: string;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 5;

function getClientKey(req: Request, scope: string, id = ''): string {
  const ip = String(req.headers['x-forwarded-for'] || req.ip || 'local').split(',')[0].trim();
  return `${scope}:${ip}:${id.toLowerCase()}`;
}

function isRateLimited(key: string): number {
  const entry = rateBuckets.get(key);
  if (!entry) return 0;
  if (Date.now() > entry.resetAt) {
    rateBuckets.delete(key);
    return 0;
  }
  if (entry.count >= RATE_MAX_ATTEMPTS) {
    return Math.ceil((entry.resetAt - Date.now()) / 60000);
  }
  return 0;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearRateAttempts(key: string): void {
  rateBuckets.delete(key);
}

function isStrongPassword(pw: string): boolean {
  return pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
}

function moveToRecycleBin(
  userId: number,
  itemType: 'diary' | 'note' | 'office_note' | 'memory' | 'task' | 'goal',
  originalId: number,
  title: string,
  payload: unknown
): void {
  db.prepare(
    `INSERT INTO recycle_bin (user_id, item_type, original_id, title, payload_json) VALUES (?, ?, ?, ?, ?)`
  ).run(userId, itemType, originalId, title || 'Untitled item', JSON.stringify(payload));
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  sessionTokenHash?: string;
  firebaseUid?: string;
  firebaseEmail?: string;
}

const DAILY_QUOTES = [
  { text: 'Every day is a new page. Let’s make today’s story beautiful.', author: 'KISSUU' },
  { text: 'Small gentle steps taken consistently turn into quiet miracles.', author: 'Daily Reminder' },
  { text: 'Write things down so your mind can rest and your heart can remember.', author: 'Journal Note' },
  { text: 'You do not have to figure out the whole month today—just tend to this hour with kindness.', author: 'Evening Reflection' },
  { text: 'Progress is rarely loud. Sometimes it looks like showing up calmly one more day.', author: 'Growth Note' },
  { text: 'Keep the memories that make your chest warm and let the heavy ones pass through ink.', author: 'KISSUU' },
  { text: 'Learn one small skill today that tomorrow’s you will quietly thank you for.', author: 'Work Notebook' },
];

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return req.secure || proto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const parts = [`${COOKIE_NAME}=${encodeURIComponent(token)}`, `Path=/`, `HttpOnly`, `Max-Age=${maxAge}`];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [`${COOKIE_NAME}=`, `Path=/`, `HttpOnly`, `Max-Age=0`];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function setCloudSessionCookie(req: Request, res: Response, token: string): void {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const parts = [`${CLOUD_COOKIE_NAME}=${encodeURIComponent(token)}`, `Path=/`, `HttpOnly`, `Max-Age=${maxAge}`];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearCloudSessionCookie(req: Request, res: Response): void {
  const parts = [`${CLOUD_COOKIE_NAME}=`, `Path=/`, `HttpOnly`, `Max-Age=0`];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Please verify your email address first.' });
      return;
    }
    req.firebaseUid = decoded.uid;
    req.firebaseEmail = decoded.email || '';
    next();
  } catch {
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }
}

async function requireCloudOwner(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const idToken = authHeader.slice(7).trim();
    if (idToken) {
      try {
        const decoded = await adminAuth.verifyIdToken(idToken);
        if (!decoded.email_verified) {
          res.status(403).json({ error: 'Please verify your email address first.' });
          return;
        }
        req.firebaseUid = decoded.uid;
        req.firebaseEmail = decoded.email || '';
        next();
        return;
      } catch {
        res.status(401).json({ error: 'Your session expired. Please sign in again.' });
        return;
      }
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[CLOUD_COOKIE_NAME];
  if (!rawToken) {
    res.status(401).json({ error: 'Please sign in to access your files.' });
    return;
  }
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(`SELECT owner_uid FROM cloud_sessions WHERE token_hash = ? AND expires_at > datetime('now')`)
    .get(tokenHash) as { owner_uid: string } | undefined;
  if (!row) {
    clearCloudSessionCookie(req, res);
    res.status(401).json({ error: 'Your file session expired. Please refresh.' });
    return;
  }
  req.firebaseUid = row.owner_uid;
  next();
}

function sanitizeUser(row: Record<string, unknown>): AuthUser {
  return {
    id: Number(row.id),
    email: String(row.email),
    name: String(row.name),
    bio: String(row.bio ?? ''),
    location: String(row.location ?? ''),
    avatar_url: String(row.avatar_url ?? ''),
    theme: String(row.theme ?? 'light'),
    accent: String(row.accent ?? 'blush'),
    language: String(row.language ?? 'mixed'),
    ai_persona: String(row.ai_persona ?? 'bestie'),
    notify_reminders: Number(row.notify_reminders ?? 1),
    ai_memory_consent: Number(row.ai_memory_consent ?? 0),
    ollama_url: String(row.ollama_url ?? ''),
    ollama_model: String(row.ollama_model ?? 'gemma3'),
    ui_lang: row.ui_lang === 'gu' ? 'gu' : 'en',
    app_lock_enabled: Number(row.app_lock_enabled ?? 0),
    has_app_lock: Boolean(row.app_lock_hash),
    created_at: String(row.created_at ?? ''),
  };
}

function safeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return trimmed;
    return '';
  } catch {
    return '';
  }
}

function safeLocalOllamaUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

function csrfCheck(req: Request, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.path.startsWith('/api/')) {
    const header = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    let originOk = false;
    if (origin && host) {
      try {
        originOk = new URL(origin).host === host;
      } catch {
        originOk = false;
      }
    }
    if (header !== 'kissuu-web' && !originOk) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken) {
    res.status(401).json({ error: 'Please sign in to access your personal space.' });
    return;
  }
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    return;
  }
  req.user = sanitizeUser(row);
  req.sessionTokenHash = tokenHash;
  next();
}

function createSession(req: Request, res: Response, userId: number): void {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  db.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`).run(
    hashToken(token),
    userId,
    expiresAt
  );
  setSessionCookie(req, res, token);
}

function parseJsonArray<T>(raw: unknown): T[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function formatDiary(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    title: String(row.title),
    subtitle: String(row.subtitle ?? ''),
    content: Number(row.is_locked) ? '' : String(row.content ?? ''),
    category: String(row.category ?? 'Personal Life'),
    mood: String(row.mood ?? 'Calm'),
    entry_date: String(row.entry_date),
    entry_time: String(row.entry_time),
    is_favorite: Number(row.is_favorite ?? 0),
    is_pinned: Number(row.is_pinned ?? 0),
    is_locked: Number(row.is_locked ?? 0),
    has_lock_pin: Boolean(row.lock_hash),
    tags: String(row.tags ?? ''),
    attachments: Number(row.is_locked) ? [] : parseJsonArray(row.attachments_json),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function formatDiaryUnlocked(row: Record<string, unknown>) {
  return {
    ...formatDiary(row),
    content: String(row.content ?? ''),
    attachments: parseJsonArray(row.attachments_json),
  };
}

function formatGoal(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    title: String(row.title),
    category: String(row.category ?? 'Personal Growth'),
    description: String(row.description ?? ''),
    target_date: String(row.target_date ?? ''),
    progress: Number(row.progress ?? 0),
    is_completed: Number(row.is_completed ?? 0),
    milestones: parseJsonArray(row.milestones_json),
    ai_suggestions: String(row.ai_suggestions ?? ''),
    created_at: String(row.created_at),
  };
}

function calculateStreak(dates: string[]): number {
  const unique = new Set(dates);
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (unique.has(iso)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function buildAuthorizedAIContext(userId: number): string {
  const diaries = db
    .prepare(`SELECT entry_date, title, mood, category, substr(content, 1, 220) AS snippet FROM diary_entries WHERE user_id = ? AND is_locked = 0 ORDER BY entry_date DESC, id DESC LIMIT 6`)
    .all(userId) as Array<Record<string, unknown>>;
  const moods = db
    .prepare(`SELECT mood_date, mood, reason FROM moods WHERE user_id = ? ORDER BY mood_date DESC LIMIT 7`)
    .all(userId) as Array<Record<string, unknown>>;
  const tasks = db
    .prepare(`SELECT title, priority, task_date, is_completed FROM tasks WHERE user_id = ? ORDER BY is_completed ASC, task_date ASC LIMIT 10`)
    .all(userId) as Array<Record<string, unknown>>;
  const goals = db
    .prepare(`SELECT title, category, progress, target_date FROM goals WHERE user_id = ? ORDER BY is_completed ASC LIMIT 6`)
    .all(userId) as Array<Record<string, unknown>>;

  return [
    diaries.length
      ? `Recent diary entries:\n${diaries.map((d) => `- [${d.entry_date}] "${d.title}" (${d.category}, mood: ${d.mood}): ${String(d.snippet).replace(/\n/g, ' ')}`).join('\n')}`
      : '',
    moods.length
      ? `Recent moods:\n${moods.map((m) => `- ${m.mood_date}: ${m.mood}${m.reason ? ` (${m.reason})` : ''}`).join('\n')}`
      : '',
    tasks.length
      ? `Tasks:\n${tasks.map((t) => `- [${Number(t.is_completed) ? 'done' : 'pending'}] ${t.title} (${t.priority}, ${t.task_date})`).join('\n')}`
      : '',
    goals.length
      ? `Goals:\n${goals.map((g) => `- ${g.title} (${g.category}, ${g.progress}% complete${g.target_date ? `, target ${g.target_date}` : ''})`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

app.use(csrfCheck);

// ---------------- AUTH ----------------
app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken) {
    res.json({ user: null });
    return;
  }
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
    )
    .get(hashToken(rawToken)) as Record<string, unknown> | undefined;
  if (!row) {
    clearSessionCookie(req, res);
    res.json({ user: null });
    return;
  }
  res.json({ user: sanitizeUser(row) });
});

app.post('/api/auth/signup', (req: Request, res: Response) => {
  const schema = z.object({
    name: z.string().trim().min(1).max(80),
    email: z.string().trim().email().max(150),
    password: z.string().min(8).max(120),
    seedSamples: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !isStrongPassword(parsed.data.password)) {
    res.status(400).json({ error: 'Use a password with at least 8 characters, including letters and numbers.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const exists = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
  if (exists) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const recoveryCode = generateRecoveryCode();
  const info = db
    .prepare(
      `INSERT INTO users (email, name, password_hash, recovery_hash) VALUES (?, ?, ?, ?)`
    )
    .run(email, parsed.data.name, hashSecret(parsed.data.password), hashSecret(recoveryCode));
  const userId = Number(info.lastInsertRowid);

  if (parsed.data.seedSamples !== false) {
    seedStarterWorkspace(userId, parsed.data.name);
  }

  createSession(req, res, userId);
  const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as Record<string, unknown>;
  res.status(201).json({ user: sanitizeUser(row), recoveryCode });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const schema = z.object({
    email: z.string().trim().email(),
    password: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter your email and password.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const rateKey = getClientKey(req, 'login', email);
  const retryMins = isRateLimited(rateKey);
  if (retryMins > 0) {
    res.status(429).json({ error: `Too many failed attempts. Please wait ${retryMins} minute(s) and try again.` });
    return;
  }
  const row = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email) as
    | Record<string, unknown>
    | undefined;
  if (!row || !verifySecret(parsed.data.password, String(row.password_hash))) {
    recordFailedAttempt(rateKey);
    res.status(401).json({ error: 'Incorrect email or password.' });
    return;
  }
  clearRateAttempts(rateKey);
  createSession(req, res, Number(row.id));
  res.json({ user: sanitizeUser(row) });
});

app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
  const schema = z.object({
    email: z.string().trim().email(),
    recoveryCode: z.string().trim().min(6),
    newPassword: z.string().min(8).max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !isStrongPassword(parsed.data.newPassword)) {
    res.status(400).json({ error: 'Enter your email, recovery code, and a strong new password (8+ chars with letters & numbers).' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const rateKey = getClientKey(req, 'recovery', email);
  const retryMins = isRateLimited(rateKey);
  if (retryMins > 0) {
    res.status(429).json({ error: `Too many recovery attempts. Please wait ${retryMins} minute(s).` });
    return;
  }
  const row = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email) as
    | Record<string, unknown>
    | undefined;
  if (!row || !verifySecret(parsed.data.recoveryCode.toUpperCase(), String(row.recovery_hash))) {
    recordFailedAttempt(rateKey);
    res.status(400).json({ error: 'Invalid email or recovery code.' });
    return;
  }
  clearRateAttempts(rateKey);
  const nextRecovery = generateRecoveryCode();
  db.prepare(`UPDATE users SET password_hash = ?, recovery_hash = ? WHERE id = ?`).run(
    hashSecret(parsed.data.newPassword),
    hashSecret(nextRecovery),
    Number(row.id)
  );
  db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(Number(row.id));
  res.json({ ok: true, recoveryCode: nextRecovery });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  if (req.sessionTokenHash) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(req.sessionTokenHash);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.put('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    name: z.string().trim().min(1).max(80).optional(),
    bio: z.string().max(400).optional(),
    location: z.string().max(100).optional(),
    avatar_url: z.string().max(400).optional(),
    theme: z.enum(['light', 'dark']).optional(),
    accent: z.enum(['blush', 'terracotta', 'sage', 'espresso', 'lavender', 'peach', 'beige']).optional(),
    language: z.enum(['en', 'gu', 'hi', 'mixed']).optional(),
    ui_lang: z.enum(['en', 'gu']).optional(),
    ai_persona: z.enum(['bestie', 'mentor', 'calm']).optional(),
    notify_reminders: z.union([z.boolean(), z.number()]).optional(),
    ai_memory_consent: z.union([z.boolean(), z.number()]).optional(),
    ollama_url: z.string().max(250).optional(),
    ollama_model: z.string().max(80).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile settings.' });
    return;
  }
  const u = req.user!;
  const d = parsed.data;
  db.prepare(
    `UPDATE users SET
      name = ?, bio = ?, location = ?, avatar_url = ?, theme = ?, accent = ?,
      language = ?, ui_lang = ?, ai_persona = ?, notify_reminders = ?, ai_memory_consent = ?,
      ollama_url = ?, ollama_model = ?
     WHERE id = ?`
  ).run(
    d.name ?? u.name,
    d.bio ?? u.bio,
    d.location ?? u.location,
    d.avatar_url !== undefined ? safeUrl(d.avatar_url) : u.avatar_url,
    d.theme ?? u.theme,
    d.accent ?? u.accent,
    d.language ?? u.language,
    d.ui_lang ?? u.ui_lang,
    d.ai_persona ?? u.ai_persona,
    d.notify_reminders !== undefined ? (d.notify_reminders ? 1 : 0) : u.notify_reminders,
    d.ai_memory_consent !== undefined ? (d.ai_memory_consent ? 1 : 0) : u.ai_memory_consent,
    d.ollama_url !== undefined ? safeLocalOllamaUrl(d.ollama_url) : u.ollama_url,
    d.ollama_model ?? u.ollama_model,
    u.id
  );
  const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(u.id) as Record<string, unknown>;
  res.json({ user: sanitizeUser(updated) });
});

app.post('/api/profile/password', requireAuth, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8).max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !isStrongPassword(parsed.data.newPassword)) {
    res.status(400).json({ error: 'New password must be at least 8 characters with letters and numbers.' });
    return;
  }
  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.user!.id) as Record<string, unknown>;
  if (!verifySecret(parsed.data.currentPassword, String(row.password_hash))) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(
    hashSecret(parsed.data.newPassword),
    req.user!.id
  );
  res.json({ ok: true });
});

app.post('/api/profile/app-lock', requireAuth, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    enabled: z.boolean(),
    pin: z.string().regex(/^\d{4,6}$/).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'PIN must be 4 to 6 digits.' });
    return;
  }
  const uid = req.user!.id;
  if (parsed.data.enabled) {
    if (!parsed.data.pin) {
      const existing = db.prepare(`SELECT app_lock_hash FROM users WHERE id = ?`).get(uid) as { app_lock_hash: string };
      if (!existing.app_lock_hash) {
        res.status(400).json({ error: 'Please set a 4 to 6 digit PIN first.' });
        return;
      }
      db.prepare(`UPDATE users SET app_lock_enabled = 1 WHERE id = ?`).run(uid);
    } else {
      db.prepare(`UPDATE users SET app_lock_hash = ?, app_lock_enabled = 1 WHERE id = ?`).run(
        hashSecret(parsed.data.pin),
        uid
      );
    }
  } else {
    db.prepare(`UPDATE users SET app_lock_enabled = 0 WHERE id = ?`).run(uid);
  }
  const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(uid) as Record<string, unknown>;
  res.json({ user: sanitizeUser(updated) });
});

app.post('/api/profile/app-lock/verify', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.user!.id;
  const rateKey = getClientKey(req, 'applock', String(uid));
  const retryMins = isRateLimited(rateKey);
  if (retryMins > 0) {
    res.status(429).json({ error: `Too many wrong PIN attempts. Wait ${retryMins} minute(s).` });
    return;
  }
  const pin = String(req.body?.pin || '');
  const row = db.prepare(`SELECT app_lock_hash FROM users WHERE id = ?`).get(uid) as { app_lock_hash: string };
  if (!row.app_lock_hash || !verifySecret(pin, row.app_lock_hash)) {
    recordFailedAttempt(rateKey);
    res.status(403).json({ error: 'Incorrect PIN.' });
    return;
  }
  clearRateAttempts(rateKey);
  res.json({ ok: true });
});

app.post('/api/profile/recovery-code', requireAuth, (req: AuthedRequest, res: Response) => {
  const code = generateRecoveryCode();
  db.prepare(`UPDATE users SET recovery_hash = ? WHERE id = ?`).run(hashSecret(code), req.user!.id);
  res.json({ recoveryCode: code });
});

app.delete('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const userUploads = db.prepare(`SELECT filename FROM uploads WHERE user_id = ?`).all(req.user!.id) as Array<{ filename: string }>;
  for (const f of userUploads) {
    const resolved = path.resolve(UPLOADS_DIR, path.basename(f.filename));
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }
  db.prepare(`DELETE FROM users WHERE id = ?`).run(req.user!.id);
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// ---------------- UPLOADS ----------------
const ALLOWED_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/csv': '.csv',
};

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

app.post('/api/auth/session', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  db.prepare(`INSERT INTO cloud_sessions (token_hash, owner_uid, expires_at) VALUES (?, ?, ?)`).run(
    hashToken(token),
    req.firebaseUid!,
    expiresAt
  );
  setCloudSessionCookie(req, res, token);
  res.json({ ok: true });
});

app.post('/api/auth/cloud-logout', (req: Request, res: Response) => {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[CLOUD_COOKIE_NAME];
  if (rawToken) {
    db.prepare(`DELETE FROM cloud_sessions WHERE token_hash = ?`).run(hashToken(rawToken));
  }
  clearCloudSessionCookie(req, res);
  res.json({ ok: true });
});

app.post('/api/uploads', requireCloudOwner, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    dataUrl: z.string().min(10),
    name: z.string().max(160).optional(),
    type: z.string().max(80).optional(),
    category: z.string().max(60).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid upload payload.' });
    return;
  }
  const match = parsed.data.dataUrl.match(/^data:([a-zA-Z0-9.+\/-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match || !ALLOWED_MIME[match[1]]) {
    res.status(400).json({ error: 'Supported files: JPG, PNG, WebP, GIF, PDF, TXT, or CSV.' });
    return;
  }
  const mime = match[1];
  const ext = ALLOWED_MIME[mime];
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 8 * 1024 * 1024) {
    res.status(400).json({ error: 'File must be 8 MB or smaller.' });
    return;
  }
  const filename = `${crypto.randomUUID()}${ext}`;
  const target = path.resolve(UPLOADS_DIR, filename);
  if (!target.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid file destination.' });
    return;
  }
  fs.writeFileSync(target, buf);
  const originalName = path.basename(parsed.data.name || filename).slice(0, 140);
  const category = String(parsed.data.category || 'General').slice(0, 50);
  db.prepare(`INSERT INTO cloud_uploads (filename, owner_uid, original_name, mime_type, category) VALUES (?, ?, ?, ?, ?)`).run(
    filename,
    req.firebaseUid!,
    originalName,
    mime,
    category
  );
  res.status(201).json({ url: `/api/uploads/${filename}`, name: originalName, type: mime, category });
});

app.get('/api/uploads/:filename', requireCloudOwner, (req: AuthedRequest, res: Response) => {
  const safeName = path.basename(req.params.filename);
  const row = db
    .prepare(`SELECT mime_type, original_name FROM cloud_uploads WHERE filename = ? AND owner_uid = ?`)
    .get(safeName, req.firebaseUid!) as { mime_type: string; original_name: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.setHeader('Content-Type', row.mime_type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=86400');
  if (!IMAGE_MIMES.has(row.mime_type)) {
    const cleanDownload = row.original_name.replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${cleanDownload}"`);
  }
  res.sendFile(resolved);
});

// ---------------- DASHBOARD ----------------
app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.user!.id;
  const today = todayISO();
  const dayIndex = Math.floor(Date.now() / 86400000) % DAILY_QUOTES.length;

  const todayMood = db
    .prepare(`SELECT * FROM moods WHERE user_id = ? AND mood_date = ? ORDER BY id DESC LIMIT 1`)
    .get(uid, today);
  const todayDiaryRow = db
    .prepare(`SELECT * FROM diary_entries WHERE user_id = ? AND entry_date = ? ORDER BY id DESC LIMIT 1`)
    .get(uid, today) as Record<string, unknown> | undefined;

  const todayTasks = db
    .prepare(`SELECT is_completed FROM tasks WHERE user_id = ? AND task_date = ?`)
    .all(uid, today) as Array<{ is_completed: number }>;
  const tasksTodayTotal = todayTasks.length;
  const tasksTodayCompleted = todayTasks.filter((t) => t.is_completed === 1).length;
  const pendingCountRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM tasks WHERE user_id = ? AND is_completed = 0`)
    .get(uid) as { cnt: number };

  const allDiaryDates = (
    db.prepare(`SELECT DISTINCT entry_date FROM diary_entries WHERE user_id = ?`).all(uid) as Array<{ entry_date: string }>
  ).map((r) => r.entry_date);

  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM diary_entries WHERE user_id = ?) AS totalEntries,
        (SELECT COUNT(*) FROM memories WHERE user_id = ?) AS totalMemories,
        (SELECT COUNT(*) FROM goals WHERE user_id = ?) AS totalGoals`
    )
    .get(uid, uid, uid) as { totalEntries: number; totalMemories: number; totalGoals: number };

  const upcomingEvents = db
    .prepare(`SELECT * FROM events WHERE user_id = ? AND event_date >= ? ORDER BY event_date ASC, event_time ASC LIMIT 5`)
    .all(uid, today);
  const recentEntries = (
    db.prepare(`SELECT * FROM diary_entries WHERE user_id = ? ORDER BY is_pinned DESC, entry_date DESC, id DESC LIMIT 4`).all(uid) as Array<Record<string, unknown>>
  ).map(formatDiary);
  const recentMemories = db
    .prepare(`SELECT * FROM memories WHERE user_id = ? ORDER BY memory_date DESC, id DESC LIMIT 4`)
    .all(uid);
  const pendingTasksList = db
    .prepare(`SELECT * FROM tasks WHERE user_id = ? AND is_completed = 0 ORDER BY CASE priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, task_date ASC LIMIT 6`)
    .all(uid);

  // 14-day activity overview
  const monthlyActivity: Array<{ date: string; day: string; diary: number; tasks: number; mood: number | null }> = [];
  for (let i = 13; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const dCount = (db.prepare(`SELECT COUNT(*) AS c FROM diary_entries WHERE user_id = ? AND entry_date = ?`).get(uid, iso) as { c: number }).c;
    const tCount = (db.prepare(`SELECT COUNT(*) AS c FROM tasks WHERE user_id = ? AND task_date = ? AND is_completed = 1`).get(uid, iso) as { c: number }).c;
    const mRow = db.prepare(`SELECT score FROM moods WHERE user_id = ? AND mood_date = ? ORDER BY id DESC LIMIT 1`).get(uid, iso) as { score: number } | undefined;
    monthlyActivity.push({
      date: iso,
      day: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      diary: dCount,
      tasks: tCount,
      mood: mRow ? mRow.score : null,
    });
  }

  const habitStats = db
    .prepare(`SELECT COUNT(*) AS total FROM habits WHERE user_id = ?`)
    .get(uid) as { total: number };
  const habitsDoneToday = (
    db.prepare(`SELECT COUNT(*) AS done FROM habit_logs WHERE user_id = ? AND log_date = ? AND completed = 1`).get(uid, today) as { done: number }
  ).done;

  const taskRatio = tasksTodayTotal > 0 ? tasksTodayCompleted / tasksTodayTotal : 0;
  const habitRatio = habitStats.total > 0 ? habitsDoneToday / habitStats.total : 0;
  const diaryBonus = todayDiaryRow ? 20 : 0;
  const productivityScore = Math.min(100, Math.round(taskRatio * 55 + habitRatio * 25 + diaryBonus));

  res.json({
    today,
    quote: DAILY_QUOTES[dayIndex],
    todayMood: todayMood || null,
    todayDiary: todayDiaryRow ? formatDiary(todayDiaryRow) : null,
    tasksTodayTotal,
    tasksTodayCompleted,
    tasksPending: pendingCountRow.cnt,
    productivityScore,
    writingStreak: calculateStreak(allDiaryDates),
    totalEntries: counts.totalEntries,
    totalMemories: counts.totalMemories,
    totalGoals: counts.totalGoals,
    upcomingEvents,
    recentEntries,
    recentMemories,
    monthlyActivity,
    pendingTasksList,
  });
});

// ---------------- DIARY ----------------
app.get('/api/diary', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.user!.id;
  const { q, category, mood, date, favorite } = req.query as Record<string, string | undefined>;
  const clauses = ['user_id = ?'];
  const params: Array<string | number> = [uid];
  if (category && category !== 'All') {
    clauses.push('category = ?');
    params.push(category);
  }
  if (mood && mood !== 'All') {
    clauses.push('mood = ?');
    params.push(mood);
  }
  if (date) {
    clauses.push('entry_date = ?');
    params.push(date);
  }
  if (favorite === '1') {
    clauses.push('is_favorite = 1');
  }
  if (q && q.trim()) {
    clauses.push('(title LIKE ? OR subtitle LIKE ? OR (is_locked = 0 AND content LIKE ?) OR tags LIKE ?)');
    const like = `%${q.trim()}%`;
    params.push(like, like, like, like);
  }
  const rows = db
    .prepare(`SELECT * FROM diary_entries WHERE ${clauses.join(' AND ')} ORDER BY is_pinned DESC, entry_date DESC, id DESC`)
    .all(...params) as Array<Record<string, unknown>>;
  res.json({ entries: rows.map(formatDiary) });
});

app.post('/api/diary', requireAuth, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    title: z.string().trim().min(1).max(200),
    subtitle: z.string().max(240).optional(),
    content: z.string().max(50000).optional(),
    category: z.string().max(60).optional(),
    mood: z.string().max(40).optional(),
    entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    entry_time: z.string().max(10).optional(),
    is_favorite: z.union([z.boolean(), z.number()]).optional(),
    is_pinned: z.union([z.boolean(), z.number()]).optional(),
    is_locked: z.union([z.boolean(), z.number()]).optional(),
    lock_pin: z.string().max(20).optional(),
    tags: z.string().max(300).optional(),
    attachments: z.array(z.object({ name: z.string(), url: z.string(), type: z.string() })).max(12).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a title for your diary entry.' });
    return;
  }
  const d = parsed.data;
  const now = new Date();
  const timeStr = d.entry_time || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const isLocked = d.is_locked ? 1 : 0;
  const lockHash = isLocked && d.lock_pin && d.lock_pin.trim() ? hashSecret(d.lock_pin.trim()) : '';
  const safeAttachments = (d.attachments || []).map((a) => ({
    name: a.name.slice(0, 120),
    url: safeUrl(a.url),
    type: a.type.slice(0, 60),
  })).filter((a) => a.url);

  const info = db
    .prepare(
      `INSERT INTO diary_entries (user_id, title, subtitle, content, category, mood, entry_date, entry_time, is_favorite, is_pinned, is_locked, lock_hash, tags, attachments_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      d.title,
      d.subtitle ?? '',
      d.content ?? '',
      d.category ?? 'Personal Life',
      d.mood ?? 'Calm',
      d.entry_date ?? todayISO(),
      timeStr,
      d.is_favorite ? 1 : 0,
      d.is_pinned ? 1 : 0,
      isLocked,
      lockHash,
      d.tags ?? '',
      JSON.stringify(safeAttachments)
    );
  const row = db.prepare(`SELECT * FROM diary_entries WHERE id = ?`).get(Number(info.lastInsertRowid)) as Record<string, unknown>;
  res.status(201).json({ entry: formatDiaryUnlocked(row) });
});

app.put('/api/diary/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare(`SELECT * FROM diary_entries WHERE id = ? AND user_id = ?`)
    .get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Entry not found.' });
    return;
  }
  const d = req.body as Record<string, unknown>;
  const keepContent = Boolean(existing.is_locked) && d.content === undefined;
  const isLocked = d.is_locked !== undefined ? (d.is_locked ? 1 : 0) : Number(existing.is_locked);
  let lockHash = String(existing.lock_hash || '');
  if (!isLocked) lockHash = '';
  if (isLocked && typeof d.lock_pin === 'string' && d.lock_pin.trim()) {
    lockHash = hashSecret(d.lock_pin.trim());
  }
  const attachmentsJson = Array.isArray(d.attachments)
    ? JSON.stringify(
        d.attachments
          .map((a: Record<string, unknown>) => ({
            name: String(a.name || '').slice(0, 120),
            url: safeUrl(String(a.url || '')),
            type: String(a.type || '').slice(0, 60),
          }))
          .filter((a) => a.url)
      )
    : String(existing.attachments_json || '[]');

  db.prepare(
    `UPDATE diary_entries SET
      title = ?, subtitle = ?, content = ?, category = ?, mood = ?, entry_date = ?, entry_time = ?,
      is_favorite = ?, is_pinned = ?, is_locked = ?, lock_hash = ?, tags = ?, attachments_json = ?,
      updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(
    typeof d.title === 'string' && d.title.trim() ? d.title.trim() : String(existing.title),
    d.subtitle !== undefined ? String(d.subtitle) : String(existing.subtitle),
    keepContent ? String(existing.content) : d.content !== undefined ? String(d.content) : String(existing.content),
    d.category !== undefined ? String(d.category) : String(existing.category),
    d.mood !== undefined ? String(d.mood) : String(existing.mood),
    d.entry_date !== undefined ? String(d.entry_date) : String(existing.entry_date),
    d.entry_time !== undefined ? String(d.entry_time) : String(existing.entry_time),
    d.is_favorite !== undefined ? (d.is_favorite ? 1 : 0) : Number(existing.is_favorite),
    d.is_pinned !== undefined ? (d.is_pinned ? 1 : 0) : Number(existing.is_pinned),
    isLocked,
    lockHash,
    d.tags !== undefined ? String(d.tags) : String(existing.tags),
    attachmentsJson,
    id,
    req.user!.id
  );
  const updated = db.prepare(`SELECT * FROM diary_entries WHERE id = ?`).get(id) as Record<string, unknown>;
  res.json({ entry: Number(updated.is_locked) && keepContent ? formatDiary(updated) : formatDiaryUnlocked(updated) });
});

app.post('/api/diary/:id/unlock', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db
    .prepare(`SELECT * FROM diary_entries WHERE id = ? AND user_id = ?`)
    .get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Entry not found.' });
    return;
  }
  const pin = String(req.body?.pin || '').trim();
  const password = String(req.body?.password || '');
  if (row.lock_hash) {
    if (!pin || !verifySecret(pin, String(row.lock_hash))) {
      res.status(403).json({ error: 'Incorrect diary PIN.' });
      return;
    }
  } else if (password) {
    const u = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.user!.id) as { password_hash: string };
    if (!verifySecret(password, u.password_hash)) {
      res.status(403).json({ error: 'Incorrect account password.' });
      return;
    }
  }
  res.json({ entry: formatDiaryUnlocked(row) });
});

app.delete('/api/diary/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT * FROM diary_entries WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (row) {
    moveToRecycleBin(req.user!.id, 'diary', id, String(row.title), formatDiaryUnlocked(row));
    db.prepare(`DELETE FROM diary_entries WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  }
  res.json({ ok: true });
});

// ---------------- OFFICE DIARY ----------------
app.get('/api/office/logs', requireAuth, (req: AuthedRequest, res: Response) => {
  const logs = db.prepare(`SELECT * FROM office_logs WHERE user_id = ? ORDER BY log_date DESC, id DESC`).all(req.user!.id);
  res.json({ logs });
});

app.post('/api/office/logs', requireAuth, (req: AuthedRequest, res: Response) => {
  const d = req.body as Record<string, string>;
  if (!d.log_date) {
    res.status(400).json({ error: 'Log date is required.' });
    return;
  }
  const info = db
    .prepare(
      `INSERT INTO office_logs (user_id, log_date, arrival_time, leaving_time, completed_work, pending_work, instructions, learned, problems, solutions, summary)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      d.log_date,
      d.arrival_time ?? '09:30',
      d.leaving_time ?? '18:30',
      d.completed_work ?? '',
      d.pending_work ?? '',
      d.instructions ?? '',
      d.learned ?? '',
      d.problems ?? '',
      d.solutions ?? '',
      d.summary ?? ''
    );
  const log = db.prepare(`SELECT * FROM office_logs WHERE id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ log });
});

app.put('/api/office/logs/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const d = req.body as Record<string, string>;
  db.prepare(
    `UPDATE office_logs SET
      log_date = ?, arrival_time = ?, leaving_time = ?, completed_work = ?, pending_work = ?,
      instructions = ?, learned = ?, problems = ?, solutions = ?, summary = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    d.log_date ?? todayISO(),
    d.arrival_time ?? '09:30',
    d.leaving_time ?? '18:30',
    d.completed_work ?? '',
    d.pending_work ?? '',
    d.instructions ?? '',
    d.learned ?? '',
    d.problems ?? '',
    d.solutions ?? '',
    d.summary ?? '',
    id,
    req.user!.id
  );
  const log = db.prepare(`SELECT * FROM office_logs WHERE id = ? AND user_id = ?`).get(id, req.user!.id);
  res.json({ log });
});

app.delete('/api/office/logs/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare(`DELETE FROM office_logs WHERE id = ? AND user_id = ?`).run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

app.get('/api/office/notes', requireAuth, (req: AuthedRequest, res: Response) => {
  const notes = db.prepare(`SELECT * FROM office_notes WHERE user_id = ? ORDER BY is_favorite DESC, updated_at DESC, id DESC`).all(req.user!.id);
  res.json({ notes });
});

app.post('/api/office/notes', requireAuth, (req: AuthedRequest, res: Response) => {
  const d = req.body as Record<string, unknown>;
  if (!String(d.title || '').trim()) {
    res.status(400).json({ error: 'Title is required.' });
    return;
  }
  const info = db
    .prepare(
      `INSERT INTO office_notes (user_id, section, title, content, shortcut_or_formula, category, is_favorite)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      String(d.section || 'Computer Learning'),
      String(d.title).trim(),
      String(d.content || ''),
      String(d.shortcut_or_formula || ''),
      String(d.category || 'General'),
      d.is_favorite ? 1 : 0
    );
  const note = db.prepare(`SELECT * FROM office_notes WHERE id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ note });
});

app.put('/api/office/notes/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const d = req.body as Record<string, unknown>;
  db.prepare(
    `UPDATE office_notes SET section = ?, title = ?, content = ?, shortcut_or_formula = ?, category = ?, is_favorite = ?, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(
    String(d.section || 'Computer Learning'),
    String(d.title || '').trim(),
    String(d.content || ''),
    String(d.shortcut_or_formula || ''),
    String(d.category || 'General'),
    d.is_favorite ? 1 : 0,
    id,
    req.user!.id
  );
  const note = db.prepare(`SELECT * FROM office_notes WHERE id = ? AND user_id = ?`).get(id, req.user!.id);
  res.json({ note });
});

app.delete('/api/office/notes/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT * FROM office_notes WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (row) {
    moveToRecycleBin(req.user!.id, 'office_note', id, String(row.title), row);
    db.prepare(`DELETE FROM office_notes WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  }
  res.json({ ok: true });
});

// ---------------- TASKS / PLANNER ----------------
app.get('/api/tasks', requireAuth, (req: AuthedRequest, res: Response) => {
  const tasks = db
    .prepare(
      `SELECT * FROM tasks WHERE user_id = ? ORDER BY is_completed ASC, task_date ASC, CASE priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, id DESC`
    )
    .all(req.user!.id);
  res.json({ tasks });
});

app.post('/api/tasks', requireAuth, (req: AuthedRequest, res: Response) => {
  const d = req.body as Record<string, unknown>;
  if (!String(d.title || '').trim()) {
    res.status(400).json({ error: 'Task title is required.' });
    return;
  }
  const priority = ['High', 'Medium', 'Low'].includes(String(d.priority)) ? String(d.priority) : 'Medium';
  const info = db
    .prepare(
      `INSERT INTO tasks (user_id, title, description, task_date, due_time, reminder_time, priority, category)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      String(d.title).trim(),
      String(d.description || ''),
      String(d.task_date || todayISO()),
      String(d.due_time || ''),
      String(d.reminder_time || ''),
      priority,
      String(d.category || 'Personal')
    );
  const task = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ task });
});

app.put('/api/tasks/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM tasks WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  const d = req.body as Record<string, unknown>;
  const isCompleted = d.is_completed !== undefined ? (d.is_completed ? 1 : 0) : Number(existing.is_completed);
  const completedAt = isCompleted ? (existing.completed_at ? String(existing.completed_at) : new Date().toISOString()) : null;
  db.prepare(
    `UPDATE tasks SET title = ?, description = ?, task_date = ?, due_time = ?, reminder_time = ?, priority = ?, category = ?, is_completed = ?, completed_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    d.title !== undefined ? String(d.title).trim() : String(existing.title),
    d.description !== undefined ? String(d.description) : String(existing.description),
    d.task_date !== undefined ? String(d.task_date) : String(existing.task_date),
    d.due_time !== undefined ? String(d.due_time) : String(existing.due_time),
    d.reminder_time !== undefined ? String(d.reminder_time) : String(existing.reminder_time),
    d.priority !== undefined ? String(d.priority) : String(existing.priority),
    d.category !== undefined ? String(d.category) : String(existing.category),
    isCompleted,
    completedAt,
    id,
    req.user!.id
  );
  const task = db.prepare(`SELECT * FROM tasks WHERE id = ?`).get(id);
  res.json({ task });
});

app.delete('/api/tasks/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT * FROM tasks WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (row) {
    moveToRecycleBin(req.user!.id, 'task', id, String(row.title), row);
    db.prepare(`DELETE FROM tasks WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  }
  res.json({ ok: true });
});

// ---------------- CALENDAR EVENTS ----------------
app.get('/api/events', requireAuth, (req: AuthedRequest, res: Response) => {
  const events = db.prepare(`SELECT * FROM events WHERE user_id = ? ORDER BY event_date ASC, event_time ASC`).all(req.user!.id);
  res.json({ events });
});

app.post('/api/events', requireAuth, (req: AuthedRequest, res: Response) => {
  const d = req.body as Record<string, string>;
  if (!String(d.title || '').trim() || !d.event_date) {
    res.status(400).json({ error: 'Event title and date are required.' });
    return;
  }
  const info = db
    .prepare(`INSERT INTO events (user_id, title, description, event_date, event_time, event_type, color) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(req.user!.id, d.title.trim(), d.description ?? '', d.event_date, d.event_time ?? '', d.event_type ?? 'Personal', d.color ?? '#b85c6e');
  const event = db.prepare(`SELECT * FROM events WHERE id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ event });
});

app.put('/api/events/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const d = req.body as Record<string, string>;
  db.prepare(`UPDATE events SET title = ?, description = ?, event_date = ?, event_time = ?, event_type = ?, color = ? WHERE id = ? AND user_id = ?`).run(
    String(d.title || '').trim(),
    d.description ?? '',
    d.event_date ?? todayISO(),
    d.event_time ?? '',
    d.event_type ?? 'Personal',
    d.color ?? '#b85c6e',
    id,
    req.user!.id
  );
  const event = db.prepare(`SELECT * FROM events WHERE id = ? AND user_id = ?`).get(id, req.user!.id);
  res.json({ event });
});

app.delete('/api/events/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare(`DELETE FROM events WHERE id = ? AND user_id = ?`).run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// ---------------- MOODS ----------------
const MOOD_SCORES: Record<string, number> = {
  Excited: 5,
  Happy: 5,
  Grateful: 5,
  Motivated: 4,
  Calm: 4,
  Tired: 2,
  Anxious: 2,
  Sad: 1,
  Angry: 1,
};

app.get('/api/moods', requireAuth, (req: AuthedRequest, res: Response) => {
  const moods = db.prepare(`SELECT * FROM moods WHERE user_id = ? ORDER BY mood_date DESC, id DESC`).all(req.user!.id);
  res.json({ moods });
});

app.post('/api/moods', requireAuth, (req: AuthedRequest, res: Response) => {
  const d = req.body as Record<string, string>;
  const moodName = d.mood || 'Calm';
  const score = MOOD_SCORES[moodName] ?? 3;
  const info = db
    .prepare(`INSERT INTO moods (user_id, mood, score, reason, thoughts, mood_date) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(req.user!.id, moodName, score, d.reason ?? '', d.thoughts ?? '', d.mood_date ?? todayISO());
  const mood = db.prepare(`SELECT * FROM moods WHERE id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ mood });
});

app.delete('/api/moods/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare(`DELETE FROM moods WHERE id = ? AND user_id = ?`).run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// ---------------- MEMORIES ----------------
app.get('/api/memories', requireAuth, (req: AuthedRequest, res: Response) => {
  const memories = db.prepare(`SELECT * FROM memories WHERE user_id = ? ORDER BY memory_date DESC, id DESC`).all(req.user!.id);
  res.json({ memories });
});

app.post('/api/memories', requireAuth, (req: AuthedRequest, res: Response) => {
  const d = req.body as Record<string, unknown>;
  if (!String(d.title || '').trim()) {
    res.status(400).json({ error: 'Memory title is required.' });
    return;
  }
  const info = db
    .prepare(`INSERT INTO memories (user_id, title, description, memory_date, location, album, image_url, is_favorite) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(
      req.user!.id,
      String(d.title).trim(),
      String(d.description || ''),
      String(d.memory_date || todayISO()),
      String(d.location || ''),
      String(d.album || 'Special Moments'),
      safeUrl(String(d.image_url || '')),
      d.is_favorite ? 1 : 0
    );
  const memory = db.prepare(`SELECT * FROM memories WHERE id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ memory });
});

app.put('/api/memories/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM memories WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Memory not found.' });
    return;
  }
  const d = req.body as Record<string, unknown>;
  db.prepare(
    `UPDATE memories SET title = ?, description = ?, memory_date = ?, location = ?, album = ?, image_url = ?, is_favorite = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    d.title !== undefined ? String(d.title).trim() : String(existing.title),
    d.description !== undefined ? String(d.description) : String(existing.description),
    d.memory_date !== undefined ? String(d.memory_date) : String(existing.memory_date),
    d.location !== undefined ? String(d.location) : String(existing.location),
    d.album !== undefined ? String(d.album) : String(existing.album),
    d.image_url !== undefined ? safeUrl(String(d.image_url)) : String(existing.image_url),
    d.is_favorite !== undefined ? (d.is_favorite ? 1 : 0) : Number(existing.is_favorite),
    id,
    req.user!.id
  );
  const memory = db.prepare(`SELECT * FROM memories WHERE id = ?`).get(id);
  res.json({ memory });
});

app.delete('/api/memories/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT * FROM memories WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (row) {
    moveToRecycleBin(req.user!.id, 'memory', id, String(row.title), row);
    db.prepare(`DELETE FROM memories WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  }
  res.json({ ok: true });
});

// ---------------- GOALS ----------------
app.get('/api/goals', requireAuth, (req: AuthedRequest, res: Response) => {
  const rows = db.prepare(`SELECT * FROM goals WHERE user_id = ? ORDER BY is_completed ASC, target_date ASC, id DESC`).all(req.user!.id) as Array<Record<string, unknown>>;
  res.json({ goals: rows.map(formatGoal) });
});

app.post('/api/goals', requireAuth, (req: AuthedRequest, res: Response) => {
  const d = req.body as Record<string, unknown>;
  if (!String(d.title || '').trim()) {
    res.status(400).json({ error: 'Goal title is required.' });
    return;
  }
  const milestones = Array.isArray(d.milestones) ? d.milestones : [];
  const info = db
    .prepare(
      `INSERT INTO goals (user_id, title, category, description, target_date, progress, is_completed, milestones_json, ai_suggestions)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      String(d.title).trim(),
      String(d.category || 'Personal Growth'),
      String(d.description || ''),
      String(d.target_date || ''),
      Math.max(0, Math.min(100, Number(d.progress || 0))),
      d.is_completed ? 1 : 0,
      JSON.stringify(milestones),
      String(d.ai_suggestions || '')
    );
  const row = db.prepare(`SELECT * FROM goals WHERE id = ?`).get(Number(info.lastInsertRowid)) as Record<string, unknown>;
  res.status(201).json({ goal: formatGoal(row) });
});

app.put('/api/goals/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT * FROM goals WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Goal not found.' });
    return;
  }
  const d = req.body as Record<string, unknown>;
  const milestones = Array.isArray(d.milestones) ? d.milestones : parseJsonArray(existing.milestones_json);
  const progress = d.progress !== undefined ? Math.max(0, Math.min(100, Number(d.progress))) : Number(existing.progress);
  const isCompleted = d.is_completed !== undefined ? (d.is_completed ? 1 : 0) : progress >= 100 ? 1 : Number(existing.is_completed);
  db.prepare(
    `UPDATE goals SET title = ?, category = ?, description = ?, target_date = ?, progress = ?, is_completed = ?, milestones_json = ?, ai_suggestions = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    d.title !== undefined ? String(d.title).trim() : String(existing.title),
    d.category !== undefined ? String(d.category) : String(existing.category),
    d.description !== undefined ? String(d.description) : String(existing.description),
    d.target_date !== undefined ? String(d.target_date) : String(existing.target_date),
    progress,
    isCompleted,
    JSON.stringify(milestones),
    d.ai_suggestions !== undefined ? String(d.ai_suggestions) : String(existing.ai_suggestions),
    id,
    req.user!.id
  );
  const updated = db.prepare(`SELECT * FROM goals WHERE id = ?`).get(id) as Record<string, unknown>;
  res.json({ goal: formatGoal(updated) });
});

app.delete('/api/goals/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT * FROM goals WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (row) {
    moveToRecycleBin(req.user!.id, 'goal', id, String(row.title), formatGoal(row));
    db.prepare(`DELETE FROM goals WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  }
  res.json({ ok: true });
});

// ---------------- HABITS ----------------
app.get('/api/habits', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.user!.id;
  const rows = db.prepare(`SELECT * FROM habits WHERE user_id = ? ORDER BY id ASC`).all(uid) as Array<Record<string, unknown>>;
  const logRows = db.prepare(`SELECT habit_id, log_date, completed FROM habit_logs WHERE user_id = ? AND completed = 1`).all(uid) as Array<{ habit_id: number; log_date: string }>;
  const logsByHabit = new Map<number, Record<string, boolean>>();
  const datesByHabit = new Map<number, string[]>();
  for (const lr of logRows) {
    if (!logsByHabit.has(lr.habit_id)) logsByHabit.set(lr.habit_id, {});
    if (!datesByHabit.has(lr.habit_id)) datesByHabit.set(lr.habit_id, []);
    logsByHabit.get(lr.habit_id)![lr.log_date] = true;
    datesByHabit.get(lr.habit_id)!.push(lr.log_date);
  }
  const habits = rows.map((h) => ({
    id: Number(h.id),
    name: String(h.name),
    category: String(h.category),
    target_per_week: Number(h.target_per_week),
    created_at: String(h.created_at),
    logs: logsByHabit.get(Number(h.id)) || {},
    streak: calculateStreak(datesByHabit.get(Number(h.id)) || []),
  }));
  res.json({ habits });
});

app.post('/api/habits', requireAuth, (req: AuthedRequest, res: Response) => {
  const d = req.body as Record<string, unknown>;
  if (!String(d.name || '').trim()) {
    res.status(400).json({ error: 'Habit name is required.' });
    return;
  }
  const info = db
    .prepare(`INSERT INTO habits (user_id, name, category, target_per_week) VALUES (?, ?, ?, ?)`)
    .run(req.user!.id, String(d.name).trim(), String(d.category || 'Wellness'), Math.max(1, Math.min(7, Number(d.target_per_week || 7))));
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.post('/api/habits/:id/toggle', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const owned = db.prepare(`SELECT id FROM habits WHERE id = ? AND user_id = ?`).get(id, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Habit not found.' });
    return;
  }
  const logDate = String(req.body?.date || todayISO());
  const existing = db.prepare(`SELECT id FROM habit_logs WHERE habit_id = ? AND log_date = ?`).get(id, logDate);
  if (existing) {
    db.prepare(`DELETE FROM habit_logs WHERE habit_id = ? AND log_date = ?`).run(id, logDate);
    res.json({ completed: false });
  } else {
    db.prepare(`INSERT INTO habit_logs (habit_id, user_id, log_date, completed) VALUES (?, ?, ?, 1)`).run(id, req.user!.id, logDate);
    res.json({ completed: true });
  }
});

app.delete('/api/habits/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare(`DELETE FROM habits WHERE id = ? AND user_id = ?`).run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// ---------------- PERSONAL NOTES ----------------
app.get('/api/notes', requireAuth, (req: AuthedRequest, res: Response) => {
  const notes = db.prepare(`SELECT * FROM personal_notes WHERE user_id = ? ORDER BY is_favorite DESC, updated_at DESC, id DESC`).all(req.user!.id);
  res.json({ notes });
});

app.post('/api/notes', requireAuth, (req: AuthedRequest, res: Response) => {
  const d = req.body as Record<string, unknown>;
  if (!String(d.title || '').trim()) {
    res.status(400).json({ error: 'Note title is required.' });
    return;
  }
  const info = db
    .prepare(`INSERT INTO personal_notes (user_id, title, section, content, url, is_favorite) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(
      req.user!.id,
      String(d.title).trim(),
      String(d.section || 'Important Notes'),
      String(d.content || ''),
      safeUrl(String(d.url || '')),
      d.is_favorite ? 1 : 0
    );
  const note = db.prepare(`SELECT * FROM personal_notes WHERE id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ note });
});

app.put('/api/notes/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const d = req.body as Record<string, unknown>;
  db.prepare(`UPDATE personal_notes SET title = ?, section = ?, content = ?, url = ?, is_favorite = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`).run(
    String(d.title || '').trim(),
    String(d.section || 'Important Notes'),
    String(d.content || ''),
    safeUrl(String(d.url || '')),
    d.is_favorite ? 1 : 0,
    id,
    req.user!.id
  );
  const note = db.prepare(`SELECT * FROM personal_notes WHERE id = ? AND user_id = ?`).get(id, req.user!.id);
  res.json({ note });
});

app.delete('/api/notes/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT * FROM personal_notes WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (row) {
    moveToRecycleBin(req.user!.id, 'note', id, String(row.title), row);
    db.prepare(`DELETE FROM personal_notes WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  }
  res.json({ ok: true });
});

// ---------------- RECYCLE BIN ----------------
app.get('/api/recycle-bin', requireAuth, (req: AuthedRequest, res: Response) => {
  const items = db
    .prepare(`SELECT id, item_type, original_id, title, deleted_at FROM recycle_bin WHERE user_id = ? ORDER BY deleted_at DESC, id DESC`)
    .all(req.user!.id);
  res.json({ items });
});

app.post('/api/recycle-bin/:id/restore', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const uid = req.user!.id;
  const binItem = db.prepare(`SELECT * FROM recycle_bin WHERE id = ? AND user_id = ?`).get(id, uid) as
    | { id: number; item_type: string; payload_json: string }
    | undefined;
  if (!binItem) {
    res.status(404).json({ error: 'Deleted item not found.' });
    return;
  }
  const p = JSON.parse(binItem.payload_json) as Record<string, unknown>;
  if (binItem.item_type === 'diary') {
    db.prepare(
      `INSERT INTO diary_entries (user_id, title, subtitle, content, category, mood, entry_date, entry_time, is_favorite, is_pinned, tags, attachments_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      uid,
      String(p.title || 'Restored entry'),
      String(p.subtitle || ''),
      String(p.content || ''),
      String(p.category || 'Personal Life'),
      String(p.mood || 'Calm'),
      String(p.entry_date || todayISO()),
      String(p.entry_time || '09:00'),
      p.is_favorite ? 1 : 0,
      p.is_pinned ? 1 : 0,
      String(p.tags || ''),
      JSON.stringify(Array.isArray(p.attachments) ? p.attachments : [])
    );
  } else if (binItem.item_type === 'note') {
    db.prepare(`INSERT INTO personal_notes (user_id, title, section, content, url, is_favorite) VALUES (?, ?, ?, ?, ?, ?)`).run(
      uid, String(p.title || 'Restored note'), String(p.section || 'Important Notes'), String(p.content || ''), safeUrl(String(p.url || '')), p.is_favorite ? 1 : 0
    );
  } else if (binItem.item_type === 'office_note') {
    db.prepare(`INSERT INTO office_notes (user_id, section, title, content, shortcut_or_formula, category, is_favorite) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
      uid, String(p.section || 'Computer Learning'), String(p.title || 'Restored note'), String(p.content || ''), String(p.shortcut_or_formula || ''), String(p.category || 'General'), p.is_favorite ? 1 : 0
    );
  } else if (binItem.item_type === 'memory') {
    db.prepare(`INSERT INTO memories (user_id, title, description, memory_date, location, album, image_url, is_favorite) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      uid, String(p.title || 'Restored memory'), String(p.description || ''), String(p.memory_date || todayISO()), String(p.location || ''), String(p.album || 'Special Moments'), safeUrl(String(p.image_url || '')), p.is_favorite ? 1 : 0
    );
  } else if (binItem.item_type === 'task') {
    db.prepare(`INSERT INTO tasks (user_id, title, description, task_date, due_time, reminder_time, priority, category, is_completed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      uid, String(p.title || 'Restored task'), String(p.description || ''), String(p.task_date || todayISO()), String(p.due_time || ''), String(p.reminder_time || ''), String(p.priority || 'Medium'), String(p.category || 'Personal'), p.is_completed ? 1 : 0
    );
  } else if (binItem.item_type === 'goal') {
    db.prepare(`INSERT INTO goals (user_id, title, category, description, target_date, progress, is_completed, milestones_json, ai_suggestions) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      uid, String(p.title || 'Restored goal'), String(p.category || 'Personal Growth'), String(p.description || ''), String(p.target_date || ''), Number(p.progress || 0), p.is_completed ? 1 : 0, JSON.stringify(Array.isArray(p.milestones) ? p.milestones : []), String(p.ai_suggestions || '')
    );
  }
  db.prepare(`DELETE FROM recycle_bin WHERE id = ? AND user_id = ?`).run(id, uid);
  res.json({ ok: true });
});

app.delete('/api/recycle-bin/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare(`DELETE FROM recycle_bin WHERE id = ? AND user_id = ?`).run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

app.delete('/api/recycle-bin', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare(`DELETE FROM recycle_bin WHERE user_id = ?`).run(req.user!.id);
  res.json({ ok: true });
});

// ---------------- LETTERS TO FUTURE ME ----------------
app.get('/api/future-letters', requireAuth, (req: AuthedRequest, res: Response) => {
  const today = todayISO();
  const rows = db
    .prepare(`SELECT * FROM future_letters WHERE user_id = ? ORDER BY unlock_date ASC, id DESC`)
    .all(req.user!.id) as Array<Record<string, unknown>>;
  const letters = rows.map((r) => {
    const unlockDate = String(r.unlock_date);
    const isLocked = unlockDate > today;
    return {
      id: Number(r.id),
      title: String(r.title),
      content: isLocked ? '' : String(r.content ?? ''),
      unlock_date: unlockDate,
      mood: String(r.mood ?? 'Hopeful'),
      is_opened: Number(r.is_opened ?? 0),
      is_locked: isLocked,
      created_at: String(r.created_at),
    };
  });
  res.json({ letters, today });
});

app.post('/api/future-letters', requireAuth, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    title: z.string().trim().min(1).max(150),
    content: z.string().min(1).max(12000),
    unlock_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    mood: z.string().max(40).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please write a title, letter, and pick a valid unlock date.' });
    return;
  }
  const info = db
    .prepare(`INSERT INTO future_letters (user_id, title, content, unlock_date, mood) VALUES (?, ?, ?, ?, ?)`)
    .run(req.user!.id, parsed.data.title, parsed.data.content, parsed.data.unlock_date, parsed.data.mood || 'Hopeful');
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.post('/api/future-letters/:id/open', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db.prepare(`SELECT * FROM future_letters WHERE id = ? AND user_id = ?`).get(id, req.user!.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Letter not found.' });
    return;
  }
  if (String(row.unlock_date) > todayISO()) {
    res.status(403).json({ error: `This letter stays sealed until ${row.unlock_date}.` });
    return;
  }
  db.prepare(`UPDATE future_letters SET is_opened = 1 WHERE id = ? AND user_id = ?`).run(id, req.user!.id);
  res.json({
    letter: {
      id: Number(row.id),
      title: String(row.title),
      content: String(row.content),
      unlock_date: String(row.unlock_date),
      mood: String(row.mood),
      is_opened: 1,
      is_locked: false,
      created_at: String(row.created_at),
    },
  });
});

app.delete('/api/future-letters/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare(`DELETE FROM future_letters WHERE id = ? AND user_id = ?`).run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// ---------------- SELF-CARE CORNER ----------------
app.get('/api/self-care', requireAuth, (req: AuthedRequest, res: Response) => {
  const logs = db
    .prepare(`SELECT * FROM self_care_logs WHERE user_id = ? ORDER BY log_date DESC, id DESC LIMIT 60`)
    .all(req.user!.id);
  res.json({ logs });
});

app.post('/api/self-care', requireAuth, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    affirmation: z.string().max(400).optional(),
    gratitude: z.string().max(600).optional(),
    activity: z.string().max(120).optional(),
    log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid self-care check-in.' });
    return;
  }
  const info = db
    .prepare(`INSERT INTO self_care_logs (user_id, log_date, affirmation, gratitude, activity) VALUES (?, ?, ?, ?, ?)`)
    .run(req.user!.id, parsed.data.log_date || todayISO(), parsed.data.affirmation || '', parsed.data.gratitude || '', parsed.data.activity || '');
  const log = db.prepare(`SELECT * FROM self_care_logs WHERE id = ?`).get(Number(info.lastInsertRowid));
  res.status(201).json({ log });
});

app.delete('/api/self-care/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare(`DELETE FROM self_care_logs WHERE id = ? AND user_id = ?`).run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// ---------------- FILE VAULT ----------------
app.get('/api/vault', requireCloudOwner, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(`SELECT filename, original_name, mime_type, category, created_at FROM cloud_uploads WHERE owner_uid = ? ORDER BY created_at DESC`)
    .all(req.firebaseUid!) as Array<{ filename: string; original_name: string; mime_type: string; category: string; created_at: string }>;
  const files = rows.map((r) => {
    const resolved = path.resolve(UPLOADS_DIR, path.basename(r.filename));
    let sizeBytes = 0;
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      sizeBytes = fs.statSync(resolved).size;
    }
    return {
      ...r,
      url: `/api/uploads/${r.filename}`,
      size_bytes: sizeBytes,
    };
  });
  res.json({ files });
});

app.patch('/api/vault/:filename', requireCloudOwner, (req: AuthedRequest, res: Response) => {
  const safeName = path.basename(req.params.filename);
  const category = String(req.body?.category || 'General').slice(0, 50);
  db.prepare(`UPDATE cloud_uploads SET category = ? WHERE filename = ? AND owner_uid = ?`).run(category, safeName, req.firebaseUid!);
  res.json({ ok: true });
});

app.delete('/api/vault/:filename', requireCloudOwner, (req: AuthedRequest, res: Response) => {
  const safeName = path.basename(req.params.filename);
  const row = db
    .prepare(`SELECT filename FROM cloud_uploads WHERE filename = ? AND owner_uid = ?`)
    .get(safeName, req.firebaseUid!) as { filename: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
  db.prepare(`DELETE FROM cloud_uploads WHERE filename = ? AND owner_uid = ?`).run(safeName, req.firebaseUid!);
  res.json({ ok: true });
});

// ---------------- KISSUU AI ----------------
app.get('/api/ai/conversations', requireAuth, (req: AuthedRequest, res: Response) => {
  const conversations = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = c.id) AS message_count
       FROM ai_conversations c
       WHERE c.user_id = ?
       ORDER BY c.updated_at DESC, c.id DESC`
    )
    .all(req.user!.id);
  res.json({ conversations });
});

app.post('/api/ai/conversations', requireAuth, (req: AuthedRequest, res: Response) => {
  const title = String(req.body?.title || 'New conversation').trim().slice(0, 100);
  const info = db.prepare(`INSERT INTO ai_conversations (user_id, title) VALUES (?, ?)`).run(req.user!.id, title);
  const convId = Number(info.lastInsertRowid);
  db.prepare(`INSERT INTO ai_messages (conversation_id, user_id, role, content) VALUES (?, ?, ?, ?)`).run(
    convId,
    req.user!.id,
    'assistant',
    `Hey ${req.user!.name}! ♡ I'm KISSUU, your little AI bestie. Tell me about your day, your dreams, your worries or anything on your mind. I'm always here for you!`
  );
  const conversation = db.prepare(`SELECT * FROM ai_conversations WHERE id = ?`).get(convId);
  const messages = db.prepare(`SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY id ASC`).all(convId);
  res.status(201).json({ conversation, messages });
});

app.get('/api/ai/conversations/:id/messages', requireAuth, (req: AuthedRequest, res: Response) => {
  const convId = Number(req.params.id);
  const owned = db.prepare(`SELECT id FROM ai_conversations WHERE id = ? AND user_id = ?`).get(convId, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const messages = db.prepare(`SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY id ASC`).all(convId);
  res.json({ messages });
});

app.delete('/api/ai/conversations/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare(`DELETE FROM ai_conversations WHERE id = ? AND user_id = ?`).run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

app.post('/api/ai/conversations/:id/clear', requireAuth, (req: AuthedRequest, res: Response) => {
  const convId = Number(req.params.id);
  const owned = db.prepare(`SELECT id FROM ai_conversations WHERE id = ? AND user_id = ?`).get(convId, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  db.prepare(`DELETE FROM ai_messages WHERE conversation_id = ? AND user_id = ?`).run(convId, req.user!.id);
  db.prepare(`INSERT INTO ai_messages (conversation_id, user_id, role, content) VALUES (?, ?, ?, ?)`).run(
    convId,
    req.user!.id,
    'assistant',
    `Fresh page started, ${req.user!.name}! ♡ What would you like to talk about now?`
  );
  const messages = db.prepare(`SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY id ASC`).all(convId);
  res.json({ messages });
});

app.post('/api/ai/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    conversationId: z.number().int().positive(),
    message: z.string().trim().min(1).max(6000),
    useMemory: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please type a message for KISSUU AI.' });
    return;
  }
  const uid = req.user!.id;
  const conv = db
    .prepare(`SELECT * FROM ai_conversations WHERE id = ? AND user_id = ?`)
    .get(parsed.data.conversationId, uid) as { id: number; title: string } | undefined;
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const historyRows = db
    .prepare(`SELECT role, content FROM ai_messages WHERE conversation_id = ? ORDER BY id ASC`)
    .all(conv.id) as Array<{ role: 'user' | 'assistant'; content: string }>;

  const allowMemory = Boolean(parsed.data.useMemory ?? req.user!.ai_memory_consent);
  const extraContext = allowMemory ? buildAuthorizedAIContext(uid) : undefined;

  try {
    const reply = await generateKissuuReply({
      persona: {
        userName: req.user!.name,
        language: req.user!.language,
        persona: req.user!.ai_persona,
      },
      history: historyRows,
      userMessage: parsed.data.message,
      extraContext,
      ollamaUrl: req.user!.ollama_url,
      ollamaModel: req.user!.ollama_model,
    });

    const userMsgInfo = db
      .prepare(`INSERT INTO ai_messages (conversation_id, user_id, role, content) VALUES (?, ?, 'user', ?)`)
      .run(conv.id, uid, parsed.data.message);
    const botMsgInfo = db
      .prepare(`INSERT INTO ai_messages (conversation_id, user_id, role, content) VALUES (?, ?, 'assistant', ?)`)
      .run(conv.id, uid, reply.text);

    if (conv.title === 'New conversation' || conv.title === 'Welcome chat with KISSUU AI') {
      const nextTitle = parsed.data.message.slice(0, 48).replace(/\s+/g, ' ').trim();
      if (nextTitle.length > 3) {
        db.prepare(`UPDATE ai_conversations SET title = ?, updated_at = datetime('now') WHERE id = ?`).run(nextTitle, conv.id);
      }
    } else {
      db.prepare(`UPDATE ai_conversations SET updated_at = datetime('now') WHERE id = ?`).run(conv.id);
    }

    res.json({
      userMessage: db.prepare(`SELECT * FROM ai_messages WHERE id = ?`).get(Number(userMsgInfo.lastInsertRowid)),
      assistantMessage: db.prepare(`SELECT * FROM ai_messages WHERE id = ?`).get(Number(botMsgInfo.lastInsertRowid)),
      provider: reply.provider,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach KISSUU AI right now.';
    res.status(502).json({ error: msg });
  }
});

app.post('/api/ai/generate', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    message: z.string().trim().min(1).max(6000),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(8000),
        })
      )
      .max(40)
      .optional(),
    extraContext: z.string().max(12000).optional(),
    userName: z.string().max(80).optional(),
    language: z.string().max(20).optional(),
    persona: z.string().max(30).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please type a message for KISSUU AI.' });
    return;
  }
  try {
    const reply = await generateKissuuReply({
      persona: {
        userName: parsed.data.userName || 'Friend',
        language: parsed.data.language || 'mixed',
        persona: parsed.data.persona || 'bestie',
      },
      history: parsed.data.history || [],
      userMessage: parsed.data.message,
      extraContext: parsed.data.extraContext,
      ollamaUrl: '',
      ollamaModel: 'gemma3',
    });
    res.json({ text: reply.text, provider: reply.provider });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to reach KISSUU AI right now.' });
  }
});

app.post('/api/ai/format-diary', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const rawText = String(req.body?.text || '').trim();
  if (!rawText) {
    res.status(400).json({ error: 'Please provide thoughts to turn into a diary entry.' });
    return;
  }
  try {
    const entry = await generateStructuredDiary({
      persona: {
        userName: String(req.body?.userName || 'Friend').slice(0, 80),
        language: String(req.body?.language || 'mixed').slice(0, 20),
        persona: String(req.body?.persona || 'bestie').slice(0, 30),
      },
      rawText,
      ollamaUrl: '',
      ollamaModel: 'gemma3',
    });
    res.json({ draft: entry });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'AI formatting failed.' });
  }
});

app.post('/api/ai/assist', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    prompt: z.string().trim().min(1).max(6000),
    extraContext: z.string().max(12000).optional(),
    userName: z.string().max(80).optional(),
    language: z.string().max(20).optional(),
    persona: z.string().max(30).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }
  try {
    const reply = await generateKissuuReply({
      persona: {
        userName: parsed.data.userName || 'Friend',
        language: parsed.data.language || 'mixed',
        persona: parsed.data.persona || 'bestie',
      },
      history: [],
      userMessage: parsed.data.prompt,
      extraContext: parsed.data.extraContext,
      ollamaUrl: '',
      ollamaModel: 'gemma3',
    });
    res.json({ text: reply.text, provider: reply.provider });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'AI request failed.' });
  }
});

// ---------------- GLOBAL SEARCH ----------------
app.get('/api/search', requireAuth, (req: AuthedRequest, res: Response) => {
  const q = String(req.query.q || '').trim();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.from || '')) ? String(req.query.from) : '';
  const to = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.to || '')) ? String(req.query.to) : '';
  if (!q && !from && !to) {
    res.json({ diary: [], officeNotes: [], officeLogs: [], tasks: [], events: [], memories: [], goals: [], notes: [], aiMessages: [] });
    return;
  }
  const uid = req.user!.id;
  const like = `%${q}%`;
  const dateClause = (col: string) => {
    const parts: string[] = [];
    const args: string[] = [];
    if (from) { parts.push(`${col} >= ?`); args.push(from); }
    if (to) { parts.push(`${col} <= ?`); args.push(to); }
    return { sql: parts.length ? ` AND ${parts.join(' AND ')}` : '', args };
  };

  const dDate = dateClause('entry_date');
  const diary = (db.prepare(`SELECT * FROM diary_entries WHERE user_id = ? AND (? = '' OR title LIKE ? OR subtitle LIKE ? OR (is_locked = 0 AND content LIKE ?) OR tags LIKE ?)${dDate.sql} ORDER BY entry_date DESC LIMIT 20`).all(uid, q, like, like, like, like, ...dDate.args) as Array<Record<string, unknown>>).map(formatDiary);

  const onDate = dateClause('substr(created_at, 1, 10)');
  const officeNotes = db.prepare(`SELECT * FROM office_notes WHERE user_id = ? AND (? = '' OR title LIKE ? OR content LIKE ? OR shortcut_or_formula LIKE ?)${onDate.sql} LIMIT 20`).all(uid, q, like, like, like, ...onDate.args);

  const olDate = dateClause('log_date');
  const officeLogs = db.prepare(`SELECT * FROM office_logs WHERE user_id = ? AND (? = '' OR completed_work LIKE ? OR learned LIKE ? OR instructions LIKE ? OR summary LIKE ?)${olDate.sql} LIMIT 20`).all(uid, q, like, like, like, like, ...olDate.args);

  const tDate = dateClause('task_date');
  const tasks = db.prepare(`SELECT * FROM tasks WHERE user_id = ? AND (? = '' OR title LIKE ? OR description LIKE ?)${tDate.sql} LIMIT 20`).all(uid, q, like, like, ...tDate.args);

  const eDate = dateClause('event_date');
  const events = db.prepare(`SELECT * FROM events WHERE user_id = ? AND (? = '' OR title LIKE ? OR description LIKE ?)${eDate.sql} LIMIT 20`).all(uid, q, like, like, ...eDate.args);

  const mDate = dateClause('memory_date');
  const memories = db.prepare(`SELECT * FROM memories WHERE user_id = ? AND (? = '' OR title LIKE ? OR description LIKE ? OR location LIKE ? OR album LIKE ?)${mDate.sql} LIMIT 20`).all(uid, q, like, like, like, like, ...mDate.args);

  const gDate = dateClause('substr(created_at, 1, 10)');
  const goals = (db.prepare(`SELECT * FROM goals WHERE user_id = ? AND (? = '' OR title LIKE ? OR description LIKE ? OR category LIKE ?)${gDate.sql} LIMIT 20`).all(uid, q, like, like, like, ...gDate.args) as Array<Record<string, unknown>>).map(formatGoal);

  const nDate = dateClause('substr(created_at, 1, 10)');
  const notes = db.prepare(`SELECT * FROM personal_notes WHERE user_id = ? AND (? = '' OR title LIKE ? OR content LIKE ? OR section LIKE ?)${nDate.sql} LIMIT 20`).all(uid, q, like, like, like, ...nDate.args);

  const aiDate = dateClause('substr(m.created_at, 1, 10)');
  const aiMessages = db.prepare(`SELECT m.id, m.conversation_id, m.role, m.content, m.created_at, c.title AS conversation_title FROM ai_messages m JOIN ai_conversations c ON c.id = m.conversation_id WHERE m.user_id = ? AND (? = '' OR m.content LIKE ?)${aiDate.sql} ORDER BY m.id DESC LIMIT 15`).all(uid, q, like, ...aiDate.args);

  res.json({ diary, officeNotes, officeLogs, tasks, events, memories, goals, notes, aiMessages });
});

// ---------------- REPORTS & EXPORT / BACKUP ----------------
app.get('/api/reports/summary', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.user!.id;
  const period = String(req.query.period || 'weekly');
  const days = period === 'daily' ? 1 : period === 'monthly' ? 30 : 7;
  const startDt = new Date(Date.now() - (days - 1) * 86400000);
  const startISO = `${startDt.getFullYear()}-${String(startDt.getMonth() + 1).padStart(2, '0')}-${String(startDt.getDate()).padStart(2, '0')}`;

  const diaryCount = (db.prepare(`SELECT COUNT(*) AS c FROM diary_entries WHERE user_id = ? AND entry_date >= ?`).get(uid, startISO) as { c: number }).c;
  const tasksTotal = (db.prepare(`SELECT COUNT(*) AS c FROM tasks WHERE user_id = ? AND task_date >= ?`).get(uid, startISO) as { c: number }).c;
  const tasksDone = (db.prepare(`SELECT COUNT(*) AS c FROM tasks WHERE user_id = ? AND task_date >= ? AND is_completed = 1`).get(uid, startISO) as { c: number }).c;
  const officeLogsCount = (db.prepare(`SELECT COUNT(*) AS c FROM office_logs WHERE user_id = ? AND log_date >= ?`).get(uid, startISO) as { c: number }).c;
  const habitsTotal = (db.prepare(`SELECT COUNT(*) AS c FROM habits WHERE user_id = ?`).get(uid) as { c: number }).c;
  const habitCheckins = (db.prepare(`SELECT COUNT(*) AS c FROM habit_logs WHERE user_id = ? AND log_date >= ? AND completed = 1`).get(uid, startISO) as { c: number }).c;
  const moodBreakdown = db.prepare(`SELECT mood, COUNT(*) AS count, AVG(score) AS avg_score FROM moods WHERE user_id = ? AND mood_date >= ? GROUP BY mood ORDER BY count DESC`).all(uid, startISO);
  const recentMoods = db.prepare(`SELECT mood_date, mood, score FROM moods WHERE user_id = ? AND mood_date >= ? ORDER BY mood_date ASC`).all(uid, startISO);
  const goals = (db.prepare(`SELECT * FROM goals WHERE user_id = ? ORDER BY progress DESC`).all(uid) as Array<Record<string, unknown>>).map(formatGoal);
  const officeLearned = db.prepare(`SELECT log_date, learned, completed_work FROM office_logs WHERE user_id = ? AND log_date >= ? ORDER BY log_date DESC LIMIT 10`).all(uid, startISO);
  const selfCareCount = (db.prepare(`SELECT COUNT(*) AS c FROM self_care_logs WHERE user_id = ? AND log_date >= ?`).get(uid, startISO) as { c: number }).c;
  const habitCompletionPct = habitsTotal > 0 ? Math.min(100, Math.round((habitCheckins / (habitsTotal * days)) * 100)) : 0;
  const avgGoalProgress = goals.length > 0 ? Math.round(goals.reduce((s, g) => s + Number(g.progress || 0), 0) / goals.length) : 0;
  const writingPct = Math.min(100, Math.round((diaryCount / Math.max(1, Math.min(days, 10))) * 100));
  const taskPct = tasksTotal > 0 ? Math.round((tasksDone / tasksTotal) * 100) : 0;
  const selfCarePct = Math.min(100, Math.round((selfCareCount / Math.max(1, Math.min(days, 7))) * 100));
  const lifeProgressScore = Math.round(writingPct * 0.25 + habitCompletionPct * 0.25 + avgGoalProgress * 0.2 + taskPct * 0.15 + selfCarePct * 0.15);

  res.json({
    period,
    startDate: startISO,
    endDate: todayISO(),
    diaryCount,
    tasksTotal,
    tasksDone,
    officeLogsCount,
    selfCareCount,
    habitCompletionPct,
    avgGoalProgress,
    lifeProgressScore,
    moodBreakdown,
    recentMoods,
    goals,
    officeLearned,
  });
});

app.get('/api/backup/export', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.user!.id;
  const includeFiles = req.query.includeFiles === '1';
  const filesPayload: Array<{ filename: string; original_name: string; mime_type: string; category: string; dataBase64: string }> = [];
  if (includeFiles) {
    const uploads = db
      .prepare(`SELECT filename, original_name, mime_type, category FROM uploads WHERE user_id = ?`)
      .all(uid) as Array<{ filename: string; original_name: string; mime_type: string; category: string }>;
    for (const u of uploads) {
      const safeName = path.basename(u.filename);
      const resolved = path.resolve(UPLOADS_DIR, safeName);
      if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
        const size = fs.statSync(resolved).size;
        if (size <= 8 * 1024 * 1024) {
          filesPayload.push({
            filename: safeName,
            original_name: u.original_name,
            mime_type: u.mime_type,
            category: u.category || 'General',
            dataBase64: fs.readFileSync(resolved).toString('base64'),
          });
        }
      }
    }
  }
  const payload = {
    app: 'KISSUU – My Personal Space',
    version: 2,
    exportedAt: new Date().toISOString(),
    profile: req.user,
    diary: (db.prepare(`SELECT * FROM diary_entries WHERE user_id = ?`).all(uid) as Array<Record<string, unknown>>).map(formatDiaryUnlocked),
    officeLogs: db.prepare(`SELECT * FROM office_logs WHERE user_id = ?`).all(uid),
    officeNotes: db.prepare(`SELECT * FROM office_notes WHERE user_id = ?`).all(uid),
    tasks: db.prepare(`SELECT * FROM tasks WHERE user_id = ?`).all(uid),
    events: db.prepare(`SELECT * FROM events WHERE user_id = ?`).all(uid),
    moods: db.prepare(`SELECT * FROM moods WHERE user_id = ?`).all(uid),
    memories: db.prepare(`SELECT * FROM memories WHERE user_id = ?`).all(uid),
    goals: (db.prepare(`SELECT * FROM goals WHERE user_id = ?`).all(uid) as Array<Record<string, unknown>>).map(formatGoal),
    habits: db.prepare(`SELECT * FROM habits WHERE user_id = ?`).all(uid),
    habitLogs: db.prepare(`SELECT * FROM habit_logs WHERE user_id = ?`).all(uid),
    notes: db.prepare(`SELECT * FROM personal_notes WHERE user_id = ?`).all(uid),
    futureLetters: db.prepare(`SELECT * FROM future_letters WHERE user_id = ?`).all(uid),
    selfCareLogs: db.prepare(`SELECT * FROM self_care_logs WHERE user_id = ?`).all(uid),
    ...(includeFiles ? { files: filesPayload } : {}),
  };
  const suffix = includeFiles ? 'complete' : 'data';
  res.setHeader('Content-Disposition', `attachment; filename="kissuu-${suffix}-backup-${todayISO()}.json"`);
  res.json(payload);
});

app.post('/api/backup/restore', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.user!.id;
  const body = req.body as Record<string, unknown>;
  if (!body || body.app !== 'KISSUU – My Personal Space') {
    res.status(400).json({ error: 'Invalid KISSUU backup file.' });
    return;
  }
  let restored = 0;
  if (Array.isArray(body.diary)) {
    const stmt = db.prepare(`INSERT INTO diary_entries (user_id, title, subtitle, content, category, mood, entry_date, entry_time, is_favorite, is_pinned, tags, attachments_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const e of body.diary as Array<Record<string, unknown>>) {
      stmt.run(uid, String(e.title || 'Restored entry'), String(e.subtitle || ''), String(e.content || ''), String(e.category || 'Personal Life'), String(e.mood || 'Calm'), String(e.entry_date || todayISO()), String(e.entry_time || '09:00'), e.is_favorite ? 1 : 0, e.is_pinned ? 1 : 0, String(e.tags || ''), JSON.stringify(Array.isArray(e.attachments) ? e.attachments : []));
      restored++;
    }
  }
  if (Array.isArray(body.notes)) {
    const stmt = db.prepare(`INSERT INTO personal_notes (user_id, title, section, content, url, is_favorite) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const n of body.notes as Array<Record<string, unknown>>) {
      stmt.run(uid, String(n.title || 'Restored note'), String(n.section || 'Important Notes'), String(n.content || ''), safeUrl(String(n.url || '')), n.is_favorite ? 1 : 0);
      restored++;
    }
  }
  if (Array.isArray(body.tasks)) {
    const stmt = db.prepare(`INSERT INTO tasks (user_id, title, description, task_date, due_time, priority, category, is_completed) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const t of body.tasks as Array<Record<string, unknown>>) {
      stmt.run(uid, String(t.title || 'Restored task'), String(t.description || ''), String(t.task_date || todayISO()), String(t.due_time || ''), String(t.priority || 'Medium'), String(t.category || 'Personal'), t.is_completed ? 1 : 0);
      restored++;
    }
  }
  if (Array.isArray(body.memories)) {
    const stmt = db.prepare(`INSERT INTO memories (user_id, title, description, memory_date, location, album, image_url, is_favorite) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const m of body.memories as Array<Record<string, unknown>>) {
      stmt.run(uid, String(m.title || 'Restored memory'), String(m.description || ''), String(m.memory_date || todayISO()), String(m.location || ''), String(m.album || 'Special Moments'), safeUrl(String(m.image_url || '')), m.is_favorite ? 1 : 0);
      restored++;
    }
  }
  if (Array.isArray(body.futureLetters)) {
    const stmt = db.prepare(`INSERT INTO future_letters (user_id, title, content, unlock_date, mood, is_opened) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const l of body.futureLetters as Array<Record<string, unknown>>) {
      stmt.run(uid, String(l.title || 'Restored letter'), String(l.content || ''), String(l.unlock_date || todayISO()), String(l.mood || 'Hopeful'), l.is_opened ? 1 : 0);
      restored++;
    }
  }
  if (Array.isArray(body.selfCareLogs)) {
    const stmt = db.prepare(`INSERT INTO self_care_logs (user_id, log_date, affirmation, gratitude, activity) VALUES (?, ?, ?, ?, ?)`);
    for (const s of body.selfCareLogs as Array<Record<string, unknown>>) {
      stmt.run(uid, String(s.log_date || todayISO()), String(s.affirmation || ''), String(s.gratitude || ''), String(s.activity || ''));
      restored++;
    }
  }
  if (Array.isArray(body.files)) {
    for (const f of body.files as Array<Record<string, unknown>>) {
      const mime = String(f.mime_type || '');
      const ext = ALLOWED_MIME[mime];
      const base64 = String(f.dataBase64 || '');
      if (!ext || !base64) continue;
      const buf = Buffer.from(base64, 'base64');
      if (buf.length > 8 * 1024 * 1024) continue;
      const safeName = `${path.basename(String(f.filename || '')).replace(/[^a-zA-Z0-9._-]/g, '')}`;
      let finalName = safeName && path.extname(safeName).toLowerCase() === ext ? safeName : `${crypto.randomUUID()}${ext}`;
      const existingOwner = db.prepare(`SELECT user_id FROM uploads WHERE filename = ?`).get(finalName) as { user_id: number } | undefined;
      if (existingOwner && existingOwner.user_id !== uid) {
        finalName = `${crypto.randomUUID()}${ext}`;
      }
      const resolved = path.resolve(UPLOADS_DIR, finalName);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) continue;
      if (!existingOwner || existingOwner.user_id !== uid) {
        fs.writeFileSync(resolved, buf);
      }
      db.prepare(`INSERT OR IGNORE INTO uploads (filename, user_id, original_name, mime_type, category) VALUES (?, ?, ?, ?, ?)`).run(
        finalName,
        uid,
        path.basename(String(f.original_name || finalName)).slice(0, 140),
        mime,
        String(f.category || 'General').slice(0, 50)
      );
      restored++;
    }
  }
  res.json({ ok: true, restored });
});

// Catch unknown API routes as JSON 404
app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    // In middleware mode with HMR disabled, Vite 8 still injects /@vite/client
    // which opens a WebSocket to port 24678. Serve the transformed client with
    // the socket connect call suppressed while keeping all CSS/error helpers intact.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed?.code) {
          next();
          return;
        }
        const patched = transformed.code
          .replace('transport.connect(createHMRHandler(handleMessage));', '// HMR WebSocket disabled in middleware mode')
          .replace('setupForwardConsoleHandler(transport, forwardConsole);', '')
          .replace('else throw new SendBeforeConnectError("send was called before connect");', 'else return;');
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KISSUU server running at http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start KISSUU server:', err);
  process.exit(1);
});
