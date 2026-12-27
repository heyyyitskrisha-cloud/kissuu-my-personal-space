import { useState } from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { auth } from '../lib/firebase';

type AuthMode = 'login' | 'signup' | 'forgot';

const HERO_IMG = '/src/assets/images/auth_sanctuary_view_1798374736570.jpg';

function friendlyAuthError(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console. Please enable it under Authentication → Sign-in method, or use Continue with Google.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 8 characters with letters and numbers).';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in window was closed before finishing.';
    case 'auth/network-request-failed':
      return 'Network issue while contacting authentication. Please check your connection.';
    default:
      return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
  }
}

export function AuthScreen({ onSignedIn }: { onSignedIn?: () => void }) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setError('Password must be at least 8 characters long and include both letters and numbers.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
        onSignedIn?.();
      } else if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        const displayName = name.trim() || trimmedEmail.split('@')[0] || 'Friend';
        await updateProfile(cred.user, { displayName });
        await sendEmailVerification(cred.user);
        setInfo('Account created! We sent a verification link to your email. Please verify to unlock your private diary.');
        onSignedIn?.();
      } else {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setInfo('Password reset link sent! Check your email inbox (and spam folder) to choose a new password.');
        setMode('login');
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      onSignedIn?.();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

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
            Keep your private diary, daily planner, office notebook, mood reflections, photo memories, and conversations with KISSUU AI safely synced to your own private cloud space.
          </p>
        </div>
      </div>

      {/* Form side */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-7">
          <div className="space-y-2">
            <h1 className="font-display text-4xl font-semibold tracking-tight text-[var(--text-primary)]">
              KISSUU
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              My Personal Space · Multi-User Private Diary Platform
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || loading}
            className="w-full kissuu-btn-secondary py-2.5 px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2.5 disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            {googleLoading ? 'Connecting Google…' : 'Continue with Google'}
          </button>

          <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
            <span className="h-px flex-1 bg-[var(--border-hairline)]" />
            <span>or use email</span>
            <span className="h-px flex-1 bg-[var(--border-hairline)]" />
          </div>

          <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]">
            {(
              [
                ['login', 'Sign In'],
                ['signup', 'Create Account'],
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
                  placeholder="Enter your name"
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
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl text-sm kissuu-input"
              />
            </div>

            {mode !== 'forgot' ? (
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
            ) : (
              <div className="text-xs px-3.5 py-2.5 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] flex items-start gap-2">
                <Mail className="w-4 h-4 shrink-0 text-[var(--accent)] mt-0.5" />
                <span>We will email you a secure password reset link so you can regain access safely.</span>
              </div>
            )}

            {error && (
              <div className="text-xs px-3.5 py-2.5 rounded-xl bg-[#fcebed] dark:bg-[#3a2024] text-[#8c3242] dark:text-[#f2aab6]">
                {error}
              </div>
            )}
            {info && (
              <div className="text-xs px-3.5 py-2.5 rounded-xl bg-[var(--accent-soft)] text-[var(--text-primary)] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--accent)] mt-0.5" />
                <span>{info}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full kissuu-btn-primary py-3 px-5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading
                ? 'Please wait…'
                : mode === 'signup'
                  ? 'Create My Account'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Send Reset Link'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 leading-relaxed">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            Protected by Firebase Authentication & private database rules — only you can read your diary.
          </p>
        </div>
      </div>
    </div>
  );
}
