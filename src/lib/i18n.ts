import type { NavPage, UILang } from './types';

export const NAV_LABELS: Record<UILang, Record<NavPage, string>> = {
  en: {
    dashboard: 'Dashboard',
    diary: 'My Diary',
    ai: 'KISSUU AI',
    office: 'Office Diary',
    planner: 'Daily Planner',
    calendar: 'Calendar',
    mood: 'Mood Tracker',
    memories: 'My Memories',
    goals: 'Goals & Dreams',
    habits: 'Habit Tracker',
    notes: 'My Notes',
    letters: 'Future Letters',
    selfcare: 'Self-Care Corner',
    vault: 'File Vault',
    recycle: 'Recycle Bin',
    reports: 'Life Progress',
    admin: 'Admin Dashboard',
    settings: 'Settings',
  },
  gu: {
    dashboard: 'ડેશબોર્ડ',
    diary: 'મારી ડાયરી',
    ai: 'KISSUU AI',
    office: 'ઓફિસ ડાયરી',
    planner: 'દૈનિક પ્લાનર',
    calendar: 'કેલેન્ડર',
    mood: 'મૂડ ટ્રેકર',
    memories: 'મારી યાદો',
    goals: 'લક્ષ્યો અને સપનાં',
    habits: 'ટેવ ટ્રેકર',
    notes: 'મારી નોંધો',
    letters: 'ભવિષ્યના પત્રો',
    selfcare: 'સેલ્ફ-કેર કોર્નર',
    vault: 'ફાઇલ વોલ્ટ',
    recycle: 'રીસાયકલ બિન',
    reports: 'જીવન પ્રગતિ',
    admin: 'એડમિન ડેશબોર્ડ',
    settings: 'સેટિંગ્સ',
  },
};

export const UI_TEXT: Record<UILang, Record<string, string>> = {
  en: {
    brandSub: 'My Personal Space',
    searchPlaceholder: 'Search everything…',
    lockApp: 'Lock app',
    offlineNotice: 'Offline Mode — viewing cached read-only copy.',
    footerNote: 'every little moment deserves a place. ♡',
    appLockTitle: 'KISSUU is Locked',
    appLockSub: 'Enter your personal PIN to open your space.',
    unlockBtn: 'Unlock',
    wrongPin: 'Incorrect PIN. Please try again.',
    pinPrompt: 'Sign out instead',
  },
  gu: {
    brandSub: 'મારી અંગત દુનિયા',
    searchPlaceholder: 'બધું શોધો…',
    lockApp: 'એપ લોક કરો',
    offlineNotice: 'ઓફલાઇન મોડ — સેવ કરેલો read-only ડેટા દેખાઈ રહ્યો છે.',
    footerNote: 'દરેક નાની ક્ષણ સુંદર રીતે સાચવવા લાયક છે. ♡',
    appLockTitle: 'KISSUU લોક છે',
    appLockSub: 'તમારી અંગત જગ્યા ખોલવા PIN નાખો.',
    unlockBtn: 'ખોલો',
    wrongPin: 'ખોટો PIN છે. ફરી પ્રયાસ કરો.',
    pinPrompt: 'સાઇન આઉટ કરો',
  },
};

export function tr(lang: UILang | undefined, key: string): string {
  const safe: UILang = lang === 'gu' ? 'gu' : 'en';
  return UI_TEXT[safe][key] ?? UI_TEXT.en[key] ?? key;
}

export function navLabel(lang: UILang | undefined, page: NavPage): string {
  const safe: UILang = lang === 'gu' ? 'gu' : 'en';
  return NAV_LABELS[safe][page] ?? NAV_LABELS.en[page];
}
