import { useState } from 'react';
import { Delete, Lock, LogOut } from 'lucide-react';
import { api } from '../lib/api';
import { tr } from '../lib/i18n';
import type { UILang, UserProfile } from '../lib/types';

export function AppLockScreen({
  user,
  onUnlocked,
  onLogout,
}: {
  user: UserProfile;
  onUnlocked: () => void;
  onLogout: () => void;
}) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const lang: UILang = user.ui_lang === 'gu' ? 'gu' : 'en';

  const submitPin = async (value: string) => {
    if (value.length < 4 || verifying) return;
    setError('');
    setVerifying(true);
    try {
      await api.post('/api/profile/app-lock/verify', { pin: value });
      setPin('');
      onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr(lang, 'wrongPin'));
      setPin('');
    } finally {
      setVerifying(false);
    }
  };

  const pressDigit = (d: string) => {
    if (pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    setError('');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] p-6">
      <div className="w-full max-w-sm kissuu-card rounded-3xl p-8 text-center space-y-6">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
            {tr(lang, 'appLockTitle')}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            {tr(lang, 'appLockSub')}
          </p>
        </div>

        <div className="flex justify-center gap-3 py-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                i < pin.length
                  ? 'bg-[var(--accent)] border-[var(--accent)]'
                  : 'border-[var(--border-strong)] bg-transparent'
              } ${i >= 4 && pin.length <= 4 ? 'opacity-35' : ''}`}
            />
          ))}
        </div>

        {error && (
          <p className="text-xs px-3 py-2 rounded-xl bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]">
            {error}
          </p>
        )}

        <div className="grid grid-cols-3 gap-2.5 max-w-[240px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pressDigit(d)}
              className="h-12 rounded-2xl kissuu-btn-secondary text-lg font-medium font-mono-data"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            aria-label="Backspace"
            className="h-12 rounded-2xl kissuu-btn-secondary flex items-center justify-center text-[var(--text-muted)]"
          >
            <Delete className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => pressDigit('0')}
            className="h-12 rounded-2xl kissuu-btn-secondary text-lg font-medium font-mono-data"
          >
            0
          </button>
          <button
            type="button"
            disabled={pin.length < 4 || verifying}
            onClick={() => submitPin(pin)}
            className="h-12 rounded-2xl kissuu-btn-primary text-xs font-semibold disabled:opacity-45"
          >
            {tr(lang, 'unlockBtn')}
          </button>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" /> {tr(lang, 'pinPrompt')}
        </button>
      </div>
    </div>
  );
}
