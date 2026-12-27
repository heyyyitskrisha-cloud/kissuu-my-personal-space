import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const DB_PATH = path.resolve(DATA_DIR, 'kissuu.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`PRAGMA journal_mode = WAL;`);
db.exec(`PRAGMA foreign_keys = ON;`);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    recovery_hash TEXT NOT NULL DEFAULT '',
    theme TEXT NOT NULL DEFAULT 'light',
    accent TEXT NOT NULL DEFAULT 'blush',
    language TEXT NOT NULL DEFAULT 'mixed',
    ai_persona TEXT NOT NULL DEFAULT 'bestie',
    notify_reminders INTEGER NOT NULL DEFAULT 1,
    ai_memory_consent INTEGER NOT NULL DEFAULT 0,
    ollama_url TEXT NOT NULL DEFAULT '',
    ollama_model TEXT NOT NULL DEFAULT 'gemma3',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS uploads (
    filename TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS diary_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Personal Life',
    mood TEXT NOT NULL DEFAULT 'Calm',
    entry_date TEXT NOT NULL,
    entry_time TEXT NOT NULL,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    is_locked INTEGER NOT NULL DEFAULT 0,
    lock_hash TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    attachments_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS office_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    log_date TEXT NOT NULL,
    arrival_time TEXT NOT NULL DEFAULT '09:30',
    leaving_time TEXT NOT NULL DEFAULT '18:30',
    completed_work TEXT NOT NULL DEFAULT '',
    pending_work TEXT NOT NULL DEFAULT '',
    instructions TEXT NOT NULL DEFAULT '',
    learned TEXT NOT NULL DEFAULT '',
    problems TEXT NOT NULL DEFAULT '',
    solutions TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS office_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    section TEXT NOT NULL DEFAULT 'Computer Learning',
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    shortcut_or_formula TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'General',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    task_date TEXT NOT NULL,
    due_time TEXT NOT NULL DEFAULT '',
    reminder_time TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'Medium',
    category TEXT NOT NULL DEFAULT 'Personal',
    is_completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    event_date TEXT NOT NULL,
    event_time TEXT NOT NULL DEFAULT '',
    event_type TEXT NOT NULL DEFAULT 'Personal',
    color TEXT NOT NULL DEFAULT '#b85c6e',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS moods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    mood TEXT NOT NULL,
    score INTEGER NOT NULL DEFAULT 4,
    reason TEXT NOT NULL DEFAULT '',
    thoughts TEXT NOT NULL DEFAULT '',
    mood_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS memories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    memory_date TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    album TEXT NOT NULL DEFAULT 'Special Moments',
    image_url TEXT NOT NULL DEFAULT '',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Personal Growth',
    description TEXT NOT NULL DEFAULT '',
    target_date TEXT NOT NULL DEFAULT '',
    progress INTEGER NOT NULL DEFAULT 0,
    is_completed INTEGER NOT NULL DEFAULT 0,
    milestones_json TEXT NOT NULL DEFAULT '[]',
    ai_suggestions TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Wellness',
    target_per_week INTEGER NOT NULL DEFAULT 7,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS habit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    habit_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    log_date TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 1,
    UNIQUE(habit_id, log_date),
    FOREIGN KEY (habit_id) REFERENCES habits(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS personal_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    section TEXT NOT NULL DEFAULT 'Important Notes',
    content TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ai_conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL DEFAULT 'New conversation',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ai_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_diary_user_date ON diary_entries(user_id, entry_date DESC);
  CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks(user_id, task_date DESC);
  CREATE INDEX IF NOT EXISTS idx_events_user_date ON events(user_id, event_date DESC);
  CREATE INDEX IF NOT EXISTS idx_moods_user_date ON moods(user_id, mood_date DESC);
  CREATE INDEX IF NOT EXISTS idx_memories_user_date ON memories(user_id, memory_date DESC);
  CREATE INDEX IF NOT EXISTS idx_office_logs_user_date ON office_logs(user_id, log_date DESC);
  CREATE INDEX IF NOT EXISTS idx_ai_msgs_conv ON ai_messages(conversation_id, id ASC);

  CREATE TABLE IF NOT EXISTS recycle_bin (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    item_type TEXT NOT NULL,
    original_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    deleted_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS future_letters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    unlock_date TEXT NOT NULL,
    mood TEXT NOT NULL DEFAULT 'Hopeful',
    is_opened INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS self_care_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    log_date TEXT NOT NULL,
    affirmation TEXT NOT NULL DEFAULT '',
    gratitude TEXT NOT NULL DEFAULT '',
    activity TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_recycle_user ON recycle_bin(user_id, deleted_at DESC);
  CREATE INDEX IF NOT EXISTS idx_future_letters_user ON future_letters(user_id, unlock_date ASC);
  CREATE INDEX IF NOT EXISTS idx_self_care_user_date ON self_care_logs(user_id, log_date DESC);
`);

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

ensureColumn('users', 'app_lock_hash', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'app_lock_enabled', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('users', 'ui_lang', "TEXT NOT NULL DEFAULT 'en'");
ensureColumn('uploads', 'category', "TEXT NOT NULL DEFAULT 'General'");

db.exec(`
  CREATE TABLE IF NOT EXISTS cloud_uploads (
    filename TEXT PRIMARY KEY,
    owner_uid TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cloud_sessions (
    token_hash TEXT PRIMARY KEY,
    owner_uid TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_cloud_uploads_owner ON cloud_uploads(owner_uid, created_at DESC);
`);

export function hashSecret(value: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(value: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(value, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function generateRecoveryCode(): string {
  const raw = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function seedStarterWorkspace(userId: number, displayName: string): void {
  const today = todayISO();
  const yesterdayDate = new Date(Date.now() - 86400000);
  const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, '0')}-${String(yesterdayDate.getDate()).padStart(2, '0')}`;
  const twoDaysAgoDate = new Date(Date.now() - 2 * 86400000);
  const twoDaysAgo = `${twoDaysAgoDate.getFullYear()}-${String(twoDaysAgoDate.getMonth() + 1).padStart(2, '0')}-${String(twoDaysAgoDate.getDate()).padStart(2, '0')}`;

  // Seed default habits
  const habitNames = [
    ['Wake up early', 'Morning', 7],
    ['Drink 8 glasses of water', 'Health', 7],
    ['Write in diary', 'Mindfulness', 7],
    ['Practice English & Excel', 'Learning', 5],
    ['Read 15 minutes', 'Personal Growth', 6],
    ['Evening walk or stretch', 'Health', 5],
    ['Self-care routine', 'Wellness', 7],
  ] as const;

  const insertHabit = db.prepare(
    `INSERT INTO habits (user_id, name, category, target_per_week) VALUES (?, ?, ?, ?)`
  );
  const insertHabitLog = db.prepare(
    `INSERT OR IGNORE INTO habit_logs (habit_id, user_id, log_date, completed) VALUES (?, ?, ?, 1)`
  );
  for (let i = 0; i < habitNames.length; i++) {
    const [name, cat, target] = habitNames[i];
    const res = insertHabit.run(userId, name, cat, target);
    const habitId = Number(res.lastInsertRowid);
    if (i < 4) {
      insertHabitLog.run(habitId, userId, yesterday);
      insertHabitLog.run(habitId, userId, twoDaysAgo);
    }
    if (i < 2) {
      insertHabitLog.run(habitId, userId, today);
    }
  }

  // Starter diary entries
  const insertDiary = db.prepare(
    `INSERT INTO diary_entries (user_id, title, subtitle, content, category, mood, entry_date, entry_time, is_favorite, is_pinned, tags)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertDiary.run(
    userId,
    `Welcome to my little world`,
    `First page of a brand new chapter`,
    `Dear diary,\n\nToday I opened **KISSUU – My Personal Space** to keep every small joy, office lesson, dream, and late-night thought safe in one warm place.\n\nThings I want to remember:\n- Celebrate small progress every single day\n- Write honestly without worrying about perfection\n- Keep learning new computer & Excel skills step by step\n\n> Every day is a new page. Let's make today's story beautiful.`,
    'Personal Life',
    'Grateful',
    today,
    '09:15',
    1,
    1,
    'new beginning, gratitude'
  );
  insertDiary.run(
    userId,
    `A calm chai evening by the window`,
    `Pausing after a busy afternoon`,
    `Made myself a warm cup of spiced chai this evening and watched the sky slowly turn soft peach. Even on days that feel full of tasks, taking ten quiet minutes resets everything.`,
    'Memories',
    'Calm',
    yesterday,
    '17:45',
    1,
    0,
    'chai, evening, calm'
  );

  // Starter office learning notes
  const insertOfficeNote = db.prepare(
    `INSERT INTO office_notes (user_id, section, title, content, shortcut_or_formula, category, is_favorite)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insertOfficeNote.run(
    userId,
    'Excel Formulas',
    'Lookup values cleanly with XLOOKUP',
    'Use XLOOKUP to search a column and return a matching value from another column without counting column numbers like VLOOKUP. Always specify a friendly fallback message if a record is missing.',
    '=XLOOKUP(A2, D:D, E:E, "Not found")',
    'Excel',
    1
  );
  insertOfficeNote.run(
    userId,
    'Keyboard Shortcuts',
    'Quick Excel navigation & formatting',
    'Jump to the edge of a data block with Ctrl + Arrow keys. Auto-fit column widths quickly by selecting all and pressing Alt + H + O + I. Freeze the top row via Alt + W + F + R.',
    'Ctrl + Shift + L (Toggle Filters)',
    'Shortcuts',
    1
  );
  insertOfficeNote.run(
    userId,
    'Excel Formulas',
    'Conditional totals with SUMIFS',
    'Adds cells that match one or more criteria, such as totaling expenses for a specific month and department.',
    '=SUMIFS(C2:C100, A2:A100, "Office", B2:B100, ">="&DATE(2026,12,1))',
    'Excel',
    0
  );

  // Starter tasks
  const insertTask = db.prepare(
    `INSERT INTO tasks (user_id, title, description, task_date, due_time, priority, category, is_completed, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertTask.run(userId, 'Write today’s diary reflection', 'Jot down one happy moment from today.', today, '21:00', 'Medium', 'Personal', 0, null);
  insertTask.run(userId, 'Practice 2 new Excel formulas', 'Try XLOOKUP and COUNTIFS on sample data.', today, '18:00', 'High', 'Learning', 1, new Date().toISOString());
  insertTask.run(userId, 'Review pending office notes', 'Organize instructions and tomorrow’s checklist.', today, '17:00', 'Medium', 'Office', 0, null);

  // Starter event
  const tomorrowDate = new Date(Date.now() + 86400000);
  const tomorrow = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;
  db.prepare(
    `INSERT INTO events (user_id, title, description, event_date, event_time, event_type, color)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, 'Weekly self-reflection & planning', 'Review moods, habits, and next week priorities.', tomorrow, '19:30', 'Personal', '#b85c6e');

  // Starter moods
  const insertMood = db.prepare(
    `INSERT INTO moods (user_id, mood, score, reason, thoughts, mood_date) VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertMood.run(userId, 'Grateful', 5, 'Starting my personal digital space', 'Feeling organized and calm about keeping everything together.', today);
  insertMood.run(userId, 'Calm', 4, 'Quiet evening chai break', 'Slowing down helped me feel lighter.', yesterday);
  insertMood.run(userId, 'Motivated', 5, 'Learned useful office shortcuts', 'Excited to build confidence with Excel and daily work.', twoDaysAgo);

  // Starter memories (using bundled local editorial images)
  const insertMemory = db.prepare(
    `INSERT INTO memories (user_id, title, description, memory_date, location, album, image_url, is_favorite)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertMemory.run(
    userId,
    'Morning desk & blank pages',
    'Soft morning light over coffee, flowers, and an open cream journal ready for new stories.',
    today,
    'Home Desk',
    'Special Moments',
    '/src/assets/images/hero_journal_desk_1798374737270.jpg',
    1
  );
  insertMemory.run(
    userId,
    'Blush sunset clouds',
    'Paused to watch the evening sky turn peach and soft rose after a long day.',
    yesterday,
    'Terrace View',
    'Quiet Skies',
    '/src/assets/images/memory_sunset_sky_1798374737692.jpg',
    1
  );
  insertMemory.run(
    userId,
    'Afternoon chai & reading corner',
    'Warm spiced tea beside an open book while sunlight filtered through the window.',
    twoDaysAgo,
    'Reading Nook',
    'Everyday Joys',
    '/src/assets/images/memory_cozy_tea_1798374740225.jpg',
    0
  );

  // Starter goal
  db.prepare(
    `INSERT INTO goals (user_id, title, category, description, target_date, progress, is_completed, milestones_json)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    userId,
    'Master everyday Excel & office skills',
    'Career Goals',
    'Feel completely confident with data entry, XLOOKUP, pivot tables, and professional emails.',
    '2027-03-31',
    35,
    JSON.stringify([
      { id: 'm1', text: 'Learn essential keyboard shortcuts', done: true },
      { id: 'm2', text: 'Practice XLOOKUP, SUMIFS & IF formulas', done: false },
      { id: 'm3', text: 'Build a clean monthly tracker sheet', done: false },
    ])
  );

  // Starter personal notes
  const insertNote = db.prepare(
    `INSERT INTO personal_notes (user_id, title, section, content, url, is_favorite)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertNote.run(
    userId,
    'Favourite gentle reminder',
    'Favourite Quotes',
    'Little by little, a little becomes a lot. Be proud of how quietly and steadily you are growing.',
    '',
    1
  );
  insertNote.run(
    userId,
    'Note on keeping data safe',
    'Important Notes',
    'Keep passwords and banking PINs in a dedicated password manager — never write sensitive login credentials inside ordinary diary notes.',
    '',
    0
  );

  // Starter welcome conversation with KISSUU AI
  const convRes = db
    .prepare(`INSERT INTO ai_conversations (user_id, title) VALUES (?, ?)`)
    .run(userId, 'Welcome chat with KISSUU AI');
  const convId = Number(convRes.lastInsertRowid);
  db.prepare(`INSERT INTO ai_messages (conversation_id, user_id, role, content) VALUES (?, ?, ?, ?)`).run(
    convId,
    userId,
    'assistant',
    `Hey ${displayName}! ♡ I'm KISSUU, your little AI bestie. Tell me about your day, your dreams, your worries, or anything on your mind — in English, Gujarati, Hindi, or mixed Gujlish. I'm always here for you!`
  );
}
