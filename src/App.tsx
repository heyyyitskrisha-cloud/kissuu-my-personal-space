import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User as FirebaseUser } from 'firebase/auth';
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
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Smile,
  Sun,
  Target,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import { AppLockScreen } from './components/AppLockScreen';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReminderWatcher } from './components/ReminderWatcher';
import { api, clearCloudSessionCookie, clearOfflineCache, syncCloudSessionCookie } from './lib/api';
import { MAIN_ADMIN_EMAIL, auth } from './lib/firebase';
import { ensureUserProfile } from './lib/firestoreStore';
import { navLabel, tr } from './lib/i18n';
import type { NavPage, ThemeMode, UILang, UserProfile } from './lib/types';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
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

const BASE_NAV_ITEMS: Array<{ id: NavPage; icon: typeof Home }> = [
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

function KissuuShell() {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bootLoading, setBootLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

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

  const hydrateUser = async (current: FirebaseUser | null) => {
    setFbUser(current);
    setAuthError('');
    if (!current) {
      setUser(null);
      setAppUnlocked(false);
      setBootLoading(false);
      return;
    }

    if (!current.emailVerified) {
      setUser(null);
      setBootLoading(false);
      return;
    }

    try {
      await syncCloudSessionCookie();
      const profile = await ensureUserProfile();
      setUser(profile);
      if (!profile.app_lock_enabled) setAppUnlocked(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to load your profile.');
      setUser(null);
    } finally {
      setBootLoading(false);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (current) => {
      void hydrateUser(current);
    });
    return () => unsub();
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

  const isMainAdmin = Boolean(user && user.role === 'admin' && user.email === MAIN_ADMIN_EMAIL);

  const navItems = useMemo(() => {
    if (!isMainAdmin) return BASE_NAV_ITEMS;
    return [
      ...BASE_NAV_ITEMS.slice(0, -1),
      { id: 'admin' as NavPage, icon: ShieldCheck },
      BASE_NAV_ITEMS[BASE_NAV_ITEMS.length - 1],
    ];
  }, [isMainAdmin]);

  const navigate = (nextPage: NavPage, action?: string) => {
    if (nextPage === 'admin' && !isMainAdmin) return;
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
    await clearCloudSessionCookie();
    try {
      await signOut(auth);
    } catch {
      // Ignore sign out error
    }
    clearOfflineCache();
    setAppUnlocked(false);
    setUser(null);
    setFbUser(null);
    setPage('dashboard');
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser || resendCooldown > 0) return;
    setVerifyBusy(true);
    setVerifyMsg('');
    try {
      await sendEmailVerification(auth.currentUser);
      setResendCooldown(60);
      setVerifyMsg('Verification email sent! Please check your Inbox, Spam, or Promotions folder.');
    } catch (err) {
      const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'auth/too-many-requests') {
        setResendCooldown(60);
        setVerifyMsg(
          'Too many email requests sent too quickly. Please check your Spam/Promotions folder for the first email, wait a few minutes, or sign out and use Continue with Google.'
        );
      } else {
        setVerifyMsg(err instanceof Error ? err.message : 'Could not resend verification email right now.');
      }
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    setVerifyBusy(true);
    setVerifyMsg('');
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        setBootLoading(true);
        await hydrateUser(auth.currentUser);
      } else {
        setVerifyMsg('Still waiting for email verification. Please click the link we sent to your inbox.');
      }
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : 'Unable to refresh verification status.');
    } finally {
      setVerifyBusy(false);
    }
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

  if (!fbUser) {
    return <AuthScreen />;
  }

  if (!fbUser.emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <div className="w-full max-w-md kissuu-card rounded-2xl p-8 space-y-5 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] mx-auto flex items-center justify-center">
            <Mail className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)]">Verify your email</h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              We sent a verification link to <strong>{fbUser.email}</strong>. Click the link in your inbox to unlock your private KISSUU diary.
            </p>
          </div>
          {verifyMsg && (
            <div className="text-xs px-3.5 py-2.5 rounded-xl bg-[var(--accent-soft)] text-[var(--text-primary)]">
              {verifyMsg}
            </div>
          )}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={verifyBusy}
              onClick={handleRefreshVerification}
              className="w-full kissuu-btn-primary py-2.5 px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${verifyBusy ? 'animate-spin' : ''}`} />
              I&apos;ve Verified — Continue
            </button>
            <button
              type="button"
              disabled={verifyBusy || resendCooldown > 0}
              onClick={handleResendVerification}
              className="w-full kissuu-btn-secondary py-2.5 px-4 rounded-xl text-xs font-medium disabled:opacity-60"
            >
              {resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : 'Resend Verification Email'}
            </button>
            <p className="text-[11px] text-[var(--text-muted)] pt-1">
              Tip: Check your Spam/Promotions folder, or sign out and tap <strong>Continue with Google</strong> for instant verification.
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 pt-1"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (authError || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <div className="w-full max-w-md kissuu-card rounded-2xl p-8 space-y-4 text-center">
          <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Could not load your space</h1>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
            {authError || 'Please try signing in again.'}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setBootLoading(true);
                void hydrateUser(fbUser);
              }}
              className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium"
            >
              Retry
            </button>
            <button type="button" onClick={handleLogout} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (user.status === 'disabled') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <div className="w-full max-w-md kissuu-card rounded-2xl p-8 space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6] mx-auto flex items-center justify-center">
            <UserX className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)]">Account Disabled</h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Your account ({user.email}) is currently disabled by the site administrator. Please reach out to the owner if you believe this is a mistake.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="kissuu-btn-secondary px-5 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (user.app_lock_enabled && !appUnlocked) {
    return <AppLockScreen user={user} onUnlocked={() => setAppUnlocked(true)} onLogout={handleLogout} />;
  }

  const uiLang: UILang = user.ui_lang === 'gu' ? 'gu' : 'en';
  const currentNav = navItems.find((n) => n.id === page) ?? navItems[0];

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
          {navItems.map((item) => {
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
          {page === 'admin' && isMainAdmin && <AdminDashboardPage user={user} />}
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

export default function App() {
  return (
    <ErrorBoundary>
      <KissuuShell />
    </ErrorBoundary>
  );
}
