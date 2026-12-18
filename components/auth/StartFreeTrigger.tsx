'use client';

import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import BrandLogo from '@/components/brand/BrandLogo';
import { replaceWithSessionReload } from '@/lib/authNavigation';
import { createClient } from '@/lib/supabase/client';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

type StartFreeTriggerProps = {
  children: ReactNode;
  className?: string;
  id?: string;
  hidePricingCopy?: boolean;
};

type InboxShortcut = {
  label: string;
  href: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESEND_COOLDOWN_SECONDS = 60;

function getInboxShortcut(email: string): InboxShortcut | null {
  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return { label: 'Open Gmail', href: 'https://mail.google.com/mail/u/0/#inbox' };
  }
  if (
    domain === 'outlook.com' ||
    domain === 'hotmail.com' ||
    domain === 'live.com' ||
    domain === 'msn.com'
  ) {
    return { label: 'Open Outlook', href: 'https://outlook.live.com/mail/' };
  }
  if (domain === 'yahoo.com' || domain === 'ymail.com' || domain === 'yahoo.co.uk') {
    return { label: 'Open Yahoo Mail', href: 'https://mail.yahoo.com/' };
  }
  if (domain === 'icloud.com' || domain === 'me.com' || domain === 'mac.com') {
    return { label: 'Open iCloud Mail', href: 'https://www.icloud.com/mail/' };
  }
  return null;
}

function SignupDialog({
  onClose,
  hidePricingCopy = false,
}: {
  onClose: () => void;
  hidePricingCopy?: boolean;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstNameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  const [step, setStep] = useState<'form' | 'verify'>('form');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [resendStatus, setResendStatus] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [submittedFirstName, setSubmittedFirstName] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    const dialog = dialogRef.current;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    const focusTimer = window.setTimeout(() => {
      firstNameInputRef.current?.focus();
    }, 20);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [onClose]);

  const hasMinPassword = password.length >= 8;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanFirstName || !cleanLastName) {
      setErrorMessage('Please enter both your first name and last name.');
      firstNameInputRef.current?.focus();
      return;
    }

    if (!cleanEmail || !EMAIL_PATTERN.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address (for example, you@example.com).');
      emailInputRef.current?.focus();
      return;
    }

    if (!hasMinPassword) {
      setErrorMessage('Please choose a password with at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Your passwords do not match. Please check and try again.');
      return;
    }

    if (!acceptTerms) {
      setErrorMessage(
        'Please agree to the Terms of Service and Privacy Policy to create an account.',
      );
      return;
    }

    if (!isConfigured) {
      setErrorMessage('Authentication setup is required before you can create an account.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setErrorMessage('');
    setResendStatus('');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch('/api/auth/signup', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: cleanFirstName,
          lastName: cleanLastName,
          email: cleanEmail,
          password,
        }),
      });
      window.clearTimeout(timeoutId);

      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; code?: string; hasSession?: boolean; redirectTo?: string | null }
        | null;

      if (!response.ok || !payload?.ok) {
        const code = payload?.code ?? '';
        if (code === 'rate_limited' || response.status === 429) {
          setErrorMessage('Too many sign-up attempts. Please wait a moment and try again.');
        } else if (code === 'already_exists' || response.status === 409) {
          setErrorMessage(
            'An account with this email already exists. Use "Log in" below or reset your password.',
          );
        } else if (code === 'network_error' || response.status >= 500) {
          setErrorMessage(
            'We could not reach the sign-up service. Check your internet connection and try again.',
          );
        } else {
          setErrorMessage(
            'We could not create your account with those details. Check your email and try again.',
          );
        }
        return;
      }

      if (payload.hasSession) {
        replaceWithSessionReload(payload.redirectTo ?? '/account/verified');
        return;
      }

      setSubmittedEmail(cleanEmail);
      setSubmittedFirstName(cleanFirstName);
      setPassword('');
      setConfirmPassword('');
      setStep('verify');
      setCooldown(RESEND_COOLDOWN_SECONDS);
      dialogRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      window.clearTimeout(timeoutId);
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      setErrorMessage(
        isTimeout
          ? 'Sign-up timed out on a slow connection. Check your mobile data or Wi-Fi and try again.'
          : 'We could not reach the sign-up service. Check your internet connection and try again.',
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!submittedEmail || isResending || cooldown > 0) return;

    const supabase = createClient();
    if (!supabase) {
      setErrorMessage('Authentication setup is required to resend verification emails.');
      return;
    }

    setIsResending(true);
    setErrorMessage('');
    setResendStatus('');

    try {
      const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent('/account/verified')}`;
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: submittedEmail,
        options: { emailRedirectTo },
      });

      if (error) {
        setErrorMessage(
          error.status === 429
            ? 'Please wait a minute before requesting another verification email.'
            : 'We could not resend the verification email right now. Please try again shortly.',
        );
        return;
      }

      setResendStatus('A fresh verification link has been sent. Please use the most recent email.');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch {
      setErrorMessage(
        'We could not reach the verification service. Check your connection and try again.',
      );
    } finally {
      setIsResending(false);
    }
  };

  const isConfigured = Boolean(getSupabasePublicConfig());
  const inboxShortcut = submittedEmail ? getInboxShortcut(submittedEmail) : null;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#031A14]/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className="relative max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto rounded-t-2xl border border-zinc-200 bg-[#FCFBF7] shadow-[0_28px_90px_rgba(0,0,0,0.4)] outline-none sm:rounded-lg"
      >
        <div
          className="mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-zinc-300 sm:hidden"
          aria-hidden="true"
        />

        {step === 'form' ? (
          <section className="relative p-5 pb-7 pt-5 sm:p-7">
            <div className="relative mb-4 flex items-center justify-center">
              <BrandLogo theme="light" size={50} stacked showTagline compact />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close sign-up dialog"
                className="absolute right-0 top-0 flex size-9 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004700]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>

            <div className="mb-2 flex items-center justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF1E6] px-2.5 py-0.5 text-[10px] font-bold tracking-[0.14em] text-[#004700]">
                STEP 1 OF 2 · CREATE ACCOUNT
              </span>
            </div>
            <h2 id={titleId} className="text-center text-2xl font-bold leading-tight text-zinc-950">
              Start with a simple hello.
            </h2>
            <p
              id={descriptionId}
              className="mx-auto mt-1.5 max-w-sm text-center text-sm leading-relaxed text-zinc-600"
            >
              Create your account below. We will email you a quick verification link to activate
              your workspaces.
            </p>

            <form className="mt-5 space-y-3.5" onSubmit={handleSubmit} noValidate>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-zinc-800" htmlFor="signup-first-name">
                  First name
                  <span className="relative mt-1.5 block">
                    <User
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                    />
                    <input
                      ref={firstNameInputRef}
                      id="signup-first-name"
                      name="firstName"
                      type="text"
                      autoComplete="given-name"
                      enterKeyHint="next"
                      maxLength={80}
                      value={firstName}
                      onChange={(event) => {
                        setFirstName(event.target.value);
                        if (errorMessage) setErrorMessage('');
                      }}
                      required
                      className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-3 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                      placeholder="First name"
                    />
                  </span>
                </label>

                <label className="block text-xs font-semibold text-zinc-800" htmlFor="signup-last-name">
                  Last name
                  <span className="relative mt-1.5 block">
                    <User
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                    />
                    <input
                      id="signup-last-name"
                      name="lastName"
                      type="text"
                      autoComplete="family-name"
                      enterKeyHint="next"
                      maxLength={80}
                      value={lastName}
                      onChange={(event) => {
                        setLastName(event.target.value);
                        if (errorMessage) setErrorMessage('');
                      }}
                      required
                      className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-3 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                      placeholder="Last name"
                    />
                  </span>
                </label>
              </div>

              <label className="block text-xs font-semibold text-zinc-800" htmlFor="signup-email">
                Email address
                <span className="relative mt-1.5 block">
                  <Mail
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                  />
                  <input
                    ref={emailInputRef}
                    id="signup-email"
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
                      if (errorMessage) setErrorMessage('');
                    }}
                    required
                    className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-3 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                    placeholder="you@example.com"
                  />
                </span>
              </label>

              <label className="block text-xs font-semibold text-zinc-800" htmlFor="signup-password">
                Create password
                <span className="relative mt-1.5 block">
                  <LockKeyhole
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                  />
                  <input
                    id="signup-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    minLength={8}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    required
                    className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-11 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                    placeholder="At least 8 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center text-zinc-500 hover:text-zinc-900"
                  >
                    {showPassword ? (
                      <EyeOff aria-hidden="true" className="size-4" />
                    ) : (
                      <Eye aria-hidden="true" className="size-4" />
                    )}
                  </button>
                </span>
              </label>

              <label
                className="block text-xs font-semibold text-zinc-800"
                htmlFor="signup-confirm-password"
              >
                Confirm password
                <span className="relative mt-1.5 block">
                  <LockKeyhole
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                  />
                  <input
                    id="signup-confirm-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="go"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    required
                    className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-11 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                    placeholder="Re-enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? 'Hide confirmation password'
                        : 'Show confirmation password'
                    }
                    aria-pressed={showConfirmPassword}
                    className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center text-zinc-500 hover:text-zinc-900"
                  >
                    {showConfirmPassword ? (
                      <EyeOff aria-hidden="true" className="size-4" />
                    ) : (
                      <Eye aria-hidden="true" className="size-4" />
                    )}
                  </button>
                </span>
              </label>

              {(password.length > 0 || confirmPassword.length > 0) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-zinc-200/80 bg-[#F1F2EB] px-3 py-2 text-[11px] text-zinc-600">
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      hasMinPassword ? 'font-medium text-[#004700]' : ''
                    }`}
                  >
                    <CheckCircle2
                      aria-hidden="true"
                      className={`size-3.5 ${hasMinPassword ? 'text-[#004700]' : 'text-zinc-400'}`}
                    />
                    8+ characters
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 ${
                      passwordsMatch ? 'font-medium text-[#004700]' : ''
                    }`}
                  >
                    <CheckCircle2
                      aria-hidden="true"
                      className={`size-3.5 ${passwordsMatch ? 'text-[#004700]' : 'text-zinc-400'}`}
                    />
                    Passwords match
                  </span>
                </div>
              )}

              <label className="flex items-start gap-2.5 text-[11px] leading-relaxed text-zinc-600">
                <input
                  type="checkbox"
                  name="acceptTerms"
                  checked={acceptTerms}
                  onChange={(event) => {
                    setAcceptTerms(event.target.checked);
                    if (errorMessage) setErrorMessage('');
                  }}
                  required
                  className="mt-0.5 size-4 shrink-0 accent-[#004700]"
                />
                <span>
                  I agree to the{' '}
                  <Link
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#004700] underline underline-offset-2"
                  >
                    Terms of Service
                  </Link>{' '}
                  (including community UGC rules) and{' '}
                  <Link
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#004700] underline underline-offset-2"
                  >
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>

              <p className="text-[11px] leading-relaxed text-zinc-500">
                {hidePricingCopy
                  ? 'New accounts start with a 7-day free trial across Farmer, Veterinarian, and Agro-Vet workspaces.'
                  : 'New accounts start with a 7-day free trial across all three dashboards (then KSh 100/month for 1 workspace + KSh 50 per additional workspace, KSh 200/month for all 3).'}
              </p>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-sm border-l-2 border-[#C2410C] bg-[#FFF4EE] p-3 text-xs leading-relaxed text-zinc-800"
                >
                  <AlertCircle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-[#C2410C]"
                  />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || !isConfigured}
                className="relative flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#E49B0F] px-4 text-sm font-bold text-zinc-950 transition-all hover:bg-[#F3C96A] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004700] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                <span>{isSubmitting ? 'Creating account & sending link...' : 'Create account'}</span>
                <ArrowRight aria-hidden="true" className="absolute right-4 size-4" />
              </button>

              {!isConfigured && (
                <p className="text-xs leading-relaxed text-zinc-500">
                  Account creation is temporarily unavailable while authentication settings finish
                  updating.
                </p>
              )}
            </form>

            <p className="mt-5 text-center text-sm text-zinc-600">
              Already have an account?{' '}
              <Link
                href="/login"
                onClick={onClose}
                className="font-bold text-[#004700] underline decoration-[#004700]/30 underline-offset-4 hover:decoration-[#004700]"
              >
                Log in
              </Link>
            </p>
          </section>
        ) : (
          <section className="relative p-5 pb-7 pt-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-[#EAF1E6] text-[#004700] ring-4 ring-[#EAF1E6]/60">
                  <MailCheck aria-hidden="true" className="size-6" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#004700]">
                    Step 2 of 2 · Verification sent
                  </p>
                  <h2
                    id={titleId}
                    className="mt-0.5 text-xl font-bold leading-snug text-zinc-950 sm:text-2xl"
                  >
                    Check your inbox{submittedFirstName ? `, ${submittedFirstName}` : ''}.
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close verification notice"
                className="flex size-10 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004700]"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>

            <div className="mt-4 rounded-md border border-[#004700]/20 bg-[#EAF1E6]/70 p-3.5">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#004700]">
                <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0" />
                Verification link dispatched
              </div>
              <p id={descriptionId} className="mt-1.5 text-sm leading-relaxed text-zinc-700">
                We sent a confirmation link to{' '}
                <strong className="break-all font-semibold text-zinc-950">{submittedEmail}</strong>.
                Click that link to confirm your account and unlock your welcome setup screen.
              </p>
            </div>

            <div className="mt-4 rounded-md border border-zinc-200 bg-white p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                What happens next
              </p>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-zinc-700">
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#063D2D] font-mono text-[11px] font-bold text-white">
                    1
                  </span>
                  <span>
                    Open the email from <strong>OleraiRanchly</strong> (check{' '}
                    <strong>Spam</strong> or <strong>Promotions</strong> if it takes more than a
                    minute).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#063D2D] font-mono text-[11px] font-bold text-white">
                    2
                  </span>
                  <span>Tap the verification link inside the message to confirm your address.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#E49B0F] font-mono text-[11px] font-bold text-zinc-950">
                    3
                  </span>
                  <span>
                    You will be guided straight to your confirmation screen with next steps and your{' '}
                    <strong>7-day free trial</strong> ready across all three workspaces.
                  </span>
                </li>
              </ol>
            </div>

            {resendStatus && (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 flex items-start gap-2.5 rounded-sm border-l-2 border-[#004700] bg-[#EAF1E6] p-3 text-xs leading-relaxed text-zinc-800"
              >
                <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#004700]" />
                <span>{resendStatus}</span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-sm border-l-2 border-[#C2410C] bg-[#FFF4EE] p-3 text-xs leading-relaxed text-zinc-800"
              >
                <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#C2410C]" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              {inboxShortcut && (
                <a
                  href={inboxShortcut.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-12 w-full items-center justify-between rounded-md bg-[#063D2D] px-4 text-sm font-bold text-white transition-colors hover:bg-[#004700]"
                >
                  <span>{inboxShortcut.label}</span>
                  <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
                </a>
              )}

              <button
                type="button"
                disabled={isResending || cooldown > 0}
                onClick={() => void handleResendVerification()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-900 transition-colors hover:border-[#004700] hover:text-[#004700] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`size-4 ${isResending ? 'animate-spin' : ''}`}
                />
                {isResending
                  ? 'Sending fresh link...'
                  : cooldown > 0
                    ? `Resend verification email in ${cooldown}s`
                    : 'Resend verification email'}
              </button>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-sm bg-[#F1F2EB] p-3 text-[11px] leading-relaxed text-zinc-600">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#004700]" />
              <span>
                For the smoothest sign-in, open the verification link on the same phone or browser
                where you created your account.
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 text-xs">
              <button
                type="button"
                onClick={() => {
                  setStep('form');
                  setErrorMessage('');
                  setResendStatus('');
                  window.setTimeout(() => emailInputRef.current?.focus(), 20);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-zinc-600 transition-colors hover:text-[#004700]"
              >
                <ArrowLeft aria-hidden="true" className="size-3.5" />
                Wrong email? Edit
              </button>

              <Link
                href="/login"
                onClick={onClose}
                className="inline-flex min-h-9 items-center font-bold text-[#004700] underline decoration-[#004700]/35 underline-offset-4 hover:decoration-[#004700]"
              >
                Already verified? Log in
              </Link>
            </div>
          </section>
        )}
      </div>
    </div>,
    document.body,
  );
}

export default function StartFreeTrigger({
  children,
  className,
  id,
  hidePricingCopy = false,
}: StartFreeTriggerProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
        className={className}
      >
        {children}
      </Button>
      {isOpen && (
        <SignupDialog onClose={() => setIsOpen(false)} hidePricingCopy={hidePricingCopy} />
      )}
    </>
  );
}
