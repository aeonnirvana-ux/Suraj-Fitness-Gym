import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  UserCheck,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { getCoachRecord, registerCoachAccount } from '../lib/firestoreService';
import type { UserRole } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

const COACH_CODE_REGEX = /^[a-z0-9]+_[0-9]{4}@[a-z0-9]+$/;

interface AuthScreenProps {
  pendingVerificationUser: User | null;
  onRefreshVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBeginRoleAuth: (role: UserRole, coachToken?: string) => void;
  onAuthenticated: (role: UserRole, coachToken?: string) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  pendingVerificationUser,
  onRefreshVerification,
  onSignOut,
  onBeginRoleAuth,
  onAuthenticated,
}) => {
  const [portal, setPortal] = useState<UserRole>('client');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [coachCode, setCoachCode] = useState('');
  const [bootstrapCode, setBootstrapCode] = useState('');
  const [coachConfigStatus, setCoachConfigStatus] = useState<{
    loaded: boolean;
    configured: boolean;
    source: 'secret' | 'bootstrap' | 'unconfigured';
  }>({ loaded: false, configured: true, source: 'secret' });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/coach/config-status')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setCoachConfigStatus({
          loaded: true,
          configured: Boolean(data.configured),
          source: data.source || 'unconfigured',
        });
      })
      .catch(() => {
        if (!active) return;
        setCoachConfigStatus({ loaded: true, configured: true, source: 'secret' });
      });
    return () => {
      active = false;
    };
  }, []);

  async function verifyCoachCodeOnServer(code: string): Promise<string> {
    const cleaned = code.trim();
    if (!COACH_CODE_REGEX.test(cleaned)) {
      throw new Error(
        'Coach access code must use lowercase format without spaces: name_yearofjoining@nameofthegym'
      );
    }
    const res = await fetch('/api/coach/verify-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: cleaned }),
    });
    const data = await res.json();
    if (!res.ok || !data.valid) {
      if (data.unconfigured) {
        setCoachConfigStatus({ loaded: true, configured: false, source: 'unconfigured' });
      }
      throw new Error(data.error || 'Invalid coach access code.');
    }
    return data.coachToken as string;
  }

  async function handleBootstrapCoachCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const cleaned = bootstrapCode.trim();
    if (!COACH_CODE_REGEX.test(cleaned)) {
      setError(
        'Use lowercase letters/numbers with no spaces: name_yearofjoining@nameofthegym (4-digit year).'
      );
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/coach/bootstrap-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not save coach access code.');
      }
      setCoachConfigStatus({ loaded: true, configured: true, source: 'bootstrap' });
      setCoachCode(cleaned);
      setBootstrapCode('');
      setInfo(
        'Coach access code activated for this preview session. Also add COACH_ACCESS_CODE in Settings > Secrets so it persists across restarts.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to configure coach access code.');
    } finally {
      setLoading(false);
    }
  }

  function mapFirebaseAuthError(err: unknown): string {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      setEmailProviderDisabled(true);
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Tap "Continue with Google Email" above for instant access, or enable Email/Password under Firebase Console > Authentication > Sign-in method.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign In instead.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'Incorrect email or password. Please check your credentials and try again.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters long.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in window was closed before completing.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Popup was blocked by your browser. Please allow popups and try again.';
    }
    const rawMsg = err instanceof Error ? err.message : '';
    if (rawMsg.includes('Missing or insufficient permissions')) {
      return 'This email is not yet authorized as a Coach in Firestore. Ask the Head Coach to add your email under Authorized Coaches, or sign in with the Head Coach account.';
    }
    return rawMsg || 'Authentication failed. Please try again.';
  }

  async function finalizeCoachLogin(user: User, coachToken: string) {
    if (!user.emailVerified) {
      return;
    }
    const existing = await getCoachRecord(user.uid);
    if (!existing) {
      await registerCoachAccount(user.uid, user.displayName || fullName || 'Coach', user.email || '');
    }
    onAuthenticated('coach', coachToken);
  }

  async function handleGoogleSignIn() {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      let coachToken: string | undefined;
      if (portal === 'coach') {
        if (!coachCode.trim()) {
          throw new Error('Please enter your Coach Access Code first.');
        }
        coachToken = await verifyCoachCodeOnServer(coachCode);
        onBeginRoleAuth('coach', coachToken);
      } else {
        onBeginRoleAuth('client');
      }

      const cred = await signInWithPopup(auth, googleProvider);
      if (portal === 'coach' && coachToken) {
        await finalizeCoachLogin(cred.user, coachToken);
      } else {
        onAuthenticated('client');
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setLoading(true);
    try {
      let coachToken: string | undefined;
      if (portal === 'coach') {
        if (!coachCode.trim()) {
          throw new Error('Coach Access Code is required to enter the Coach Portal.');
        }
        coachToken = await verifyCoachCodeOnServer(coachCode);
        onBeginRoleAuth('coach', coachToken);
      } else {
        onBeginRoleAuth('client');
      }

      if (mode === 'signup') {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        await sendEmailVerification(cred.user);
        setInfo('Verification email sent! Please verify your inbox, then tap Continue.');
      } else {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (portal === 'coach' && coachToken) {
          await finalizeCoachLogin(cred.user, coachToken);
        } else if (cred.user.emailVerified) {
          onAuthenticated('client');
        }
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResendEmail() {
    if (!pendingVerificationUser) return;
    setError(null);
    setInfo(null);
    try {
      await sendEmailVerification(pendingVerificationUser);
      setInfo('Verification email resent. Please check your inbox and spam folder.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    }
  }

  if (pendingVerificationUser) {
    return (
      <div className="min-h-[100dvh] bg-[#F6F9F7] flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl bg-white border border-[#DCE7E0] p-6 sm:p-8 shadow-xs">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#EEF7F1] text-[#17593B]">
            <Mail className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#111D17]">Verify your email</h1>
          <p className="mt-2 text-sm text-[#54675D] leading-relaxed">
            We sent a verification link to{' '}
            <span className="font-semibold text-[#111D17]">{pendingVerificationUser.email}</span>.
            Verify your email to unlock your account.
          </p>

          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#FDF2F4] border border-[#F3D2D8] p-3 text-xs text-[#A83248]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#EEF7F1] border border-[#CDE3D5] p-3 text-xs text-[#17593B]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={onRefreshVerification}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#17593B] px-4 py-3 text-sm font-semibold text-white hover:bg-[#124830] transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              I&apos;ve Verified — Continue
            </button>

            <button
              type="button"
              onClick={handleResendEmail}
              className="w-full min-h-[44px] rounded-xl border border-[#D4E2DA] bg-white px-4 py-2.5 text-sm font-semibold text-[#17593B] hover:bg-[#F1F8F4] transition-colors"
            >
              Resend Verification Email
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[44px] rounded-xl text-sm font-medium text-[#54675D] hover:text-[#111D17] transition-colors"
            >
              Use a Different Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#F6F9F7] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E3ECE6] bg-white/90 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <span className="text-base font-bold tracking-tight text-[#17593B] whitespace-nowrap">
            Surj Gym Fitness
          </span>
          <PWAInstallButton />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-between rounded-2xl bg-[#17593B] p-6 sm:p-8 text-white lg:col-span-5">
            <div>
              <p className="text-xs font-medium text-[#B8DFC9]">
                iPhone · Android · Desktop Web App
              </p>
              <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-balance">
                Daily Habits, Body Composition &amp; Coach-Guided Goals
              </h1>
              <p className="mt-4 text-sm text-[#D6EBDE] leading-relaxed">
                Clients sign up with baseline anthropometric measurements and log daily protein,
                training, sleep, and weight — while verified coaches review live progress and assign
                every client&apos;s targets.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 pt-6 border-t border-white/15">
              <div className="rounded-xl bg-white/10 p-3.5">
                <p className="text-xs text-[#C6E5D4]">Client Access</p>
                <p className="mt-1 text-sm font-semibold">Baseline, AI Quick Log &amp; Bi-Weekly Checks</p>
              </div>
              <div className="rounded-xl bg-white/10 p-3.5">
                <p className="text-xs text-[#C6E5D4]">Coach Access</p>
                <p className="mt-1 text-sm font-semibold">Server-Verified Code &amp; Exclusive Goal Control</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#DCE7E0] p-6 sm:p-8 lg:col-span-7">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F0F6F2] p-1.5">
              <button
                type="button"
                onClick={() => {
                  setPortal('client');
                  setError(null);
                  setInfo(null);
                }}
                className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all whitespace-nowrap ${
                  portal === 'client'
                    ? 'bg-[#17593B] text-white shadow-xs'
                    : 'text-[#4B6156] hover:text-[#111D17]'
                }`}
              >
                <UserIcon className="h-4 w-4 shrink-0" />
                Client Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortal('coach');
                  setError(null);
                  setInfo(null);
                }}
                className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all whitespace-nowrap ${
                  portal === 'coach'
                    ? 'bg-[#17593B] text-white shadow-xs'
                    : 'text-[#4B6156] hover:text-[#111D17]'
                }`}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                Coach Sign In
              </button>
            </div>

            <div className="mt-6">
              <h2 className="text-xl font-bold text-[#111D17]">
                {portal === 'client'
                  ? mode === 'signup'
                    ? 'Create your Client account'
                    : 'Client Sign In'
                  : 'Verified Coach Portal'}
              </h2>
              <p className="mt-1 text-sm text-[#54675D]">
                {portal === 'client'
                  ? 'Fresh login for tracking your daily habits, protein, sleep, and bi-weekly body composition.'
                  : 'Verify your server-stored Coach Access Code to review client progress and manage goals.'}
              </p>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#FDF2F4] border border-[#F3D2D8] p-3.5 text-xs text-[#A83248] leading-relaxed">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#EEF7F1] border border-[#CDE3D5] p-3.5 text-xs text-[#17593B] leading-relaxed">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{info}</span>
              </div>
            )}

            {/* Coach Access Code Section */}
            {portal === 'coach' && coachConfigStatus.loaded && !coachConfigStatus.configured ? (
              <form
                onSubmit={handleBootstrapCoachCode}
                className="mt-5 rounded-xl bg-[#EEF7F1] border border-[#CBE0D3] p-4 space-y-3"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#17593B]">
                  <KeyRound className="h-3.5 w-3.5" />
                  First-Run Coach Code Setup
                </div>
                <p className="text-xs text-[#425B4E] leading-relaxed">
                  No <span className="font-mono font-semibold">COACH_ACCESS_CODE</span> secret is
                  configured yet. Set your initial coach access code below (or add{' '}
                  <span className="font-mono font-semibold">COACH_ACCESS_CODE</span> in{' '}
                  <strong>Settings → Secrets</strong>).
                </p>
                <input
                  type="password"
                  required
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={bootstrapCode}
                  onChange={(e) => setBootstrapCode(e.target.value)}
                  placeholder="name_yearofjoining@nameofthegym"
                  className="w-full min-h-[44px] rounded-xl border border-[#C6DDD0] bg-white px-3.5 py-2.5 text-base sm:text-sm font-mono text-[#111D17] placeholder:text-[#84998D] focus:border-[#17593B] focus:outline-none"
                />
                <p className="text-[11px] text-[#54675D]">
                  Format: lowercase, no spaces, 4-digit year (e.g.{' '}
                  <span className="font-mono">name_2025@gymname</span>).
                </p>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] rounded-xl bg-[#17593B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#124830] disabled:opacity-60 transition-colors"
                >
                  {loading ? 'Activating...' : 'Set Coach Access Code'}
                </button>
              </form>
            ) : portal === 'coach' ? (
              <div className="mt-5 rounded-xl bg-[#EEF7F1] border border-[#CBE0D3] p-4">
                <label
                  htmlFor="coach-access-code"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#17593B]"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Coach Access Code
                </label>
                <input
                  id="coach-access-code"
                  type="password"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={coachCode}
                  onChange={(e) => setCoachCode(e.target.value)}
                  placeholder="name_yearofjoining@nameofthegym"
                  className="mt-2 w-full min-h-[44px] rounded-xl border border-[#C6DDD0] bg-white px-3.5 py-2.5 text-base sm:text-sm font-mono text-[#111D17] placeholder:text-[#84998D] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15"
                />
                <p className="mt-1.5 text-xs text-[#4C6558]">
                  Lowercase, no spaces (<span className="font-mono">name_yearofjoining@nameofthegym</span>). Verified on the server and enforced by Firestore rules.
                </p>
              </div>
            ) : null}

            {/* Primary Sign-In Actions (hidden while first-run coach setup is pending) */}
            {!(portal === 'coach' && coachConfigStatus.loaded && !coachConfigStatus.configured) && (
              <>
                <div className="mt-5">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[48px] flex items-center justify-center gap-2.5 rounded-xl bg-[#17593B] px-4 py-3 text-sm font-semibold text-white hover:bg-[#124830] disabled:opacity-60 transition-colors"
                  >
                    <UserCheck className="h-4 w-4" />
                    {loading
                      ? 'Verifying...'
                      : portal === 'coach'
                        ? 'Verify Code & Sign In with Google'
                        : 'Continue with Google Email'}
                  </button>
                </div>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-[#E4ECE7]" />
                  <span className="text-xs font-medium text-[#70857A]">
                    or continue with email &amp; password
                  </span>
                  <div className="h-px flex-1 bg-[#E4ECE7]" />
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  {mode === 'signup' && (
                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-semibold text-[#304439]">
                        Full Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        maxLength={100}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={portal === 'coach' ? 'Coach Name' : 'Your full name'}
                        className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D4E2DA] bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#111D17] placeholder:text-[#8CA095] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-semibold text-[#304439]">
                      Email Address
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B9085]" />
                      <input
                        id="auth-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full min-h-[44px] rounded-xl border border-[#D4E2DA] bg-white pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#111D17] placeholder:text-[#8CA095] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold text-[#304439]"
                    >
                      Password
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B9085]" />
                      <input
                        id="auth-password"
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full min-h-[44px] rounded-xl border border-[#D4E2DA] bg-white pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#111D17] placeholder:text-[#8CA095] focus:border-[#17593B] focus:outline-none focus:ring-2 focus:ring-[#17593B]/15"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[46px] rounded-xl border border-[#17593B] bg-white px-4 py-2.5 text-sm font-semibold text-[#17593B] hover:bg-[#EEF7F1] disabled:opacity-60 transition-colors"
                  >
                    {loading
                      ? 'Please wait...'
                      : mode === 'signup'
                        ? portal === 'coach'
                          ? 'Create Coach Account'
                          : 'Sign Up with Email'
                        : portal === 'coach'
                          ? 'Sign In as Coach'
                          : 'Sign In as Client'}
                  </button>
                </form>

                {emailProviderDisabled && (
                  <p className="mt-3 text-xs text-[#64786D]">
                    To enable Email/Password sign-up in Firebase Console, open{' '}
                    <span className="font-mono">Authentication → Sign-in method → Email/Password</span>{' '}
                    and toggle it on.
                  </p>
                )}

                <div className="mt-5 flex items-center justify-between pt-4 border-t border-[#EBF2EE] text-xs text-[#54675D]">
                  <span>
                    {mode === 'signin'
                      ? "Don't have an email account yet?"
                      : 'Already have an account?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'signin' ? 'signup' : 'signin');
                      setError(null);
                      setInfo(null);
                    }}
                    className="min-h-[36px] px-2 font-semibold text-[#17593B] hover:underline"
                  >
                    {mode === 'signin' ? 'Create Account' : 'Sign In'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
