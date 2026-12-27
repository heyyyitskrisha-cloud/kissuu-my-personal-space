import { useState } from 'react';
import { ArrowRight, Check, Copy, Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { api } from '../lib/api';
import type { UserProfile } from '../lib/types';

type AuthMode = 'login' | 'signup' | 'forgot';

const HERO_IMG = '/src/assets/images/auth_sanctuary_view_1798374736570.jpg';

export function AuthScreen({ onAuthenticated }: { onAuthenticated: (user: UserProfile) => void }) {
  const [mode, setMode] = useState<AuthMode>('signup');
  const [name, setName] = useState('Krisha');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [seedSamples, setSeedSamples] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [issuedRecovery, setIssuedRecovery] = useState<{ code: string; user: UserProfile } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.post<{ user: UserProfile }>('/api/auth/login', { email, password });
        onAuthenticated(res.user);
      } else if (mode === 'signup') {
        const res = await api.post<{ user: UserProfile; recoveryCode: string }>('/api/auth/signup', {
          name,
          email,
          password,
          seedSamples,
        });
        setIssuedRecovery({ code: res.recoveryCode, user: res.user });
      } else {
        const res = await api.post<{ ok: boolean; recoveryCode: string }>('/api/auth/forgot-password', {
          email,
          recoveryCode,
          newPassword,
        });
        setInfo(`Password updated! Your new recovery code is ${res.recoveryCode}. Please save it and sign in.`);
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  if (issuedRecovery) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
        <div className="w-full max-w-md kissuu-card rounded-2xl p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--accent)]">Save this privately</p>
            <h1 className="font-display text-3xl font-semibold text-[var(--text-primary)]">
              Welcome home, {issuedRecovery.user.name} ♡
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Your personal space is ready. Keep this one-time recovery code somewhere safe — it lets you reset your password offline without external email services.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[var(--bg-subtle)] flex items-center justify-between gap-3">
            <span className="font-mono-data text-base font-medium tracking-wider text-[var(--text-primary)]">
              {issuedRecovery.code}
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(issuedRecovery.code);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="kissuu-btn-secondary px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onAuthenticated(issuedRecovery.user)}
            className="w-full kissuu-btn-primary py-3 px-5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            Enter My Personal Space
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[var(--bg-canvas)]">
      {/* Editorial visual side */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden">
        <img
          src={HERO_IMG}
          alt="Sunlit cozy journal sanctuary corner"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#211712]/80 via-[#211712]/25 to-transparent" />
        <div className="relative z-10 mt-auto p-12 max-w-xl text-[#fdf9f4] space-y-4">
          <p className="font-display text-lg italic opacity-90">Your Little World, Your Every Little Story ♡</p>
          <h2 className="font-display text-4xl xl:text-5xl font-semibold leading-tight" style={{ textWrap: 'balance' }}>
            Every quiet moment, office lesson, and dream deserves a home.
          </h2>
          <p className="text-sm text-[#f2e8df]/85 leading-relaxed max-w-md">
            Keep your private diary, daily planner, office notebook, mood reflections, photo memories, and conversations with KISSUU AI together in one calm space.
          </p>
        </div>
      </div>

      {/* Form side */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <h1 className="font-display text-4xl font-semibold tracking-tight text-[var(--text-primary)]">
              KISSUU
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              My Personal Space · Private Diary & KISSUU AI
            </p>
          </div>

          <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]">
            {(
              [
                ['signup', 'Create Space'],
                ['login', 'Sign In'],
                ['forgot', 'Reset Password'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setMode(key);
                  setError('');
                  setInfo('');
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === key
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="text-xs font-medium text-[var(--text-secondary)]">
                  Your Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Krisha"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="text-xs font-medium text-[var(--text-secondary)]">
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="krisha@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
              />
            </div>

            {mode === 'forgot' ? (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="auth-recovery" className="text-xs font-medium text-[var(--text-secondary)] inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" /> Personal Recovery Code
                  </label>
                  <input
                    id="auth-recovery"
                    type="text"
                    required
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm font-mono-data kissuu-input"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="auth-newpw" className="text-xs font-medium text-[var(--text-secondary)]">
                    New Password
                  </label>
                  <input
                    id="auth-newpw"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="8+ chars (letters & numbers)"
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
                  />
                </div>
              </>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="text-xs font-medium text-[var(--text-secondary)]">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={mode === 'signup' ? 8 : 1}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? '8+ chars with letters & numbers' : 'Enter your password'}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl text-sm kissuu-input"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'signup' && (
              <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={seedSamples}
                  onChange={(e) => setSeedSamples(e.target.checked)}
                  className="mt-0.5 accent-[var(--accent)]"
                />
                <span>Start with gentle sample entries, habits, Excel formula notes & cover memories</span>
              </label>
            )}

            {error && (
              <div className="text-xs px-3.5 py-2.5 rounded-xl bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]">
                {error}
              </div>
            )}
            {info && (
              <div className="text-xs px-3.5 py-2.5 rounded-xl bg-[var(--accent-soft)] text-[var(--text-primary)]">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full kissuu-btn-primary py-3 px-5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading
                ? 'Opening your space…'
                : mode === 'signup'
                  ? 'Create My Personal Space'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Reset Password'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            All entries stay private inside your personal database with hashed passwords.
          </p>
        </div>
      </div>
    </div>
  );
}
