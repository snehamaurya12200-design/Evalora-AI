import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  RefreshCw,
  User,
} from 'lucide-react';

export type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthGateProps {
  onGoogleSignIn: (rememberMe: boolean) => Promise<void>;
  onEmailSignIn: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  onEmailSignUp: (fullName: string, email: string, password: string) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onResendVerification?: () => Promise<void>;
  onCheckVerification?: () => Promise<boolean>;
  onSignOutUnverified?: () => Promise<void>;
  pendingVerificationEmail?: string | null;
  error: string | null;
  onClearError: () => void;
  busy: boolean;
}

const FLORAL_BG_SRC = '/assets/aistudio/download__2__566fe9ee.jpg';

function EvaloraLogo() {
  const gradId = useId();
  return (
    <span className="inline-flex items-center gap-2.5 shrink-0">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 shadow-sm rounded-[9px]"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#312E81" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill={`url(#${gradId})`} />
        <path
          d="M9.5 11.25H22.5M9.5 16H18.5M9.5 20.75H22.5"
          stroke="white"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="22.25" cy="16" r="1.75" fill="#93C5FD" />
      </svg>
      <span className="text-[19px] font-semibold tracking-[-0.015em] text-slate-900 whitespace-nowrap">
        Evalora <span className="text-[#3730A3] font-medium">AI</span>
      </span>
    </span>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function getInitialMode(): AuthMode {
  if (typeof window === 'undefined') return 'login';
  const hash = window.location.hash.toLowerCase();
  if (hash === '#signup' || hash === '#register') return 'signup';
  if (hash === '#forgot-password' || hash === '#reset') return 'forgot';
  return 'login';
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function AuthGate({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onPasswordReset,
  onResendVerification,
  onCheckVerification,
  onSignOutUnverified,
  pendingVerificationEmail,
  error,
  onClearError,
  busy,
}: AuthGateProps) {
  const [mode, setMode] = useState<AuthMode>(getInitialMode);
  const [bgFailed, setBgFailed] = useState(false);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Feedback states
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Sync mode with URL hash so browser Back/Forward works cleanly
  useEffect(() => {
    const onHashChange = () => {
      setMode(getInitialMode());
      setLocalError(null);
      onClearError();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [onClearError]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setResetSentTo(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    onClearError();

    if (typeof window !== 'undefined') {
      const nextHash = next === 'login' ? '' : next === 'signup' ? '#signup' : '#forgot-password';
      const targetUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
      window.history.replaceState(null, '', targetUrl);
    }
  };

  const displayedError = localError || error;

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setLocalError('Please enter your password.');
      return;
    }
    await onEmailSignIn(trimmedEmail, password, rememberMe);
  };

  const handleSignUpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setLocalError('Please enter your full name.');
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Passwords do not match. Please re-enter them.');
      return;
    }

    await onEmailSignUp(trimmedName, trimmedEmail, password);
  };

  const handleForgotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    try {
      await onPasswordReset(trimmedEmail);
      setResetSentTo(trimmedEmail);
    } catch {
      // Error surfaced via parent `error` prop
    }
  };

  const handleResendClick = async () => {
    if (!onResendVerification || resendCooldown > 0) return;
    setVerificationNotice(null);
    setLocalError(null);
    onClearError();
    try {
      await onResendVerification();
      setVerificationNotice('A fresh verification link has been sent to your inbox.');
      setResendCooldown(30);
    } catch {
      // Error surfaced via parent
    }
  };

  const handleVerifyCheckClick = async () => {
    if (!onCheckVerification) return;
    setVerificationNotice(null);
    setLocalError(null);
    onClearError();
    const verified = await onCheckVerification();
    if (!verified) {
      setVerificationNotice(
        'Email is not verified yet. Please click the link in your inbox and try again.'
      );
    }
  };

  const inputBaseClass =
    'w-full h-11 rounded-xl bg-white/85 border border-slate-300/80 text-[14px] font-normal tracking-[0.002em] leading-normal text-slate-900 placeholder:text-slate-400/90 placeholder:font-normal transition-all duration-150 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-4 focus:ring-[#2563EB]/15 disabled:opacity-60';

  const primaryButtonClass =
    'w-full h-11 inline-flex items-center justify-center gap-2 px-5 rounded-xl text-[14px] font-semibold tracking-[0.01em] text-white bg-gradient-to-r from-[#312E81] via-[#3730A3] to-[#2563EB] hover:from-[#27246A] hover:via-[#312E81] hover:to-[#1D4ED8] shadow-[0_8px_20px_-6px_rgba(37,99,235,0.45)] hover:shadow-[0_12px_24px_-6px_rgba(37,99,235,0.52)] active:translate-y-px transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2563EB]/30 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap';

  return (
    <div className="relative min-h-screen w-full overflow-x-clip flex flex-col justify-between bg-[#CFD9DF]">
      {/* Full-bleed existing floral fluted-glass background */}
      {!bgFailed ? (
        <img
          src={FLORAL_BG_SRC}
          alt="Soft misty floral glass backdrop"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none fixed inset-0 h-full w-full object-cover object-center select-none"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 bg-gradient-to-br from-[#DCE5EA] via-[#C9D4DC] to-[#B6C2CA]"
        />
      )}

      {/* Subtle directional readability scrim that preserves full floral clarity & warm highlights */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-white/55 via-white/15 to-slate-900/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-r from-white/55 via-white/20 to-white/10"
      />

      {/* Minimal top header */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-6 sm:px-8 lg:px-10 pt-6 sm:pt-8 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => switchMode('login')}
          className="focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2563EB]/25 rounded-xl cursor-pointer"
          aria-label="Evalora AI home"
        >
          <EvaloraLogo />
        </button>

        {!pendingVerificationEmail && (
          <div className="flex items-center gap-4 text-sm">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="font-medium text-slate-800 hover:text-[#312E81] transition-colors whitespace-nowrap shrink-0 cursor-pointer px-3 py-1.5 rounded-lg hover:bg-white/45 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2563EB]/20"
              >
                Create account
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-medium text-slate-800 hover:text-[#312E81] transition-colors whitespace-nowrap shrink-0 cursor-pointer px-3 py-1.5 rounded-lg hover:bg-white/45 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2563EB]/20"
              >
                Sign in
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main content layout */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-6 sm:px-8 lg:px-10 py-8 sm:py-12 lg:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left editorial brand column */}
          <div className="lg:col-span-6 xl:col-span-7 text-left space-y-5 lg:pr-6">
            <h1 className="font-serif text-[clamp(2.2rem,3.65vw,3.15rem)] font-medium tracking-[-0.02em] text-slate-900 leading-[1.1] max-w-xl [text-wrap:balance] drop-shadow-[0_1px_16px_rgba(255,255,255,0.65)]">
              Evaluate AI.{' '}
              <span className="italic font-normal text-[#312E81]">Understand Intelligence.</span>
            </h1>
            <p className="text-[15.5px] sm:text-[16.5px] text-slate-800 leading-[1.6] tracking-[-0.005em] max-w-[30rem] font-bold drop-shadow-[0_1px_12px_rgba(255,255,255,0.75)]">
              Make better decisions with structured AI response evaluation and meaningful insights.
            </p>
            <div className="hidden sm:flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 text-[12.5px] font-bold tracking-[0.012em] text-slate-800 drop-shadow-[0_1px_10px_rgba(255,255,255,0.85)]">
              <span>Weighted rubrics</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Blind comparison</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Human review calibration</span>
            </div>
          </div>

          {/* Right translucent glassmorphism auth card */}
          <div className="lg:col-span-6 xl:col-span-5 w-full max-w-[440px] mx-auto lg:ml-auto lg:mr-0">
            <div className="bg-white/80 backdrop-blur-md border border-white/75 rounded-3xl shadow-[0_24px_64px_-16px_rgba(15,23,42,0.22),0_4px_16px_-4px_rgba(49,46,129,0.08)] p-7 sm:p-9 transition-all duration-200">
              {pendingVerificationEmail ? (
                /* Email verification state */
                <div className="space-y-5">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#312E81]">
                    <MailCheck className="w-5 h-5" />
                  </div>

                  <div>
                    <h2 className="font-serif text-[27px] font-medium tracking-[-0.015em] leading-[1.2] text-slate-900">
                      Verify your email
                    </h2>
                    <p className="mt-2 text-[13.5px] text-slate-600 leading-[1.6]">
                      We sent a verification link to{' '}
                      <span className="font-semibold text-slate-900 break-all">
                        {pendingVerificationEmail}
                      </span>
                      . Confirm your address to open your workspace.
                    </p>
                  </div>

                  {displayedError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 text-sm text-red-700 bg-red-50/90 border border-red-200/80 rounded-xl px-3.5 py-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{displayedError}</span>
                    </div>
                  )}

                  {verificationNotice && (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 text-sm text-emerald-800 bg-emerald-50/90 border border-emerald-200/80 rounded-xl px-3.5 py-2.5"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                      <span>{verificationNotice}</span>
                    </div>
                  )}

                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleVerifyCheckClick()}
                      disabled={busy}
                      className={primaryButtonClass}
                    >
                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>{busy ? 'Checking status...' : "I've verified my email"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleResendClick()}
                      disabled={busy || resendCooldown > 0}
                      className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl text-sm font-medium text-slate-700 bg-white/85 hover:bg-white border border-slate-200/90 transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2563EB]/20 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>
                        {resendCooldown > 0
                          ? `Resend email in ${resendCooldown}s`
                          : 'Resend verification email'}
                      </span>
                    </button>
                  </div>

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setVerificationNotice(null);
                        void onSignOutUnverified?.();
                      }}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3730A3] hover:text-[#1D4ED8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to sign in</span>
                    </button>
                  </div>
                </div>
              ) : mode === 'login' ? (
                /* Sign-in form */
                <div className="space-y-5">
                  <div>
                    <h2 className="font-serif text-[27px] font-medium tracking-[-0.015em] leading-[1.2] text-slate-900">
                      Welcome back
                    </h2>
                    <p className="mt-1.5 text-[13.5px] font-normal tracking-[0.002em] leading-[1.55] text-slate-600">
                      Sign in to your Evalora AI workspace.
                    </p>
                  </div>

                  {displayedError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 text-sm text-red-700 bg-red-50/90 border border-red-200/80 rounded-xl px-3.5 py-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{displayedError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setLocalError(null);
                      onClearError();
                      void onGoogleSignIn(rememberMe);
                    }}
                    disabled={busy}
                    className="w-full h-11 inline-flex items-center justify-center gap-2.5 px-4 rounded-xl text-sm font-medium text-slate-800 bg-white/95 hover:bg-white border border-slate-200/95 shadow-sm hover:shadow transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#2563EB]/20 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                  >
                    <GoogleMark />
                    <span>Continue with Google</span>
                  </button>

                  <div className="flex items-center gap-3" role="separator">
                    <span className="h-px flex-1 bg-slate-300/70" />
                    <span className="text-[12px] font-medium tracking-[0.02em] text-slate-500 whitespace-nowrap">
                      or continue with email
                    </span>
                    <span className="h-px flex-1 bg-slate-300/70" />
                  </div>

                  <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
                    <div className="space-y-1.5">
                      <label htmlFor="login-email" className="block text-[12.5px] font-medium tracking-[0.008em] text-slate-700">
                        Email
                      </label>
                      <div className="relative">
                        <Mail
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="login-email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (localError) setLocalError(null);
                          }}
                          placeholder="you@company.com"
                          disabled={busy}
                          className={`${inputBaseClass} pl-10 pr-4`}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="login-password" className="block text-[12.5px] font-medium tracking-[0.008em] text-slate-700">
                        Password
                      </label>
                      <div className="relative">
                        <Lock
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="login-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (localError) setLocalError(null);
                          }}
                          placeholder="Enter your password"
                          disabled={busy}
                          className={`${inputBaseClass} pl-10 pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showPassword}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <label className="inline-flex items-center gap-2 text-[13px] text-slate-600 select-none cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                          disabled={busy}
                          className="w-4 h-4 rounded border-slate-300 accent-[#312E81] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 cursor-pointer"
                        />
                        <span>Remember me</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        disabled={busy}
                        className="text-[13px] font-medium text-[#3730A3] hover:text-[#1D4ED8] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:underline"
                      >
                        Forgot password?
                      </button>
                    </div>

                    <button type="submit" disabled={busy} className={primaryButtonClass}>
                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <span>Sign In</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>

                  <p className="text-center text-[13.5px] text-slate-600 pt-1 leading-relaxed">
                    New to Evalora AI?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      disabled={busy}
                      className="font-semibold text-[#3730A3] hover:text-[#1D4ED8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                    >
                      Create account
                    </button>
                  </p>
                </div>
              ) : mode === 'signup' ? (
                /* Registration form */
                <div className="space-y-5">
                  <div>
                    <h2 className="font-serif text-[27px] font-medium tracking-[-0.015em] leading-[1.2] text-slate-900">
                      Create your account
                    </h2>
                    <p className="mt-1.5 text-[13.5px] font-normal tracking-[0.002em] leading-[1.55] text-slate-600">
                      Start evaluating and comparing AI responses in minutes.
                    </p>
                  </div>

                  {displayedError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 text-sm text-red-700 bg-red-50/90 border border-red-200/80 rounded-xl px-3.5 py-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{displayedError}</span>
                    </div>
                  )}

                  <form onSubmit={handleSignUpSubmit} noValidate className="space-y-3.5">
                    <div className="space-y-1.5">
                      <label htmlFor="signup-name" className="block text-[12.5px] font-medium tracking-[0.008em] text-slate-700">
                        Full name
                      </label>
                      <div className="relative">
                        <User
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="signup-name"
                          name="fullName"
                          type="text"
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            if (localError) setLocalError(null);
                          }}
                          placeholder="Jordan Taylor"
                          disabled={busy}
                          className={`${inputBaseClass} pl-10 pr-4`}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="signup-email" className="block text-[12.5px] font-medium tracking-[0.008em] text-slate-700">
                        Email
                      </label>
                      <div className="relative">
                        <Mail
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="signup-email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (localError) setLocalError(null);
                          }}
                          placeholder="you@company.com"
                          disabled={busy}
                          className={`${inputBaseClass} pl-10 pr-4`}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="signup-password" className="block text-[12.5px] font-medium tracking-[0.008em] text-slate-700">
                        Password
                      </label>
                      <div className="relative">
                        <Lock
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="signup-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (localError) setLocalError(null);
                          }}
                          placeholder="At least 6 characters"
                          disabled={busy}
                          className={`${inputBaseClass} pl-10 pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showPassword}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="signup-confirm-password"
                        className="block text-[12.5px] font-medium tracking-[0.008em] text-slate-700"
                      >
                        Confirm password
                      </label>
                      <div className="relative">
                        <Lock
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="signup-confirm-password"
                          name="confirmPassword"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (localError) setLocalError(null);
                          }}
                          placeholder="Re-enter your password"
                          disabled={busy}
                          className={`${inputBaseClass} pl-10 pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={showConfirmPassword ? 'Hide confirmed password' : 'Show confirmed password'}
                          aria-pressed={showConfirmPassword}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 cursor-pointer"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="pt-1">
                      <button type="submit" disabled={busy} className={primaryButtonClass}>
                        {busy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <span>Create account</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  <p className="text-center text-[13.5px] text-slate-600 pt-1 leading-relaxed">
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      disabled={busy}
                      className="font-semibold text-[#3730A3] hover:text-[#1D4ED8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                    >
                      Sign in
                    </button>
                  </p>
                </div>
              ) : (
                /* Forgot password form */
                <div className="space-y-5">
                  <div>
                    <h2 className="font-serif text-[27px] font-medium tracking-[-0.015em] leading-[1.2] text-slate-900">
                      Reset your password
                    </h2>
                    <p className="mt-1.5 text-[13.5px] font-normal tracking-[0.002em] leading-[1.6] text-slate-600">
                      Enter your account email and we will send you a link to choose a new password.
                    </p>
                  </div>

                  {displayedError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 text-sm text-red-700 bg-red-50/90 border border-red-200/80 rounded-xl px-3.5 py-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{displayedError}</span>
                    </div>
                  )}

                  {resetSentTo ? (
                    <div
                      role="status"
                      className="space-y-4 rounded-2xl bg-emerald-50/90 border border-emerald-200/80 p-4 text-sm text-emerald-900"
                    >
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                        <div>
                          <p className="font-semibold">Check your inbox</p>
                          <p className="mt-1 text-emerald-800 leading-relaxed">
                            If an account exists for{' '}
                            <span className="font-medium break-all">{resetSentTo}</span>, a password
                            reset link is on its way.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className={primaryButtonClass}
                      >
                        Return to sign in
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleForgotSubmit} noValidate className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="forgot-email" className="block text-[12.5px] font-medium tracking-[0.008em] text-slate-700">
                          Email
                        </label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
                            aria-hidden="true"
                          />
                          <input
                            id="forgot-email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (localError) setLocalError(null);
                            }}
                            placeholder="you@company.com"
                            disabled={busy}
                            className={`${inputBaseClass} pl-10 pr-4`}
                          />
                        </div>
                      </div>

                      <button type="submit" disabled={busy} className={primaryButtonClass}>
                        {busy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <span>Send reset link</span>
                        )}
                      </button>
                    </form>
                  )}

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[#3730A3] hover:text-[#1D4ED8] transition-colors cursor-pointer focus-visible:outline-none focus-visible:underline"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back to sign in</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Quiet minimal footer */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-6 sm:px-8 lg:px-10 pb-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] font-normal tracking-[0.01em] text-white/90 drop-shadow-[0_1px_6px_rgba(15,23,42,0.45)]">
        <p>© {new Date().getFullYear()} Evalora AI. All evaluations and templates are private to your account.</p>
      </footer>
    </div>
  );
}
