'use client';

import { type FormEvent, useId, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
} from 'lucide-react';
import PasswordRecoveryModal from '@/components/auth/PasswordRecoveryModal';
import StartFreeTrigger from '@/components/auth/StartFreeTrigger';
import { replaceWithSessionReload } from '@/lib/authNavigation';
import { createClient } from '@/lib/supabase/client';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

type LoginCardProps = {
  authError?: string;
  nextPath?: string;
  isAndroidApp?: boolean;
};

type BannerState = {
  tone: 'info' | 'success' | 'error';
  text: string;
} | null;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function getInitialBanner(authError?: string): BannerState {
  switch (authError) {
    case 'configuration':
      return {
        tone: 'error',
        text: 'Authentication service is finishing configuration. Please try again shortly.',
      };
    case 'unauthorized':
      return {
        tone: 'info',
        text: 'Please sign in to open your Olerai Ranchly workspaces.',
      };
    case 'confirmation':
      return {
        tone: 'error',
        text: 'That verification link has expired, was already used, or was opened in a different browser. Try signing in below, or resend a fresh verification email.',
      };
    case 'recovery':
      return {
        tone: 'error',
        text: 'That password reset link is invalid or has expired. Tap "Forgot password?" to request a fresh link.',
      };
    case 'logged_out':
      return {
        tone: 'success',
        text: 'You have been signed out safely. Sign in whenever you are ready to return.',
      };
    case 'password_updated':
      return {
        tone: 'success',
        text: 'Your password has been updated. Sign in with your new password to continue.',
      };
    default:
      return null;
  }
}

export default function LoginCard({
  authError,
  nextPath,
  isAndroidApp = false,
}: LoginCardProps) {
  const emailId = useId();
  const passwordId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [banner, setBanner] = useState<BannerState>(() => getInitialBanner(authError));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(
    () => authError === 'confirmation',
  );
  const [isResendingConfirmation, setIsResendingConfirmation] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);

  const isConfigured = Boolean(getSupabasePublicConfig());

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    if (!isConfigured) {
      setBanner({
        tone: 'error',
        text: 'Authentication setup is required before you can sign in.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setBanner({ tone: 'error', text: 'Enter your email address to sign in.' });
      emailRef.current?.focus();
      return;
    }

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setBanner({
        tone: 'error',
        text: 'Enter a valid email address (for example, you@example.com).',
      });
      emailRef.current?.focus();
      return;
    }

    if (!password) {
      setBanner({ tone: 'error', text: 'Enter your password to continue.' });
      passwordRef.current?.focus();
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setBanner(null);
    setNeedsEmailConfirmation(false);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail,
          password,
          nextPath,
        }),
      });
      window.clearTimeout(timeoutId);

      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; code?: string; redirectTo?: string; error?: string }
        | null;

      if (!response.ok || !payload?.ok) {
        const code = payload?.code ?? '';
        if (code === 'email_not_confirmed') {
          setNeedsEmailConfirmation(true);
          setBanner({
            tone: 'info',
            text: 'Your email address has not been confirmed yet. Open the confirmation link in your inbox or resend it below.',
          });
        } else if (code === 'rate_limited' || response.status === 429) {
          setBanner({
            tone: 'error',
            text: 'Too many sign-in attempts. Please wait a minute and try again.',
          });
        } else if (code === 'account_deleted') {
          setBanner({
            tone: 'info',
            text: 'This account was deleted and its data was permanently erased, so these credentials no longer work. Tap "Create an account" below to register again with the same email and start fresh.',
          });
        } else if (code === 'configuration' || response.status === 503) {
          setBanner({
            tone: 'error',
            text: 'Authentication service is finishing configuration. Please try again shortly.',
          });
        } else if (code === 'network_error' || response.status >= 500) {
          setBanner({
            tone: 'error',
            text: 'We could not reach the sign-in service. Check your internet connection and try again.',
          });
        } else {
          setBanner({
            tone: 'error',
            text: 'Incorrect email or password. Double-check your details or tap "Forgot password?" to reset access.',
          });
        }
        submittingRef.current = false;
        setIsSubmitting(false);
        return;
      }

      // Show smooth circular-medallion brand transition overlay while dashboard Overview loads
      setIsRedirecting(true);

      const fallbackTarget =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')
          ? nextPath
          : isAndroidApp
            ? '/portal'
            : '/portal#workspaces';
      const destination =
        typeof payload.redirectTo === 'string' &&
        payload.redirectTo.startsWith('/') &&
        !payload.redirectTo.startsWith('//')
          ? payload.redirectTo
          : fallbackTarget;

      // Full history-replacing navigation guarantees native HTTP Set-Cookie headers
      // from /api/auth/login are sent immediately on the next server render.
      replaceWithSessionReload(destination);
    } catch (err) {
      window.clearTimeout(timeoutId);
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      setBanner({
        tone: 'error',
        text: isTimeout
          ? 'Sign-in timed out on a slow connection. Check your mobile data or Wi-Fi and tap Log in again.'
          : 'We could not reach the sign-in service. Check your internet connection and try again.',
      });
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setBanner({ tone: 'error', text: 'Enter your valid account email address first.' });
      emailRef.current?.focus();
      return;
    }

    const supabase = createClient();
    if (!supabase) return;

    setIsResendingConfirmation(true);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: normalizedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/account/verified')}`,
        },
      });
      if (error) {
        setBanner({
          tone: 'error',
          text:
            error.status === 429
              ? 'Too many confirmation requests. Please wait a minute before trying again.'
              : 'Could not resend the confirmation email right now. Please try again shortly.',
        });
      } else {
        setNeedsEmailConfirmation(false);
        setBanner({
          tone: 'success',
          text: `A fresh confirmation link has been sent to ${normalizedEmail}. Check your inbox and Spam folder.`,
        });
      }
    } catch {
      setBanner({
        tone: 'error',
        text: 'Could not reach the confirmation service. Check your connection and try again.',
      });
    } finally {
      setIsResendingConfirmation(false);
    }
  };

  return (
    <>
      <section
        aria-labelledby="login-heading"
        className="w-full max-w-md rounded-2xl border border-zinc-200/90 bg-[#FCFBF7] p-5 shadow-[0_20px_70px_rgba(6,61,45,0.10)] sm:p-8"
      >
        <div className="mb-5 flex items-center gap-3.5">
          <div className="relative flex size-14 shrink-0 items-center justify-center rounded-full bg-[#063D2D] shadow-[0_8px_22px_rgba(6,61,45,0.28)] ring-2 ring-[#E49B0F]/45 sm:size-16">
            <Image
              src="/icons/icon-192.png"
              alt="Olerai Ranchly"
              width={64}
              height={64}
              priority
              quality={100}
              className="size-full rounded-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-[0.18em] text-[#004700]">
              OLERAI RANCHLY · MEMBER ACCESS
            </p>
            <h1 id="login-heading" className="mt-0.5 text-2xl font-bold leading-tight text-zinc-950 sm:text-3xl">
              Welcome back.
            </h1>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-zinc-600">
          {isAndroidApp
            ? 'Sign in with your Olerai Ranchly account to open your active workspace(s).'
            : 'Sign in to open your Farmer, Veterinarian, and Agro-Vet workspaces.'}
        </p>

        {banner && (
          <div
            role={banner.tone === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`mt-5 flex items-start gap-2.5 rounded-sm border-l-2 p-3 text-xs leading-relaxed ${
              banner.tone === 'success'
                ? 'border-[#004700] bg-[#EAF1E6] text-zinc-800'
                : banner.tone === 'error'
                  ? 'border-[#C2410C] bg-[#FFF4EE] text-zinc-800'
                  : 'border-[#E49B0F] bg-[#FFF5D9] text-zinc-800'
            }`}
          >
            {banner.tone === 'success' ? (
              <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#004700]" />
            ) : (
              <AlertCircle
                aria-hidden="true"
                className={`mt-0.5 size-4 shrink-0 ${
                  banner.tone === 'error' ? 'text-[#C2410C]' : 'text-[#9A6600]'
                }`}
              />
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <p>{banner.text}</p>
              {needsEmailConfirmation && (
                <button
                  type="button"
                  disabled={isResendingConfirmation}
                  onClick={() => void handleResendConfirmation()}
                  className="inline-flex min-h-8 items-center rounded-sm bg-[#063D2D] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#004700] disabled:opacity-60"
                >
                  {isResendingConfirmation ? 'Sending...' : 'Resend confirmation email'}
                </button>
              )}
            </div>
          </div>
        )}

        <form className="mt-6 space-y-4 sm:space-y-5" onSubmit={handleSubmit} noValidate>
          <label className="block text-xs font-semibold text-zinc-800" htmlFor={emailId}>
            Email address
            <span className="relative mt-1.5 block">
              <Mail
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
              />
              <input
                ref={emailRef}
                id={emailId}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (banner?.tone === 'error') setBanner(null);
                }}
                required
                className="h-12 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-3 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                placeholder="you@example.com"
              />
            </span>
          </label>

          <label className="block text-xs font-semibold text-zinc-800" htmlFor={passwordId}>
            Password
            <span className="relative mt-1.5 block">
              <LockKeyhole
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
              />
              <input
                ref={passwordRef}
                id={passwordId}
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (banner?.tone === 'error') setBanner(null);
                }}
                required
                className="h-12 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-12 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                placeholder="Enter your password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-sm text-zinc-500 transition-colors hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004700]"
              >
                {showPassword ? (
                  <EyeOff aria-hidden="true" className="size-4" />
                ) : (
                  <Eye aria-hidden="true" className="size-4" />
                )}
              </button>
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {isConfigured ? (
              <span className="inline-flex items-center gap-2 text-[#004700]">
                <span className="size-1.5 rounded-full bg-[#004700]" />
                Secure email sign-in
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 text-[#805500]">
                <span className="size-1.5 rounded-full bg-[#E49B0F]" />
                Setup required
              </span>
            )}
            <button
              type="button"
              onClick={() => setRecoveryOpen(true)}
              className="inline-flex min-h-10 items-center font-semibold text-[#004700] underline decoration-[#004700]/35 underline-offset-4 transition-colors hover:decoration-[#004700] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004700]"
            >
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !isConfigured}
            className="flex h-12 w-full items-center justify-between rounded-lg bg-[#063D2D] px-4 text-sm font-bold text-white transition-all hover:bg-[#004700] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E49B0F] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="inline-flex items-center gap-2">
              {isSubmitting && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              {isSubmitting ? 'Signing in...' : 'Log in'}
            </span>
            <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
          </button>

          {!isConfigured && (
            <p className="text-xs leading-relaxed text-zinc-500">
              Sign-in is temporarily unavailable while authentication settings finish updating.
            </p>
          )}
        </form>

        {isAndroidApp ? (
          <div className="mt-6 rounded-sm border border-zinc-200 bg-[#F1F2EB] p-3.5 text-xs leading-relaxed text-zinc-600">
            <p className="font-bold text-zinc-900">Member sign-in only</p>
            <p className="mt-1">
              Olerai Ranchly for Android is a companion app for existing members. Create your
              account and choose your workspace plan on the Olerai Ranchly website in your browser,
              then sign in here to access your unlocked dashboard(s).
            </p>
          </div>
        ) : (
          <p className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-zinc-200 pt-5 text-sm text-zinc-600">
            <span>New to Ranchly?</span>
            <StartFreeTrigger
              hidePricingCopy={false}
              className="h-auto bg-transparent p-0 text-sm font-bold text-[#004700] underline decoration-[#004700]/35 underline-offset-4 shadow-none hover:bg-transparent hover:decoration-[#004700]"
            >
              Create an account
            </StartFreeTrigger>
          </p>
        )}
      </section>

      {isRedirecting && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#063D2D] px-6 text-center text-white"
        >
          <div className="relative flex size-24 items-center justify-center rounded-full bg-[#04261C] shadow-[0_18px_50px_rgba(0,0,0,0.4)] ring-2 ring-[#E49B0F]/70">
            <Image
              src="/icons/icon-192.png"
              alt="Olerai Ranchly"
              width={96}
              height={96}
              priority
              quality={100}
              className="size-full animate-pulse rounded-full object-contain"
            />
          </div>
          <p className="mt-5 text-[11px] font-bold tracking-[0.22em] text-[#F3C96A]">
            OLERAI RANCHLY
          </p>
          <p className="mt-2 text-lg font-semibold text-white">Opening your overview…</p>
          <p className="mt-1 text-xs text-emerald-100/75">Syncing your active workspace</p>
        </div>
      )}

      {recoveryOpen && (
        <PasswordRecoveryModal
          initialEmail={email}
          onClose={() => setRecoveryOpen(false)}
          onEmailChange={(updatedEmail) => setEmail(updatedEmail)}
        />
      )}
    </>
  );
}
