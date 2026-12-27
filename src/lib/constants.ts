export const DIARY_CATEGORIES = [
  'Personal Life',
  'Family',
  'Friends',
  'Happiness',
  'Sad Moments',
  'Special Days',
  'Memories',
  'Dreams',
  'Random Thoughts',
  'Other',
] as const;

export const MOOD_OPTIONS = [
  { name: 'Happy', emoji: '😊', score: 5, color: '#c48a47' },
  { name: 'Excited', emoji: '🥰', score: 5, color: '#b85c6e' },
  { name: 'Calm', emoji: '😌', score: 4, color: '#5c7c66' },
  { name: 'Grateful', emoji: '💗', score: 5, color: '#b5637a' },
  { name: 'Motivated', emoji: '✨', score: 4, color: '#9c7849' },
  { name: 'Tired', emoji: '😴', score: 2, color: '#7d746d' },
  { name: 'Anxious', emoji: '😟', score: 2, color: '#8f6c53' },
  { name: 'Sad', emoji: '😔', score: 1, color: '#697282' },
  { name: 'Angry', emoji: '😤', score: 1, color: '#a2524c' },
] as const;

export const OFFICE_SECTIONS = [
  'Computer Learning',
  'Excel Formulas',
  'Keyboard Shortcuts',
  'Data Entry Instructions',
  'Work Contacts',
  'Meeting Notes',
  'Instructions from Seniors',
  'Questions to Ask',
  'Mistakes & Solutions',
] as const;

export const GOAL_CATEGORIES = [
  'Career Goals',
  'Education Goals',
  'Personal Growth',
  'Financial Goals',
  'Health & Fitness',
  'Travel Goals',
  'Skills & Learning',
  'Life Dreams',
] as const;

export const NOTE_SECTIONS = [
  'Important Notes',
  'Learning Notes',
  'Computer Knowledge',
  'Excel Formulas',
  'Useful Websites',
  'Favourite Quotes',
  'Personal Ideas',
  'Career Information',
  'Saved AI Answers',
  'Important Documents',
] as const;

export const TASK_CATEGORIES = ['Personal', 'Office', 'Learning', 'Health', 'Errands', 'Self-Care'] as const;

export const EVENT_TYPES = [
  { name: 'Personal', color: '#b85c6e' },
  { name: 'Office', color: '#6b4f3d' },
  { name: 'Birthday', color: '#c48a47' },
  { name: 'Appointment', color: '#5c7c66' },
  { name: 'Deadline', color: '#a2524c' },
  { name: 'Important Date', color: '#8b6a7a' },
] as const;

export function getMoodEmoji(mood: string): string {
  return MOOD_OPTIONS.find((m) => m.name === mood)?.emoji ?? '😌';
}

export function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function formatReadableDate(iso: string): string {
  if (!iso) return '';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'Sweet evening';
}

export function safeExternalHref(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
    return null;
  } catch {
    return null;
  }
}
