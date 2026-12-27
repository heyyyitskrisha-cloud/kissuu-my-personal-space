export type AccentTheme = 'blush' | 'terracotta' | 'sage' | 'espresso' | 'lavender' | 'peach' | 'beige';
export type ThemeMode = 'light' | 'dark';
export type LanguagePref = 'en' | 'gu' | 'hi' | 'mixed';
export type UILang = 'en' | 'gu';
export type AIPersona = 'bestie' | 'mentor' | 'calm';

export type NavPage =
  | 'dashboard'
  | 'diary'
  | 'ai'
  | 'office'
  | 'planner'
  | 'calendar'
  | 'mood'
  | 'memories'
  | 'goals'
  | 'habits'
  | 'notes'
  | 'letters'
  | 'selfcare'
  | 'vault'
  | 'recycle'
  | 'reports'
  | 'admin'
  | 'settings';

export interface UserProfile {
  id: number;
  uid?: string;
  email: string;
  name: string;
  bio: string;
  location: string;
  avatar_url: string;
  role?: 'user' | 'admin';
  status?: 'active' | 'disabled';
  emailVerified?: boolean;
  theme: ThemeMode;
  accent: AccentTheme;
  language: LanguagePref;
  ai_persona: AIPersona;
  notify_reminders: number;
  ai_memory_consent: number;
  ollama_url: string;
  ollama_model: string;
  ui_lang: UILang;
  app_lock_enabled: number;
  has_app_lock: boolean;
  created_at: string;
}

export interface AdminUserRow {
  uid: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  status: 'active' | 'disabled';
  createdAt: string;
  updatedAt: string;
}

export interface AttachmentItem {
  name: string;
  url: string;
  type: string;
}

export interface DiaryEntry {
  id: number;
  user_id: number;
  title: string;
  subtitle: string;
  content: string;
  category: string;
  mood: string;
  entry_date: string;
  entry_time: string;
  is_favorite: number;
  is_pinned: number;
  is_locked: number;
  has_lock_pin?: boolean;
  tags: string;
  attachments: AttachmentItem[];
  created_at: string;
  updated_at: string;
}

export interface OfficeLog {
  id: number;
  log_date: string;
  arrival_time: string;
  leaving_time: string;
  completed_work: string;
  pending_work: string;
  instructions: string;
  learned: string;
  problems: string;
  solutions: string;
  summary: string;
  created_at: string;
}

export interface OfficeNote {
  id: number;
  section: string;
  title: string;
  content: string;
  shortcut_or_formula: string;
  category: string;
  is_favorite: number;
  created_at: string;
  updated_at: string;
}

export interface TaskItem {
  id: number;
  title: string;
  description: string;
  task_date: string;
  due_time: string;
  reminder_time: string;
  priority: 'High' | 'Medium' | 'Low';
  category: string;
  is_completed: number;
  completed_at: string | null;
  created_at: string;
}

export interface CalendarEvent {
  id: number;
  title: string;
  description: string;
  event_date: string;
  event_time: string;
  event_type: string;
  color: string;
  created_at: string;
}

export interface MoodLog {
  id: number;
  mood: string;
  score: number;
  reason: string;
  thoughts: string;
  mood_date: string;
  created_at: string;
}

export interface MemoryItem {
  id: number;
  title: string;
  description: string;
  memory_date: string;
  location: string;
  album: string;
  image_url: string;
  is_favorite: number;
  created_at: string;
}

export interface MilestoneItem {
  id: string;
  text: string;
  done: boolean;
}

export interface GoalItem {
  id: number;
  title: string;
  category: string;
  description: string;
  target_date: string;
  progress: number;
  is_completed: number;
  milestones: MilestoneItem[];
  ai_suggestions: string;
  created_at: string;
}

export interface HabitItem {
  id: number;
  name: string;
  category: string;
  target_per_week: number;
  created_at: string;
  logs: Record<string, boolean>;
  streak: number;
}

export interface PersonalNote {
  id: number;
  title: string;
  section: string;
  content: string;
  url: string;
  is_favorite: number;
  created_at: string;
  updated_at: string;
}

export interface AIConversation {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
  message_count?: number;
}

export interface AIMessage {
  id: number;
  conversation_id: number;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface DashboardData {
  today: string;
  quote: { text: string; author: string };
  todayMood: MoodLog | null;
  todayDiary: DiaryEntry | null;
  tasksTodayTotal: number;
  tasksTodayCompleted: number;
  tasksPending: number;
  productivityScore: number;
  writingStreak: number;
  totalEntries: number;
  totalMemories: number;
  totalGoals: number;
  upcomingEvents: CalendarEvent[];
  recentEntries: DiaryEntry[];
  recentMemories: MemoryItem[];
  monthlyActivity: Array<{ date: string; day: string; diary: number; tasks: number; mood: number | null }>;
  pendingTasksList: TaskItem[];
}

export interface SearchResults {
  diary: DiaryEntry[];
  officeNotes: OfficeNote[];
  officeLogs: OfficeLog[];
  tasks: TaskItem[];
  events: CalendarEvent[];
  memories: MemoryItem[];
  goals: GoalItem[];
  notes: PersonalNote[];
  aiMessages: Array<{ id: number; conversation_id: number; role: string; content: string; created_at: string; conversation_title: string }>;
}

export interface RecycleBinItem {
  id: number;
  item_type: 'diary' | 'note' | 'office_note' | 'memory' | 'task' | 'goal';
  original_id: number;
  title: string;
  deleted_at: string;
}

export interface FutureLetter {
  id: number;
  title: string;
  content: string;
  unlock_date: string;
  mood: string;
  is_opened: number;
  is_locked: boolean;
  created_at: string;
}

export interface SelfCareLog {
  id: number;
  log_date: string;
  affirmation: string;
  gratitude: string;
  activity: string;
  created_at: string;
}

export interface VaultFile {
  filename: string;
  original_name: string;
  mime_type: string;
  category: string;
  url: string;
  size_bytes: number;
  created_at: string;
}
