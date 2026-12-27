import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Calendar,
  CheckSquare,
  FileText,
  Flame,
  Flower2,
  FolderLock,
  Globe,
  Home,
  Image,
  Lock,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  Search,
  Settings,
  Smile,
  Sun,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { AppLockScreen } from './components/AppLockScreen';
import { AuthScreen } from './components/AuthScreen';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReminderWatcher } from './components/ReminderWatcher';
import { api, clearOfflineCache } from './lib/api';
import { navLabel, tr } from './lib/i18n';
import type { NavPage, ThemeMode, UILang, UserProfile } from './lib/types';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { DiaryPage } from './pages/DiaryPage';
import { FileVaultPage } from './pages/FileVaultPage';
import { FutureLettersPage } from './pages/FutureLettersPage';
import { GoalsPage } from './pages/GoalsPage';
import { HabitsPage } from './pages/HabitsPage';
import { KissuuAIPage } from './pages/KissuuAIPage';
import { MemoriesPage } from './pages/MemoriesPage';
import { MoodPage } from './pages/MoodPage';
import { NotesPage } from './pages/NotesPage';
import { OfficeDiaryPage } from './pages/OfficeDiaryPage';
import { PlannerPage } from './pages/PlannerPage';
import { RecycleBinPage } from './pages/RecycleBinPage';
import { ReportsPage } from './pages/ReportsPage';
import { SelfCarePage } from './pages/SelfCarePage';
import { SettingsPage } from './pages/SettingsPage';

const NAV_ITEMS: Array<{ id: NavPage; icon: typeof Home }> = [
  { id: 'dashboard', icon: Home },
  { id: 'diary', icon: BookOpen },
  { id: 'ai', icon: MessageCircle },
  { id: 'office', icon: Briefcase },
  { id: 'planner', icon: CheckSquare },
  { id: 'calendar', icon: Calendar },
  { id: 'mood', icon: Smile },
  { id: 'memories', icon: Image },
  { id: 'goals', icon: Target },
  { id: 'habits', icon: Flame },
  { id: 'notes', icon: FileText },
  { id: 'letters', icon: Mail },
  { id: 'selfcare', icon: Flower2 },
  { id: 'vault', icon: FolderLock },
  { id: 'recycle', icon: Trash2 },
  { id: 'reports', icon: BarChart3 },
  { id: 'settings', icon: Settings },
];

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bootLoading, setBootLoading] = useState(true);
  const [page, setPage] = useState<NavPage>('dashboard');
  const [pageAction, setPageAction] = useState<string | undefined>(undefined);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [appUnlocked, setAppUnlocked] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    api
      .get<{ user: UserProfile | null }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setBootLoading(false));
  }, []);

  // Sync theme and accent color to <html>
  useEffect(() => {
    const theme = user?.theme ?? 'light';
    const accent = user?.accent ?? 'blush';
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.setAttribute('data-accent', accent);
  }, [user?.theme, user?.accent]);

  // Global Ctrl+K search shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const navigate = (nextPage: NavPage, action?: string) => {
    setPage(nextPage);
    setPageAction(action);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleTheme = async () => {
    if (!user) return;
    const nextTheme: ThemeMode = user.theme === 'dark' ? 'light' : 'dark';
    setUser({ ...user, theme: nextTheme });
    try {
      const res = await api.put<{ user: UserProfile }>('/api/profile', { theme: nextTheme });
      setUser(res.user);
    } catch {
      // Keep UI responsive
    }
  };

  const toggleUiLang = async () => {
    if (!user) return;
    const nextLang: UILang = user.ui_lang === 'gu' ? 'en' : 'gu';
    setUser({ ...user, ui_lang: nextLang });
    try {
      const res = await api.put<{ user: UserProfile }>('/api/profile', { ui_lang: nextLang });
      setUser(res.user);
    } catch {
      // Keep UI responsive
    }
  };

  const handleLogout = async () => {
    try {
      await api.post('/api/auth/logout');
    } catch {
      // Ignore error during sign out
    }
    clearOfflineCache();
    setAppUnlocked(false);
    setUser(null);
    setPage('dashboard');
  };

  if (bootLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-muted)]">
        <div className="text-center space-y-2">
          <p className="font-display text-3xl text-[var(--text-primary)]">KISSUU</p>
          <p className="text-xs">Opening your personal space…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={(u) => {
          setAppUnlocked(true);
          setUser(u);
        }}
      />
    );
  }

  if (user.app_lock_enabled && !appUnlocked) {
    return <AppLockScreen user={user} onUnlocked={() => setAppUnlocked(true)} onLogout={handleLogout} />;
  }

  const uiLang: UILang = user.ui_lang === 'gu' ? 'gu' : 'en';
  const currentNav = NAV_ITEMS.find((n) => n.id === page) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#1c1410]/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`print:hidden fixed lg:sticky top-0 left-0 z-40 h-screen w-[256px] shrink-0 bg-[var(--bg-surface)] border-r border-[var(--border-hairline)] flex flex-col transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-4 flex items-center justify-between border-b border-[var(--border-hairline)]">
          <button type="button" onClick={() => navigate('dashboard')} className="flex items-center gap-2.5 text-left">
            <img
              src="/pwa-192x192.png"
              alt="KISSUU"
              className="w-9 h-9 rounded-xl border border-[var(--border-hairline)] shrink-0"
            />
            <div>
              <span className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)] block leading-none">
                KISSUU
              </span>
              <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                {tr(uiLang, 'brandSub')}
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{navLabel(uiLang, item.id)}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-hairline)] space-y-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => navigate('settings')}
            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[var(--bg-subtle)] transition-colors text-left"
          >
            <div className="w-9 h-9 rounded-full overflow-hidden bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-display text-lg shrink-0">
              {user.avatar_url ? (
                <img src={user.avatar_url} alt={user.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                user.name.slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{user.name}</p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">{user.email}</p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="print:hidden sticky top-0 z-20 h-16 px-4 sm:px-8 bg-[var(--bg-canvas)]/90 backdrop-blur-xs border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-[var(--text-primary)] truncate">
              {navLabel(uiLang, currentNav.id)}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="kissuu-btn-secondary px-3 py-2 rounded-xl text-xs inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span className="hidden sm:inline text-[var(--text-muted)]">{tr(uiLang, 'searchPlaceholder')}</span>
            </button>
            <button
              type="button"
              onClick={toggleUiLang}
              title="Switch English / Gujarati"
              className="kissuu-btn-secondary px-2.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{uiLang === 'gu' ? 'EN' : 'ગુ'}</span>
            </button>
            {Boolean(user.app_lock_enabled) && (
              <button
                type="button"
                onClick={() => setAppUnlocked(false)}
                title={tr(uiLang, 'lockApp')}
                aria-label={tr(uiLang, 'lockApp')}
                className="kissuu-btn-secondary p-2 rounded-xl"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light and dark theme"
              className="kissuu-btn-secondary p-2 rounded-xl"
            >
              {user.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {page === 'dashboard' && <DashboardPage user={user} onNavigate={navigate} />}
          {page === 'diary' && <DiaryPage initialAction={pageAction} />}
          {page === 'ai' && <KissuuAIPage user={user} />}
          {page === 'office' && <OfficeDiaryPage />}
          {page === 'planner' && <PlannerPage />}
          {page === 'calendar' && <CalendarPage />}
          {page === 'mood' && <MoodPage />}
          {page === 'memories' && <MemoriesPage />}
          {page === 'goals' && <GoalsPage />}
          {page === 'habits' && <HabitsPage />}
          {page === 'notes' && <NotesPage initialAction={pageAction} />}
          {page === 'letters' && <FutureLettersPage uiLang={uiLang} />}
          {page === 'selfcare' && <SelfCarePage uiLang={uiLang} />}
          {page === 'vault' && <FileVaultPage uiLang={uiLang} />}
          {page === 'recycle' && <RecycleBinPage uiLang={uiLang} />}
          {page === 'reports' && <ReportsPage user={user} />}
          {page === 'settings' && (
            <SettingsPage user={user} onUserUpdated={setUser} onLogout={handleLogout} />
          )}
        </main>

        <footer className="print:hidden px-4 sm:px-8 py-5 border-t border-[var(--border-hairline)] text-center">
          <p className="font-display italic text-sm text-[var(--text-muted)]">
            {user.name}, {tr(uiLang, 'footerNote')}
          </p>
        </footer>
      </div>

      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 px-3.5 py-2 rounded-xl bg-[#8f5e34] text-white text-xs font-medium shadow-md">
          {tr(uiLang, 'offlineNotice')}
        </div>
      )}

      <ReminderWatcher enabled={Boolean(user.notify_reminders)} />
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} onNavigate={navigate} />
    </div>
  );
}
