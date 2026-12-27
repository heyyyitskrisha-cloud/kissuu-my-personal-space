import { useRef, useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { Camera, Download, Globe, Lock, LogOut, Mail, Trash2, Upload } from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { api } from '../lib/api';
import { auth } from '../lib/firebase';
import type { AIPersona, AccentTheme, LanguagePref, ThemeMode, UILang, UserProfile } from '../lib/types';

export function SettingsPage({
  user,
  onUserUpdated,
  onLogout,
}: {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onLogout: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio);
  const [location, setLocation] = useState(user.location);
  const [theme, setTheme] = useState<ThemeMode>(user.theme);
  const [accent, setAccent] = useState<AccentTheme>(user.accent);
  const [language, setLanguage] = useState<LanguagePref>(user.language);
  const [aiPersona, setAiPersona] = useState<AIPersona>(user.ai_persona);
  const [aiMemoryConsent, setAiMemoryConsent] = useState(Boolean(user.ai_memory_consent));
  const [notifyReminders, setNotifyReminders] = useState(Boolean(user.notify_reminders));
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');

  const [uiLang, setUiLang] = useState<UILang>(user.ui_lang === 'gu' ? 'gu' : 'en');
  const [appLockPin, setAppLockPin] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const avatarRef = useRef<HTMLInputElement>(null);
  const restoreRef = useRef<HTMLInputElement>(null);

  const saveProfile = async (overrides?: Partial<UserProfile>) => {
    setStatus('');
    setErr('');
    try {
      const res = await api.put<{ user: UserProfile }>('/api/profile', {
        name,
        bio,
        location,
        theme: overrides?.theme ?? theme,
        accent: overrides?.accent ?? accent,
        language,
        ui_lang: overrides?.ui_lang ?? uiLang,
        ai_persona: aiPersona,
        ai_memory_consent: aiMemoryConsent,
        notify_reminders: notifyReminders,
        ...(overrides?.avatar_url !== undefined ? { avatar_url: overrides.avatar_url } : {}),
      });
      onUserUpdated(res.user);
      setStatus('Settings saved.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save settings.');
    }
  };

  const handleAvatar = async (file: File) => {
    try {
      const up = await api.upload(file, '__avatar__');
      await saveProfile({ avatar_url: up.url });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Avatar upload failed.');
    }
  };

  const handleSendPasswordReset = async () => {
    setStatus('');
    setErr('');
    if (!user.email) {
      setErr('No email address is linked to this account.');
      return;
    }
    setResetSending(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      setStatus(`Password reset link sent to ${user.email}. Check your inbox to set a new password.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not send reset email.');
    } finally {
      setResetSending(false);
    }
  };

  const handleExportBackup = async () => {
    setStatus('');
    setErr('');
    setExporting(true);
    try {
      const data = await api.get<Record<string, unknown>>('/api/backup/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kissuu-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus('Cloud backup downloaded safely.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not export backup.');
    } finally {
      setExporting(false);
    }
  };

  const handleRestore = async (file: File) => {
    setStatus('');
    setErr('');
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt);
      const res = await api.post<{ restored: number }>('/api/backup/restore', parsed);
      setStatus(`Migrated / restored ${res.restored} items into your private Cloud Firestore space.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Backup import failed.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">Settings & Personalization</h1>
        <p className="text-sm text-[var(--text-muted)]">Make KISSUU feel completely like your own warm little room.</p>
      </div>

      {status && <div className="text-xs px-4 py-2.5 rounded-xl bg-[var(--accent-soft)] text-[var(--text-primary)]">{status}</div>}
      {err && <div className="text-xs px-4 py-2.5 rounded-xl bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]">{err}</div>}

      {/* Profile */}
      <section className="kissuu-card rounded-2xl p-6 space-y-5">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Personal Profile</h2>
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-16 h-16 rounded-full overflow-hidden bg-[var(--accent-soft)] flex items-center justify-center font-display text-2xl text-[var(--accent)]">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt={user.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              user.name.slice(0, 1).toUpperCase()
            )}
          </div>
          <div>
            <button type="button" onClick={() => avatarRef.current?.click()} className="kissuu-btn-secondary px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" /> Upload Profile Photo
            </button>
            <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleAvatar(f); }} />
            <p className="text-[11px] text-[var(--text-muted)] mt-1">{user.email}</p>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">Display Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">Location</label>
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Gujarat, India" className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-[var(--text-muted)]">Short Bio</label>
          <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="A line about yourself…" className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input" />
        </div>
      </section>

      {/* Theme & Accent */}
      <section className="kissuu-card rounded-2xl p-6 space-y-5">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Appearance & Theme</h2>
        <div className="flex flex-wrap items-center gap-3">
          {(['light', 'dark'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTheme(t);
                saveProfile({ theme: t });
              }}
              className={`px-4 py-2 rounded-xl text-xs font-medium capitalize border transition-colors ${
                theme === t ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]' : 'kissuu-btn-secondary'
              }`}
            >
              {t} Mode
            </button>
          ))}
        </div>
        <div className="space-y-2">
          <p className="text-xs text-[var(--text-muted)]">Accent Color & Pastel Themes</p>
          <div className="flex flex-wrap gap-2.5">
            {(
              [
                ['blush', 'Blush Rose', '#b85c6e'],
                ['peach', 'Warm Peach', '#c97b63'],
                ['lavender', 'Soft Lavender', '#7e6b9e'],
                ['beige', 'Silk Beige', '#9a8165'],
                ['terracotta', 'Terracotta', '#b36647'],
                ['sage', 'Calm Sage', '#5c7c66'],
                ['espresso', 'Coffee Espresso', '#6b4f3d'],
              ] as const
            ).map(([id, label, swatch]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setAccent(id);
                  saveProfile({ accent: id });
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium border inline-flex items-center gap-2 transition-colors ${
                  accent === id ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'kissuu-btn-secondary'
                }`}
              >
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: swatch }} />
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <Globe className="w-4 h-4 text-[var(--accent)]" />
            <span>App Menu Language</span>
          </div>
          <div className="flex gap-2">
            {([['en', 'English'], ['gu', 'ગુજરાતી']] as const).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setUiLang(code);
                  saveProfile({ ui_lang: code });
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border ${
                  uiLang === code ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]' : 'kissuu-btn-secondary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* AI & Preferences */}
      <section className="kissuu-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">KISSUU AI & Language</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">Preferred Language</label>
            <select value={language} onChange={(e) => setLanguage(e.target.value as LanguagePref)} className="w-full px-3 py-2.5 rounded-xl text-xs kissuu-input">
              <option value="mixed">English + Gujarati + Hindi (Mixed)</option>
              <option value="en">English</option>
              <option value="gu">Gujarati</option>
              <option value="hi">Hindi</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[var(--text-muted)]">AI Personality</label>
            <select value={aiPersona} onChange={(e) => setAiPersona(e.target.value as AIPersona)} className="w-full px-3 py-2.5 rounded-xl text-xs kissuu-input">
              <option value="bestie">Warm Best Friend</option>
              <option value="mentor">Supportive Mentor</option>
              <option value="calm">Calm & Mindful Guide</option>
            </select>
          </div>
        </div>
        <div className="space-y-2.5 text-xs text-[var(--text-secondary)]">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input type="checkbox" checked={aiMemoryConsent} onChange={(e) => setAiMemoryConsent(e.target.checked)} className="accent-[var(--accent)]" />
            <span>Allow KISSUU AI to read my unlocked diary entries, moods, tasks & goals by default</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input type="checkbox" checked={notifyReminders} onChange={(e) => setNotifyReminders(e.target.checked)} className="accent-[var(--accent)]" />
            <span>Show gentle daily reminder prompts on my dashboard</span>
          </label>
        </div>

        <div className="pt-3 border-t border-[var(--border-hairline)]">
          <p className="text-[11px] text-[var(--text-muted)]">
            KISSUU AI runs securely on our server so your personal API keys are never exposed in the browser.
          </p>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={() => saveProfile()} className="kissuu-btn-primary px-5 py-2.5 rounded-xl text-xs font-medium">
            Save Preferences
          </button>
        </div>
      </section>

      {/* App Lock PIN */}
      <section className="kissuu-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Lock className="w-5 h-5 text-[var(--accent)]" /> App Lock (PIN Protection)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Protect KISSUU with a 4–6 digit PIN whenever you open or reload the app.
            </p>
          </div>
          <span className="text-xs font-medium text-[var(--accent)]">
            {user.app_lock_enabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={appLockPin}
            onChange={(e) => setAppLockPin(e.target.value.replace(/\D/g, ''))}
            placeholder="Enter 4–6 digit PIN"
            className="px-3.5 py-2 rounded-xl text-xs font-mono-data kissuu-input w-44"
          />
          <button
            type="button"
            onClick={async () => {
              setErr('');
              setStatus('');
              try {
                const res = await api.post<{ user: UserProfile }>('/api/profile/app-lock', {
                  enabled: true,
                  ...(appLockPin ? { pin: appLockPin } : {}),
                });
                onUserUpdated(res.user);
                setAppLockPin('');
                setStatus('App Lock PIN saved and enabled.');
              } catch (e) {
                setErr(e instanceof Error ? e.message : 'Could not enable App Lock.');
              }
            }}
            className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium"
          >
            {user.has_app_lock ? 'Update & Enable PIN' : 'Set & Enable PIN'}
          </button>
          {Boolean(user.app_lock_enabled) && (
            <button
              type="button"
              onClick={async () => {
                const res = await api.post<{ user: UserProfile }>('/api/profile/app-lock', { enabled: false });
                onUserUpdated(res.user);
                setStatus('App Lock disabled.');
              }}
              className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs"
            >
              Disable Lock
            </button>
          )}
        </div>
      </section>

      {/* Security & Account Access */}
      <section className="kissuu-card rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Account Security & Password</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Your login is managed securely by Firebase Authentication ({user.email}).
            {user.uid && (
              <span className="block font-mono-data text-[11px] mt-1">Account UID: {user.uid}</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={resetSending}
            onClick={handleSendPasswordReset}
            className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Mail className="w-3.5 h-3.5" />
            {resetSending ? 'Sending link…' : 'Send Password Reset Email'}
          </button>
        </div>
      </section>

      <section className="kissuu-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img src="/pwa-192x192.png" alt="KISSUU App Icon" className="w-12 h-12 rounded-xl border border-[var(--border-hairline)]" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Desktop App & Icon</h2>
              <p className="text-xs text-[var(--text-muted)]">Install KISSUU with your custom monogram icon on your desktop or phone home screen.</p>
            </div>
          </div>
          <PWAInstallButton />
        </div>
      </section>

      <section className="kissuu-card rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Cloud Backup, Migration & Account</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Download a JSON backup of your Cloud Firestore data, or import a previous SQLite backup JSON safely into your account.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportBackup}
            className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" /> {exporting ? 'Exporting…' : 'Export Cloud Backup (JSON)'}
          </button>
          <button type="button" onClick={() => restoreRef.current?.click()} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" /> Import / Migrate SQLite Backup (JSON)
          </button>
          <input ref={restoreRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleRestore(f); }} />
          <button type="button" onClick={onLogout} className="kissuu-btn-secondary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5">
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>

        <div className="pt-3 border-t border-[var(--border-hairline)]">
          {!confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(true)} className="text-xs text-[#a2524c] hover:underline inline-flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5" /> Delete my account permanently
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-[#a2524c]">This removes all diary entries, photos, notes & chats permanently.</span>
              <button
                type="button"
                onClick={async () => {
                  await api.del('/api/profile');
                  onLogout();
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#a2524c] text-white"
              >
                Confirm Delete
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="kissuu-btn-secondary px-3 py-1.5 rounded-lg text-xs">Cancel</button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
