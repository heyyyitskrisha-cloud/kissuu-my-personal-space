import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { MAIN_ADMIN_EMAIL, OperationType, auth, db, handleFirestoreError } from './firebase';
import { todayISO } from './constants';
import type { AdminUserRow, UserProfile } from './types';

type RecordType =
  | 'diary'
  | 'office_log'
  | 'office_note'
  | 'task'
  | 'event'
  | 'mood'
  | 'memory'
  | 'goal'
  | 'habit'
  | 'habit_log'
  | 'note'
  | 'future_letter'
  | 'self_care'
  | 'recycle_bin'
  | 'ai_conversation'
  | 'ai_message'
  | 'vault_file';

interface RawRecordDoc {
  ownerId: string;
  recordType: RecordType;
  title?: string;
  category?: string;
  dateKey?: string;
  isFavorite?: boolean;
  isPinned?: boolean;
  isLocked?: boolean;
  data: Record<string, unknown>;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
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

let lastNumId = 0;
function nextId(): string {
  let candidate = Date.now() * 10 + Math.floor(Math.random() * 10);
  if (candidate <= lastNumId) candidate = lastNumId + 1;
  lastNumId = candidate;
  return String(candidate);
}

function tsToISO(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function clampStr(v: unknown, max: number, fallback = ''): string {
  const s = v === undefined || v === null ? fallback : String(v);
  return s.slice(0, max);
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in to access your personal space.');
  return uid;
}

function userNumericId(uid: string): number {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  return Math.abs(hash) || 1;
}

function mapProfile(uid: string, raw: Record<string, unknown>, emailVerified: boolean): UserProfile {
  return {
    id: userNumericId(uid),
    uid,
    email: String(raw.email || auth.currentUser?.email || ''),
    name: String(raw.name || auth.currentUser?.displayName || 'Friend'),
    bio: String(raw.bio || ''),
    location: String(raw.location || ''),
    avatar_url: String(raw.avatar_url || auth.currentUser?.photoURL || ''),
    role: raw.role === 'admin' ? 'admin' : 'user',
    status: raw.status === 'disabled' ? 'disabled' : 'active',
    emailVerified,
    theme: raw.theme === 'dark' ? 'dark' : 'light',
    accent: (['blush', 'terracotta', 'sage', 'espresso', 'lavender', 'peach', 'beige'].includes(String(raw.accent))
      ? String(raw.accent)
      : 'blush') as UserProfile['accent'],
    language: (['en', 'gu', 'hi', 'mixed'].includes(String(raw.language))
      ? String(raw.language)
      : 'mixed') as UserProfile['language'],
    ui_lang: raw.ui_lang === 'gu' ? 'gu' : 'en',
    ai_persona: (['bestie', 'mentor', 'calm'].includes(String(raw.ai_persona))
      ? String(raw.ai_persona)
      : 'bestie') as UserProfile['ai_persona'],
    notify_reminders: Number(raw.notify_reminders ?? 1),
    ai_memory_consent: Number(raw.ai_memory_consent ?? 0),
    ollama_url: '',
    ollama_model: 'gemma3',
    app_lock_enabled: Number(raw.app_lock_enabled ?? 0),
    has_app_lock: Boolean(raw.app_lock_digest),
    created_at: tsToISO(raw.createdAt),
  };
}

export async function ensureAdminMarkerIfOwner(): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified || fbUser.email !== MAIN_ADMIN_EMAIL) return false;
  const adminRef = doc(db, 'admins', fbUser.uid);
  try {
    const snap = await getDoc(adminRef);
    if (!snap.exists()) {
      await setDoc(adminRef, {
        uid: fbUser.uid,
        email: fbUser.email,
        createdAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${fbUser.uid}`);
  }
}

export async function ensureUserProfile(): Promise<UserProfile> {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Not signed in.');
  if (!fbUser.emailVerified) {
    return {
      id: userNumericId(fbUser.uid),
      uid: fbUser.uid,
      email: fbUser.email || '',
      name: fbUser.displayName || 'Friend',
      bio: '',
      location: '',
      avatar_url: fbUser.photoURL || '',
      role: 'user',
      status: 'active',
      emailVerified: false,
      theme: 'light',
      accent: 'blush',
      language: 'mixed',
      ui_lang: 'en',
      ai_persona: 'bestie',
      notify_reminders: 1,
      ai_memory_consent: 0,
      ollama_url: '',
      ollama_model: 'gemma3',
      app_lock_enabled: 0,
      has_app_lock: false,
      created_at: new Date().toISOString(),
    };
  }

  const isOwnerAdmin = fbUser.email === MAIN_ADMIN_EMAIL;
  if (isOwnerAdmin) {
    await ensureAdminMarkerIfOwner();
  }

  const profileRef = doc(db, 'users', fbUser.uid);
  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      const payload = {
        uid: fbUser.uid,
        email: clampStr(fbUser.email || '', 150),
        name: clampStr(fbUser.displayName || fbUser.email?.split('@')[0] || 'Friend', 80, 'Friend'),
        bio: '',
        location: '',
        avatar_url: clampStr(fbUser.photoURL || '', 500),
        role: isOwnerAdmin ? 'admin' : 'user',
        status: 'active',
        theme: 'light',
        accent: 'blush',
        language: 'mixed',
        ui_lang: 'en',
        ai_persona: 'bestie',
        notify_reminders: 1,
        ai_memory_consent: 0,
        app_lock_enabled: 0,
        app_lock_salt: '',
        app_lock_digest: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(profileRef, payload);
      return mapProfile(fbUser.uid, payload, true);
    }
    return mapProfile(fbUser.uid, snap.data(), true);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
  }
}

async function listRecords(
  uid: string,
  recordType: RecordType,
  maxItems = 200
): Promise<Array<{ id: string; raw: RawRecordDoc }>> {
  const path = `users/${uid}/records`;
  try {
    const q = query(
      collection(db, 'users', uid, 'records'),
      where('ownerId', '==', uid),
      where('recordType', '==', recordType),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, raw: d.data() as RawRecordDoc }));
    rows.sort((a, b) => Number(b.id) - Number(a.id));
    return rows;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function createRecord(
  uid: string,
  recordType: RecordType,
  data: Record<string, unknown>,
  meta: { title?: string; category?: string; dateKey?: string; isFavorite?: boolean; isPinned?: boolean; isLocked?: boolean } = {}
): Promise<{ id: string; raw: RawRecordDoc }> {
  const id = nextId();
  const path = `users/${uid}/records/${id}`;
  const docBody = {
    ownerId: uid,
    recordType,
    title: clampStr(meta.title ?? data.title ?? data.name ?? '', 240),
    category: clampStr(meta.category ?? data.category ?? data.section ?? '', 80),
    dateKey: clampStr(meta.dateKey ?? data.entry_date ?? data.log_date ?? data.task_date ?? data.event_date ?? data.mood_date ?? data.memory_date ?? todayISO(), 20),
    isFavorite: Boolean(meta.isFavorite ?? data.is_favorite),
    isPinned: Boolean(meta.isPinned ?? data.is_pinned),
    isLocked: Boolean(meta.isLocked ?? data.is_locked),
    data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'records', id), docBody);
    return {
      id,
      raw: {
        ...docBody,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

async function updateRecord(
  uid: string,
  id: string,
  patchData: Record<string, unknown>,
  meta: { title?: string; category?: string; dateKey?: string; isFavorite?: boolean; isPinned?: boolean; isLocked?: boolean } = {}
): Promise<Record<string, unknown>> {
  const path = `users/${uid}/records/${id}`;
  const ref = doc(db, 'users', uid, 'records', id);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Item not found.');
    const existing = snap.data() as RawRecordDoc;
    const mergedData = { ...existing.data, ...patchData };
    await updateDoc(ref, {
      title: clampStr(meta.title ?? mergedData.title ?? mergedData.name ?? existing.title ?? '', 240),
      category: clampStr(meta.category ?? mergedData.category ?? mergedData.section ?? existing.category ?? '', 80),
      dateKey: clampStr(meta.dateKey ?? mergedData.entry_date ?? mergedData.log_date ?? mergedData.task_date ?? mergedData.event_date ?? mergedData.mood_date ?? mergedData.memory_date ?? existing.dateKey ?? todayISO(), 20),
      isFavorite: meta.isFavorite ?? Boolean(mergedData.is_favorite),
      isPinned: meta.isPinned ?? Boolean(mergedData.is_pinned),
      isLocked: meta.isLocked ?? Boolean(mergedData.is_locked),
      data: mergedData,
      updatedAt: serverTimestamp(),
    });
    return { ...mergedData, id: Number(id) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function deleteRecord(uid: string, id: string, softDeleteType?: 'diary' | 'note' | 'office_note' | 'memory' | 'task' | 'goal'): Promise<void> {
  const path = `users/${uid}/records/${id}`;
  const ref = doc(db, 'users', uid, 'records', id);
  try {
    if (softDeleteType) {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const existing = snap.data() as RawRecordDoc;
        await createRecord(uid, 'recycle_bin', {
          item_type: softDeleteType,
          original_id: Number(id),
          title: existing.title || String(existing.data.title || 'Untitled item'),
          payload: existing.data,
          deleted_at: new Date().toISOString(),
        });
      }
    }
    await deleteDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function hydrateItem(row: { id: string; raw: RawRecordDoc }): Record<string, unknown> {
  return {
    ...row.raw.data,
    id: Number(row.id),
    created_at: row.raw.data.created_at || tsToISO(row.raw.createdAt),
    updated_at: row.raw.data.updated_at || tsToISO(row.raw.updatedAt),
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

// ---------- Admin Operations (Metadata ONLY — never private records) ----------
export async function adminListUsers(): Promise<AdminUserRow[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const r = d.data();
      return {
        uid: d.id,
        name: String(r.name || 'Friend'),
        email: String(r.email || ''),
        role: r.role === 'admin' ? 'admin' : 'user',
        status: r.status === 'disabled' ? 'disabled' : 'active',
        createdAt: tsToISO(r.createdAt),
        updatedAt: tsToISO(r.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminSetUserStatus(targetUid: string, status: 'active' | 'disabled'): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteUser(targetUid: string): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'users', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Unified API Router for Firestore-backed KISSUU endpoints ----------
export async function dispatchFirestoreRequest<T>(
  method: string,
  fullPath: string,
  body?: Record<string, unknown>
): Promise<T | undefined> {
  const [pathname, queryStr] = fullPath.split('?');
  const params = new URLSearchParams(queryStr || '');
  const m = method.toUpperCase();

  // Profile endpoints
  if (pathname === '/api/profile' && m === 'PUT') {
    const uid = requireUid();
    const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
    const safeKeys = [
      'name', 'bio', 'location', 'avatar_url', 'theme', 'accent',
      'language', 'ui_lang', 'ai_persona', 'notify_reminders', 'ai_memory_consent',
    ];
    for (const k of safeKeys) {
      if (body && body[k] !== undefined) {
        if (k === 'notify_reminders' || k === 'ai_memory_consent') {
          allowed[k] = body[k] ? 1 : 0;
        } else if (k === 'name') {
          allowed[k] = clampStr(body[k], 80, 'Friend');
        } else if (k === 'bio') {
          allowed[k] = clampStr(body[k], 400);
        } else if (k === 'location') {
          allowed[k] = clampStr(body[k], 100);
        } else if (k === 'avatar_url') {
          allowed[k] = clampStr(body[k], 32000);
        } else {
          allowed[k] = body[k];
        }
      }
    }
    try {
      await updateDoc(doc(db, 'users', uid), allowed);
      const user = await ensureUserProfile();
      return { user } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }

  if (pathname === '/api/profile' && m === 'DELETE') {
    const uid = requireUid();
    const allRecs = await getDocs(query(collection(db, 'users', uid, 'records'), where('ownerId', '==', uid), limit(300)));
    for (const d of allRecs.docs) await deleteDoc(d.ref);
    await deleteDoc(doc(db, 'users', uid));
    return { ok: true } as T;
  }

  if (pathname === '/api/profile/app-lock' && m === 'POST') {
    const uid = requireUid();
    const enabled = Boolean(body?.enabled);
    const pin = String(body?.pin || '');
    const ref = doc(db, 'users', uid);
    if (enabled) {
      if (pin) {
        if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN must be 4 to 6 digits.');
        const salt = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
        const digest = await sha256Hex(`${salt}:${pin}`);
        await updateDoc(ref, { app_lock_enabled: 1, app_lock_salt: salt, app_lock_digest: digest, updatedAt: serverTimestamp() });
      } else {
        const snap = await getDoc(ref);
        if (!snap.exists() || !snap.data().app_lock_digest) throw new Error('Please set a 4 to 6 digit PIN first.');
        await updateDoc(ref, { app_lock_enabled: 1, updatedAt: serverTimestamp() });
      }
    } else {
      await updateDoc(ref, { app_lock_enabled: 0, updatedAt: serverTimestamp() });
    }
    const user = await ensureUserProfile();
    return { user } as T;
  }

  if (pathname === '/api/profile/app-lock/verify' && m === 'POST') {
    const uid = requireUid();
    const pin = String(body?.pin || '');
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) throw new Error('Profile not found.');
    const r = snap.data();
    const digest = await sha256Hex(`${r.app_lock_salt || ''}:${pin}`);
    if (!r.app_lock_digest || digest !== r.app_lock_digest) {
      throw new Error('Incorrect PIN.');
    }
    return { ok: true } as T;
  }

  // Dashboard aggregation
  if (pathname === '/api/dashboard' && m === 'GET') {
    const uid = requireUid();
    const today = todayISO();
    const [diaryRows, taskRows, eventRows, moodRows, memRows, goalRows] = await Promise.all([
      listRecords(uid, 'diary', 120),
      listRecords(uid, 'task', 120),
      listRecords(uid, 'event', 80),
      listRecords(uid, 'mood', 80),
      listRecords(uid, 'memory', 60),
      listRecords(uid, 'goal', 60),
    ]);
    const diaries = diaryRows.map(hydrateItem);
    const tasks = taskRows.map(hydrateItem);
    const events = eventRows.map(hydrateItem);
    const moods = moodRows.map(hydrateItem);
    const memories = memRows.map(hydrateItem);

    const todayMood = moods.find((x) => x.mood_date === today) || null;
    const todayDiary = diaries.find((x) => x.entry_date === today) || null;
    const todayTasks = tasks.filter((x) => x.task_date === today);
    const tasksTodayTotal = todayTasks.length;
    const tasksTodayCompleted = todayTasks.filter((x) => Number(x.is_completed) === 1).length;
    const tasksPending = tasks.filter((x) => Number(x.is_completed) === 0).length;
    const writingStreak = calculateStreak(diaries.map((d) => String(d.entry_date || '')));
    const productivityScore = Math.min(
      100,
      Math.round(
        (tasksTodayTotal > 0 ? (tasksTodayCompleted / tasksTodayTotal) * 60 : 30) +
          (todayDiary ? 25 : 0) +
          (todayMood ? 15 : 0)
      )
    );
    const dayIndex = Math.floor(Date.now() / 86400000) % DAILY_QUOTES.length;
    const monthlyActivity = Array.from({ length: 14 }, (_, idx) => {
      const dt = new Date(Date.now() - (13 - idx) * 86400000);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const mLog = moods.find((x) => x.mood_date === iso);
      return {
        date: iso,
        day: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        diary: diaries.filter((d) => d.entry_date === iso).length,
        tasks: tasks.filter((t) => t.task_date === iso && Number(t.is_completed) === 1).length,
        mood: mLog ? Number(mLog.score || 3) : null,
      };
    });

    return {
      today,
      quote: DAILY_QUOTES[dayIndex],
      todayMood,
      todayDiary,
      tasksTodayTotal,
      tasksTodayCompleted,
      tasksPending,
      productivityScore,
      writingStreak,
      totalEntries: diaries.length,
      totalMemories: memories.length,
      totalGoals: goalRows.length,
      upcomingEvents: events.filter((e) => String(e.event_date || '') >= today).slice(0, 6),
      recentEntries: diaries.slice(0, 5),
      recentMemories: memories.slice(0, 4),
      monthlyActivity,
      pendingTasksList: tasks.filter((t) => Number(t.is_completed) === 0).slice(0, 6),
    } as T;
  }

  // Diary
  if (pathname === '/api/diary' && m === 'GET') {
    const uid = requireUid();
    let entries: Array<Record<string, unknown>> = (await listRecords(uid, 'diary', 200)).map((r) => {
      const item = hydrateItem(r);
      const locked = Boolean(item.is_locked);
      return {
        ...item,
        user_id: userNumericId(uid),
        content: locked ? '' : String(item.content || ''),
        attachments: locked ? [] : Array.isArray(item.attachments) ? item.attachments : [],
        has_lock_pin: Boolean(item.lock_digest),
      };
    });
    const search = (params.get('search') || '').toLowerCase();
    const cat = params.get('category') || '';
    const mood = params.get('mood') || '';
    const date = params.get('date') || '';
    if (search) entries = entries.filter((e) => `${e.title} ${e.subtitle} ${e.content} ${e.tags}`.toLowerCase().includes(search));
    if (cat && cat !== 'All') entries = entries.filter((e) => e.category === cat);
    if (mood && mood !== 'All') entries = entries.filter((e) => e.mood === mood);
    if (date) entries = entries.filter((e) => e.entry_date === date);
    entries.sort((a, b) => Number(b.is_pinned || 0) - Number(a.is_pinned || 0) || String(b.entry_date || '').localeCompare(String(a.entry_date || '')));
    return { entries } as T;
  }
  if (pathname === '/api/diary' && m === 'POST') {
    const uid = requireUid();
    const d = body || {};
    const now = new Date();
    const lockPin = String(d.lock_pin || '');
    let lock_salt = '';
    let lock_digest = '';
    if (d.is_locked && lockPin) {
      lock_salt = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      lock_digest = await sha256Hex(`${lock_salt}:${lockPin}`);
    }
    const payload = {
      title: clampStr(d.title || 'Untitled page', 200),
      subtitle: clampStr(d.subtitle || '', 240),
      content: String(d.content || ''),
      category: clampStr(d.category || 'Personal Life', 60),
      mood: clampStr(d.mood || 'Calm', 40),
      entry_date: String(d.entry_date || todayISO()),
      entry_time: String(d.entry_time || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`),
      is_favorite: d.is_favorite ? 1 : 0,
      is_pinned: d.is_pinned ? 1 : 0,
      is_locked: d.is_locked ? 1 : 0,
      lock_salt,
      lock_digest,
      tags: String(d.tags || ''),
      attachments: Array.isArray(d.attachments) ? d.attachments : [],
    };
    const rec = await createRecord(uid, 'diary', payload, {
      title: payload.title,
      category: payload.category,
      dateKey: payload.entry_date,
      isFavorite: Boolean(payload.is_favorite),
      isPinned: Boolean(payload.is_pinned),
      isLocked: Boolean(payload.is_locked),
    });
    return { entry: { ...hydrateItem(rec), has_lock_pin: Boolean(lock_digest) } } as T;
  }
  const diaryUnlockMatch = pathname.match(/^\/api\/diary\/([^/]+)\/unlock$/);
  if (diaryUnlockMatch && m === 'POST') {
    const uid = requireUid();
    const id = diaryUnlockMatch[1];
    const snap = await getDoc(doc(db, 'users', uid, 'records', id));
    if (!snap.exists()) throw new Error('Entry not found.');
    const item = hydrateItem({ id, raw: snap.data() as RawRecordDoc });
    const pin = String(body?.pin || '');
    if (item.lock_digest) {
      const digest = await sha256Hex(`${item.lock_salt || ''}:${pin}`);
      if (digest !== item.lock_digest) throw new Error('Incorrect diary PIN.');
    }
    return { entry: { ...item, has_lock_pin: Boolean(item.lock_digest) } } as T;
  }
  const diaryIdMatch = pathname.match(/^\/api\/diary\/([^/]+)$/);
  if (diaryIdMatch) {
    const uid = requireUid();
    const id = diaryIdMatch[1];
    if (m === 'PUT') {
      const d = { ...(body || {}) };
      if (d.lock_pin) {
        const salt = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
        d.lock_salt = salt;
        d.lock_digest = await sha256Hex(`${salt}:${String(d.lock_pin)}`);
        delete d.lock_pin;
      }
      const updated = await updateRecord(uid, id, d);
      return { entry: { ...updated, has_lock_pin: Boolean(updated.lock_digest) } } as T;
    }
    if (m === 'DELETE') {
      await deleteRecord(uid, id, 'diary');
      return { ok: true } as T;
    }
  }

  // Generic CRUD helper for office/logs, office/notes, tasks, events, moods, memories, goals, notes, self-care
  const simpleMap: Array<{ prefix: string; type: RecordType; listKey: string; itemKey: string; softDelete?: 'note' | 'office_note' | 'memory' | 'task' | 'goal' }> = [
    { prefix: '/api/office/logs', type: 'office_log', listKey: 'logs', itemKey: 'log' },
    { prefix: '/api/office/notes', type: 'office_note', listKey: 'notes', itemKey: 'note', softDelete: 'office_note' },
    { prefix: '/api/tasks', type: 'task', listKey: 'tasks', itemKey: 'task', softDelete: 'task' },
    { prefix: '/api/events', type: 'event', listKey: 'events', itemKey: 'event' },
    { prefix: '/api/moods', type: 'mood', listKey: 'moods', itemKey: 'mood' },
    { prefix: '/api/memories', type: 'memory', listKey: 'memories', itemKey: 'memory', softDelete: 'memory' },
    { prefix: '/api/goals', type: 'goal', listKey: 'goals', itemKey: 'goal', softDelete: 'goal' },
    { prefix: '/api/notes', type: 'note', listKey: 'notes', itemKey: 'note', softDelete: 'note' },
    { prefix: '/api/self-care', type: 'self_care', listKey: 'logs', itemKey: 'log' },
  ];

  for (const cfg of simpleMap) {
    if (pathname === cfg.prefix && m === 'GET') {
      const uid = requireUid();
      const rows = (await listRecords(uid, cfg.type, 200)).map(hydrateItem);
      return { [cfg.listKey]: rows } as T;
    }
    if (pathname === cfg.prefix && m === 'POST') {
      const uid = requireUid();
      const d = { ...(body || {}) };
      if (cfg.type === 'mood') d.score = MOOD_SCORES[String(d.mood || 'Calm')] ?? 3;
      if (cfg.type === 'task') {
        d.is_completed = d.is_completed ? 1 : 0;
        d.task_date = d.task_date || todayISO();
      }
      const rec = await createRecord(uid, cfg.type, d);
      return { [cfg.itemKey]: hydrateItem(rec) } as T;
    }
    if (pathname.startsWith(cfg.prefix + '/')) {
      const id = pathname.slice(cfg.prefix.length + 1);
      if (id && !id.includes('/')) {
        const uid = requireUid();
        if (m === 'PUT') {
          const updated = await updateRecord(uid, id, body || {});
          return { [cfg.itemKey]: updated } as T;
        }
        if (m === 'DELETE') {
          await deleteRecord(uid, id, cfg.softDelete);
          return { ok: true } as T;
        }
      }
    }
  }

  // Habits
  if (pathname === '/api/habits' && m === 'GET') {
    const uid = requireUid();
    const [habitRows, logRows] = await Promise.all([listRecords(uid, 'habit', 60), listRecords(uid, 'habit_log', 500)]);
    const habits = habitRows.map((hr) => {
      const item = hydrateItem(hr);
      const hid = Number(hr.id);
      const logs: Record<string, boolean> = {};
      const dates: string[] = [];
      for (const lr of logRows) {
        if (Number(lr.raw.data.habit_id) === hid && lr.raw.data.completed) {
          const dStr = String(lr.raw.data.log_date);
          logs[dStr] = true;
          dates.push(dStr);
        }
      }
      return { ...item, logs, streak: calculateStreak(dates) };
    });
    return { habits } as T;
  }
  if (pathname === '/api/habits' && m === 'POST') {
    const uid = requireUid();
    const rec = await createRecord(uid, 'habit', {
      name: clampStr(body?.name || 'Daily habit', 120),
      category: clampStr(body?.category || 'Wellness', 50),
      target_per_week: Math.max(1, Math.min(7, Number(body?.target_per_week || 7))),
    });
    return { id: Number(rec.id) } as T;
  }
  const habitToggleMatch = pathname.match(/^\/api\/habits\/([^/]+)\/toggle$/);
  if (habitToggleMatch && m === 'POST') {
    const uid = requireUid();
    const hid = Number(habitToggleMatch[1]);
    const date = String(body?.date || todayISO());
    const logs = await listRecords(uid, 'habit_log', 500);
    const existing = logs.find((l) => Number(l.raw.data.habit_id) === hid && String(l.raw.data.log_date) === date);
    if (existing) {
      await deleteRecord(uid, existing.id);
      return { completed: false } as T;
    }
    await createRecord(uid, 'habit_log', { habit_id: hid, log_date: date, completed: 1 }, { dateKey: date });
    return { completed: true } as T;
  }
  const habitDelMatch = pathname.match(/^\/api\/habits\/([^/]+)$/);
  if (habitDelMatch && m === 'DELETE') {
    const uid = requireUid();
    await deleteRecord(uid, habitDelMatch[1]);
    return { ok: true } as T;
  }

  // Future Letters
  if (pathname === '/api/future-letters' && m === 'GET') {
    const uid = requireUid();
    const today = todayISO();
    const rows = (await listRecords(uid, 'future_letter', 100)).map((r) => {
      const item = hydrateItem(r);
      const isLocked = String(item.unlock_date || '') > today;
      return { ...item, content: isLocked ? '' : String(item.content || ''), is_locked: isLocked };
    });
    return { letters: rows, today } as T;
  }
  if (pathname === '/api/future-letters' && m === 'POST') {
    const uid = requireUid();
    const rec = await createRecord(uid, 'future_letter', {
      title: clampStr(body?.title || 'Letter to future me', 150),
      content: String(body?.content || ''),
      unlock_date: String(body?.unlock_date || todayISO()),
      mood: String(body?.mood || 'Hopeful'),
      is_opened: 0,
    });
    return { id: Number(rec.id) } as T;
  }
  const letterOpenMatch = pathname.match(/^\/api\/future-letters\/([^/]+)\/open$/);
  if (letterOpenMatch && m === 'POST') {
    const uid = requireUid();
    const id = letterOpenMatch[1];
    const snap = await getDoc(doc(db, 'users', uid, 'records', id));
    if (!snap.exists()) throw new Error('Letter not found.');
    const item = hydrateItem({ id, raw: snap.data() as RawRecordDoc });
    if (String(item.unlock_date || '') > todayISO()) {
      throw new Error(`This letter stays sealed until ${item.unlock_date}.`);
    }
    await updateRecord(uid, id, { is_opened: 1 });
    return { letter: { ...item, is_opened: 1, is_locked: false } } as T;
  }
  const letterDelMatch = pathname.match(/^\/api\/future-letters\/([^/]+)$/);
  if (letterDelMatch && m === 'DELETE') {
    await deleteRecord(requireUid(), letterDelMatch[1]);
    return { ok: true } as T;
  }

  // Recycle Bin
  if (pathname === '/api/recycle-bin' && m === 'GET') {
    const uid = requireUid();
    const items = (await listRecords(uid, 'recycle_bin', 120)).map((r) => ({
      id: Number(r.id),
      item_type: String(r.raw.data.item_type || 'note'),
      original_id: Number(r.raw.data.original_id || 0),
      title: String(r.raw.data.title || 'Deleted item'),
      deleted_at: String(r.raw.data.deleted_at || tsToISO(r.raw.createdAt)),
    }));
    return { items } as T;
  }
  const binRestoreMatch = pathname.match(/^\/api\/recycle-bin\/([^/]+)\/restore$/);
  if (binRestoreMatch && m === 'POST') {
    const uid = requireUid();
    const id = binRestoreMatch[1];
    const snap = await getDoc(doc(db, 'users', uid, 'records', id));
    if (!snap.exists()) throw new Error('Deleted item not found.');
    const d = (snap.data() as RawRecordDoc).data;
    const t = String(d.item_type) as RecordType;
    await createRecord(uid, t, (d.payload || {}) as Record<string, unknown>);
    await deleteDoc(snap.ref);
    return { ok: true } as T;
  }
  const binDelMatch = pathname.match(/^\/api\/recycle-bin\/([^/]+)$/);
  if (binDelMatch && m === 'DELETE') {
    await deleteRecord(requireUid(), binDelMatch[1]);
    return { ok: true } as T;
  }
  if (pathname === '/api/recycle-bin' && m === 'DELETE') {
    const uid = requireUid();
    const items = await listRecords(uid, 'recycle_bin', 200);
    for (const it of items) await deleteRecord(uid, it.id);
    return { ok: true } as T;
  }

  // AI Conversations (stored privately in Firestore; replies come from server /api/ai/generate)
  if (pathname === '/api/ai/conversations' && m === 'GET') {
    const uid = requireUid();
    const [convs, msgs] = await Promise.all([listRecords(uid, 'ai_conversation', 60), listRecords(uid, 'ai_message', 300)]);
    return {
      conversations: convs.map((c) => ({
        ...hydrateItem(c),
        message_count: msgs.filter((mRow) => Number(mRow.raw.data.conversation_id) === Number(c.id)).length,
      })),
    } as T;
  }
  if (pathname === '/api/ai/conversations' && m === 'POST') {
    const uid = requireUid();
    const title = clampStr(body?.title || 'New conversation', 100);
    const conv = await createRecord(uid, 'ai_conversation', { title });
    const name = auth.currentUser?.displayName || 'Friend';
    const welcome = await createRecord(uid, 'ai_message', {
      conversation_id: Number(conv.id),
      role: 'assistant',
      content: `Hey ${name}! ♡ I'm KISSUU, your little AI bestie. Tell me about your day, your dreams, your worries or anything on your mind. I'm always here for you!`,
    });
    return { conversation: hydrateItem(conv), messages: [hydrateItem(welcome)] } as T;
  }
  const aiMsgsMatch = pathname.match(/^\/api\/ai\/conversations\/([^/]+)\/messages$/);
  if (aiMsgsMatch && m === 'GET') {
    const uid = requireUid();
    const cid = Number(aiMsgsMatch[1]);
    const msgs = (await listRecords(uid, 'ai_message', 300))
      .map(hydrateItem)
      .filter((x) => Number(x.conversation_id) === cid)
      .sort((a, b) => Number(a.id) - Number(b.id));
    return { messages: msgs } as T;
  }
  const aiClearMatch = pathname.match(/^\/api\/ai\/conversations\/([^/]+)\/clear$/);
  if (aiClearMatch && m === 'POST') {
    const uid = requireUid();
    const cid = Number(aiClearMatch[1]);
    const msgs = await listRecords(uid, 'ai_message', 300);
    for (const row of msgs) {
      if (Number(row.raw.data.conversation_id) === cid) await deleteRecord(uid, row.id);
    }
    const welcome = await createRecord(uid, 'ai_message', {
      conversation_id: cid,
      role: 'assistant',
      content: `Fresh start! ♡ What's on your mind right now?`,
    });
    return { messages: [hydrateItem(welcome)] } as T;
  }
  const aiConvDelMatch = pathname.match(/^\/api\/ai\/conversations\/([^/]+)$/);
  if (aiConvDelMatch && m === 'DELETE') {
    const uid = requireUid();
    const cid = Number(aiConvDelMatch[1]);
    const msgs = await listRecords(uid, 'ai_message', 300);
    for (const row of msgs) {
      if (Number(row.raw.data.conversation_id) === cid) await deleteRecord(uid, row.id);
    }
    await deleteRecord(uid, aiConvDelMatch[1]);
    return { ok: true } as T;
  }

  // Global Search
  if (pathname === '/api/search' && m === 'GET') {
    const uid = requireUid();
    const q = (params.get('q') || '').trim().toLowerCase();
    const from = params.get('from') || '';
    const to = params.get('to') || '';
    const [diary, officeNotes, officeLogs, tasks, events, memories, goals, notes, aiMsgs] = await Promise.all([
      listRecords(uid, 'diary', 120),
      listRecords(uid, 'office_note', 80),
      listRecords(uid, 'office_log', 80),
      listRecords(uid, 'task', 100),
      listRecords(uid, 'event', 80),
      listRecords(uid, 'memory', 80),
      listRecords(uid, 'goal', 60),
      listRecords(uid, 'note', 100),
      listRecords(uid, 'ai_message', 100),
    ]);
    const filterRows = (rows: Array<{ id: string; raw: RawRecordDoc }>) =>
      rows
        .map(hydrateItem)
        .filter((it) => {
          const text = JSON.stringify(it).toLowerCase();
          if (q && !text.includes(q)) return false;
          const dateVal = String(it.entry_date || it.log_date || it.task_date || it.event_date || it.memory_date || String(it.created_at || '').slice(0, 10));
          if (from && dateVal < from) return false;
          if (to && dateVal > to) return false;
          return true;
        })
        .slice(0, 20);
    return {
      diary: filterRows(diary).filter((d) => !d.is_locked),
      officeNotes: filterRows(officeNotes),
      officeLogs: filterRows(officeLogs),
      tasks: filterRows(tasks),
      events: filterRows(events),
      memories: filterRows(memories),
      goals: filterRows(goals),
      notes: filterRows(notes),
      aiMessages: filterRows(aiMsgs).map((mItem) => ({ ...mItem, conversation_title: 'KISSUU AI Chat' })),
    } as T;
  }

  // Reports Summary & Life Progress
  if (pathname === '/api/reports/summary' && m === 'GET') {
    const uid = requireUid();
    const period = params.get('period') || 'weekly';
    const days = period === 'daily' ? 1 : period === 'monthly' ? 30 : 7;
    const startDt = new Date(Date.now() - (days - 1) * 86400000);
    const startISO = `${startDt.getFullYear()}-${String(startDt.getMonth() + 1).padStart(2, '0')}-${String(startDt.getDate()).padStart(2, '0')}`;
    const [diaryRows, taskRows, officeRows, habitRows, habitLogRows, moodRows, goalRows, selfCareRows] = await Promise.all([
      listRecords(uid, 'diary', 150),
      listRecords(uid, 'task', 150),
      listRecords(uid, 'office_log', 100),
      listRecords(uid, 'habit', 60),
      listRecords(uid, 'habit_log', 400),
      listRecords(uid, 'mood', 150),
      listRecords(uid, 'goal', 60),
      listRecords(uid, 'self_care', 100),
    ]);
    const diaryCount = diaryRows.filter((r) => String(r.raw.data.entry_date || '') >= startISO).length;
    const tasksPeriod = taskRows.filter((r) => String(r.raw.data.task_date || '') >= startISO);
    const tasksDone = tasksPeriod.filter((r) => Number(r.raw.data.is_completed) === 1).length;
    const officeLogs = officeRows.map(hydrateItem).filter((l) => String(l.log_date || '') >= startISO);
    const checkins = habitLogRows.filter((l) => String(l.raw.data.log_date || '') >= startISO).length;
    const habitCompletionPct = habitRows.length > 0 ? Math.min(100, Math.round((checkins / (habitRows.length * days)) * 100)) : 0;
    const selfCareCount = selfCareRows.filter((s) => String(s.raw.data.log_date || '') >= startISO).length;
    const goals = goalRows.map(hydrateItem);
    const avgGoalProgress = goals.length > 0 ? Math.round(goals.reduce((s, g) => s + Number(g.progress || 0), 0) / goals.length) : 0;
    const moodsPeriod = moodRows.map(hydrateItem).filter((mRow) => String(mRow.mood_date || '') >= startISO);
    const moodMap = new Map<string, { mood: string; count: number; sum: number }>();
    for (const mr of moodsPeriod) {
      const name = String(mr.mood || 'Calm');
      const cur = moodMap.get(name) || { mood: name, count: 0, sum: 0 };
      cur.count++;
      cur.sum += Number(mr.score || 3);
      moodMap.set(name, cur);
    }
    const moodBreakdown = Array.from(moodMap.values()).map((x) => ({ mood: x.mood, count: x.count, avg_score: x.sum / x.count }));
    const writingPct = Math.min(100, Math.round((diaryCount / Math.max(1, Math.min(days, 10))) * 100));
    const taskPct = tasksPeriod.length > 0 ? Math.round((tasksDone / tasksPeriod.length) * 100) : 0;
    const selfCarePct = Math.min(100, Math.round((selfCareCount / Math.max(1, Math.min(days, 7))) * 100));
    const lifeProgressScore = Math.round(writingPct * 0.25 + habitCompletionPct * 0.25 + avgGoalProgress * 0.2 + taskPct * 0.15 + selfCarePct * 0.15);

    return {
      period,
      startDate: startISO,
      endDate: todayISO(),
      diaryCount,
      tasksTotal: tasksPeriod.length,
      tasksDone,
      officeLogsCount: officeLogs.length,
      selfCareCount,
      habitCompletionPct,
      avgGoalProgress,
      lifeProgressScore,
      moodBreakdown,
      recentMoods: moodsPeriod,
      goals,
      officeLearned: officeLogs.slice(0, 10),
    } as T;
  }

  // Backup Export & SQLite→Firestore Restore/Migration
  if (pathname === '/api/backup/export' && m === 'GET') {
    const uid = requireUid();
    const [diary, officeLogs, officeNotes, tasks, events, moods, memories, goals, habits, notes, futureLetters, selfCareLogs] = await Promise.all([
      listRecords(uid, 'diary', 400),
      listRecords(uid, 'office_log', 200),
      listRecords(uid, 'office_note', 200),
      listRecords(uid, 'task', 300),
      listRecords(uid, 'event', 200),
      listRecords(uid, 'mood', 200),
      listRecords(uid, 'memory', 200),
      listRecords(uid, 'goal', 100),
      listRecords(uid, 'habit', 100),
      listRecords(uid, 'note', 300),
      listRecords(uid, 'future_letter', 100),
      listRecords(uid, 'self_care', 200),
    ]);
    return {
      app: 'KISSUU – My Personal Space',
      version: 3,
      exportedAt: new Date().toISOString(),
      diary: diary.map(hydrateItem),
      officeLogs: officeLogs.map(hydrateItem),
      officeNotes: officeNotes.map(hydrateItem),
      tasks: tasks.map(hydrateItem),
      events: events.map(hydrateItem),
      moods: moods.map(hydrateItem),
      memories: memories.map(hydrateItem),
      goals: goals.map(hydrateItem),
      habits: habits.map(hydrateItem),
      notes: notes.map(hydrateItem),
      futureLetters: futureLetters.map(hydrateItem),
      selfCareLogs: selfCareLogs.map(hydrateItem),
    } as T;
  }

  if (pathname === '/api/backup/restore' && m === 'POST') {
    const uid = requireUid();
    if (!body || body.app !== 'KISSUU – My Personal Space') {
      throw new Error('Invalid KISSUU backup file.');
    }
    let restored = 0;
    const importList = async (arr: unknown, type: RecordType) => {
      if (!Array.isArray(arr)) return;
      for (const raw of arr as Array<Record<string, unknown>>) {
        const clean = { ...raw };
        delete clean.id;
        delete clean.user_id;
        delete clean.lock_hash;
        await createRecord(uid, type, clean);
        restored++;
      }
    };
    await importList(body.diary, 'diary');
    await importList(body.officeLogs, 'office_log');
    await importList(body.officeNotes, 'office_note');
    await importList(body.tasks, 'task');
    await importList(body.events, 'event');
    await importList(body.moods, 'mood');
    await importList(body.memories, 'memory');
    await importList(body.goals, 'goal');
    await importList(body.habits, 'habit');
    await importList(body.notes, 'note');
    await importList(body.futureLetters, 'future_letter');
    await importList(body.selfCareLogs, 'self_care');
    return { ok: true, restored } as T;
  }

  // Free Cloud File Storage (stored privately in per-user Firestore records; Admin denied)
  if (pathname === '/api/uploads' && m === 'POST') {
    const uid = requireUid();
    const dataUrl = String(body?.dataUrl || '');
    if (!dataUrl.startsWith('data:') || dataUrl.length > 900000) {
      throw new Error('File exceeds the free cloud storage size limit (~600 KB).');
    }
    const mime = clampStr(body?.type || 'application/octet-stream', 80);
    const originalName = clampStr(body?.name || 'file', 140);
    const category = clampStr(body?.category || 'General', 50);
    const sizeBytes = Number(body?.sizeBytes || Math.floor((dataUrl.length * 3) / 4));
    const filename = `vf_${nextId()}`;
    await createRecord(uid, 'vault_file', {
      filename,
      original_name: originalName,
      mime_type: mime,
      category,
      size_bytes: sizeBytes,
      url: dataUrl,
      created_at: new Date().toISOString(),
    }, { title: originalName, category });
    return { url: dataUrl, name: originalName, type: mime, category, filename } as T;
  }
  if (pathname === '/api/vault' && m === 'GET') {
    const uid = requireUid();
    const rows = await listRecords(uid, 'vault_file', 120);
    const files = rows.map((r) => {
      const it = hydrateItem(r);
      return {
        filename: String(it.filename || r.id),
        original_name: String(it.original_name || 'file'),
        mime_type: String(it.mime_type || 'application/octet-stream'),
        category: String(it.category || 'General'),
        url: String(it.url || ''),
        size_bytes: Number(it.size_bytes || 0),
        created_at: String(it.created_at || ''),
      };
    });
    return { files } as T;
  }
  const vaultPatchMatch = pathname.match(/^\/api\/vault\/([^/]+)$/);
  if (vaultPatchMatch && m === 'PATCH') {
    const uid = requireUid();
    const targetName = decodeURIComponent(vaultPatchMatch[1]);
    const rows = await listRecords(uid, 'vault_file', 120);
    const found = rows.find((r) => String(r.raw.data.filename || r.id) === targetName);
    if (!found) throw new Error('File not found.');
    const nextCat = clampStr(body?.category || 'General', 50);
    await updateRecord(uid, found.id, { category: nextCat }, { category: nextCat });
    return { ok: true } as T;
  }
  const vaultDelMatch = pathname.match(/^\/api\/vault\/([^/]+)$/);
  if (vaultDelMatch && m === 'DELETE') {
    const uid = requireUid();
    const targetName = decodeURIComponent(vaultDelMatch[1]);
    const rows = await listRecords(uid, 'vault_file', 120);
    const found = rows.find((r) => String(r.raw.data.filename || r.id) === targetName);
    if (!found) throw new Error('File not found.');
    await deleteRecord(uid, found.id);
    return { ok: true } as T;
  }

  return undefined;
}

// ---------- AI Chat Helpers (private per-user Firestore records) ----------
export async function getUserAIPersona(): Promise<{ userName: string; language: string; persona: string }> {
  const uid = requireUid();
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return { userName: auth.currentUser?.displayName || 'Friend', language: 'mixed', persona: 'bestie' };
    }
    const r = snap.data();
    return {
      userName: String(r.name || auth.currentUser?.displayName || 'Friend'),
      language: String(r.language || 'mixed'),
      persona: String(r.ai_persona || 'bestie'),
    };
  } catch {
    return { userName: auth.currentUser?.displayName || 'Friend', language: 'mixed', persona: 'bestie' };
  }
}

export async function getAIChatHistory(conversationId: number): Promise<Array<{ role: 'user' | 'assistant'; content: string }>> {
  const uid = requireUid();
  const rows = await listRecords(uid, 'ai_message', 100);
  return rows
    .filter((r) => Number(r.raw.data.conversation_id) === Number(conversationId))
    .sort((a, b) => Number(a.id) - Number(b.id))
    .slice(-24)
    .map((r) => ({
      role: (r.raw.data.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: clampStr(r.raw.data.content, 6000),
    }));
}

export async function buildAuthorizedAIContext(): Promise<string> {
  const uid = requireUid();
  const [diary, moods, tasks, goals] = await Promise.all([
    listRecords(uid, 'diary', 12),
    listRecords(uid, 'mood', 10),
    listRecords(uid, 'task', 15),
    listRecords(uid, 'goal', 10),
  ]);
  const unlockedDiary = diary
    .filter((d) => !d.raw.isLocked && !d.raw.data.is_locked)
    .slice(0, 5)
    .map((d) => `- [${d.raw.data.entry_date || ''}] ${clampStr(d.raw.data.title, 80)} (${d.raw.data.mood || 'Calm'}): ${clampStr(d.raw.data.content, 240)}`);
  const recentMoods = moods
    .slice(0, 5)
    .map((m) => `- [${m.raw.data.mood_date || ''}] ${m.raw.data.mood || 'Calm'}${m.raw.data.reason ? `: ${clampStr(m.raw.data.reason, 100)}` : ''}`);
  const pendingTasks = tasks
    .filter((t) => Number(t.raw.data.is_completed) !== 1)
    .slice(0, 6)
    .map((t) => `- ${clampStr(t.raw.data.title, 100)} (${t.raw.data.task_date || ''})`);
  const activeGoals = goals
    .slice(0, 5)
    .map((g) => `- ${clampStr(g.raw.data.title, 100)} (${Number(g.raw.data.progress || 0)}%)`);

  return [
    unlockedDiary.length ? `Recent unlocked diary entries:\n${unlockedDiary.join('\n')}` : '',
    recentMoods.length ? `Recent moods:\n${recentMoods.join('\n')}` : '',
    pendingTasks.length ? `Pending tasks:\n${pendingTasks.join('\n')}` : '',
    activeGoals.length ? `Active goals:\n${activeGoals.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 6000);
}

export async function saveAIChatTurn(
  conversationId: number,
  userText: string,
  assistantText: string
): Promise<{ userMessage: Record<string, unknown>; assistantMessage: Record<string, unknown> }> {
  const uid = requireUid();
  const userRec = await createRecord(uid, 'ai_message', {
    conversation_id: Number(conversationId),
    role: 'user',
    content: userText,
  });
  const botRec = await createRecord(uid, 'ai_message', {
    conversation_id: Number(conversationId),
    role: 'assistant',
    content: assistantText,
  });

  // Update conversation title if it's still default
  try {
    const convRef = doc(db, 'users', uid, 'records', String(conversationId));
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      const existing = snap.data() as RawRecordDoc;
      const curTitle = String(existing.data.title || '');
      const nextTitle =
        curTitle === 'New conversation' || curTitle === 'Welcome chat with KISSUU AI'
          ? userText.slice(0, 48).replace(/\s+/g, ' ').trim() || curTitle
          : curTitle;
      await updateDoc(convRef, {
        title: clampStr(nextTitle, 100),
        data: { ...existing.data, title: clampStr(nextTitle, 100) },
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal title update
  }

  return {
    userMessage: hydrateItem(userRec),
    assistantMessage: hydrateItem(botRec),
  };
}

