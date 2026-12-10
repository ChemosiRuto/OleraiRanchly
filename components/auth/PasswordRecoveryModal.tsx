'use client';

import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

type PasswordRecoveryModalProps = {
  initialEmail?: string;
  onClose: () => void;
  onEmailChange?: (email: string) => void;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESEND_COOLDOWN_SECONDS = 60;

export default function PasswordRecoveryModal({
  initialEmail = '',
  onClose,
  onEmailChange,
}: PasswordRecoveryModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const emailInputId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sendingRef = useRef(false);

  const [email, setEmail] = useState(() => initialEmail.trim().toLowerCase());
  const [step, setStep] = useState<'request' | 'sent'>('request');
  const [sentEmail, setSentEmail] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [cooldown, setCooldown] = useState(0);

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

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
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

  const sendRecoveryLink = async (targetEmail: string, isResend = false) => {
    if (sendingRef.current) return;
    const normalized = targetEmail.trim().toLowerCase();
    if (!normalized) {
      setErrorMessage('Enter the email address associated with your Olerai Ranchly account.');
      inputRef.current?.focus();
      return;
    }

    if (!EMAIL_PATTERN.test(normalized)) {
      setErrorMessage('Enter a valid email address (for example, you@example.com).');
      inputRef.current?.focus();
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setErrorMessage(
        'Password recovery is temporarily unavailable while authentication settings finish updating.',
      );
      return;
    }

    sendingRef.current = true;
    setIsSending(true);
    setErrorMessage('');
    setStatusNote('');

    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent('/account/update-password')}`;
      const result = await Promise.race([
        supabase.auth.resetPasswordForEmail(normalized, { redirectTo }),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error('timeout')), 15000),
        ),
      ]);
      const { error } = result;

      if (error) {
        const lower = error.message?.toLowerCase() ?? '';
        if (error.status === 429 || lower.includes('rate limit') || lower.includes('too many')) {
          setErrorMessage(
            'Too many reset requests for now. Please wait a minute before requesting another link.',
          );
        } else if (lower.includes('redirect') || lower.includes('url')) {
          setErrorMessage(
            'Password recovery redirect settings need attention. Please contact support or try again shortly.',
          );
        } else {
          setErrorMessage('We could not send a recovery link right now. Please try again shortly.');
        }
        return;
      }

      onEmailChange?.(normalized);
      setSentEmail(normalized);
      setStep('sent');
      setCooldown(RESEND_COOLDOWN_SECONDS);
      if (isResend) {
        setStatusNote('A fresh recovery link has been sent. Please use the most recent email.');
      }
    } catch (err) {
      const isTimeout = err instanceof Error && err.message === 'timeout';
      setErrorMessage(
        isTimeout
          ? 'Request timed out on a slow connection. Check your mobile data or Wi-Fi and try again.'
          : 'We could not reach the recovery service. Check your internet connection and try again.',
      );
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendRecoveryLink(email, false);
  };

  if (typeof document === 'undefined') return null;

  const isConfigured = Boolean(getSupabasePublicConfig());

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-[#031A14]/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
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
        className="relative max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto rounded-t-2xl border border-zinc-200 bg-[#FCFBF7] shadow-[0_28px_90px_rgba(0,0,0,0.42)] outline-none sm:rounded-lg"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-11 rounded-full bg-zinc-300 sm:hidden" aria-hidden="true" />

        <div className="p-5 pb-7 pt-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                className={`flex size-11 shrink-0 items-center justify-center rounded-md ${
                  step === 'sent'
                    ? 'bg-[#EAF1E6] text-[#004700]'
                    : 'bg-[#FFF1D0] text-[#805500]'
                }`}
              >
                {step === 'sent' ? (
                  <MailCheck aria-hidden="true" className="size-5" />
                ) : (
                  <KeyRound aria-hidden="true" className="size-5" />
                )}
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#004700]">
                  Account recovery
                </p>
                <h2 id={titleId} className="mt-0.5 text-xl font-bold leading-snug text-zinc-950 sm:text-2xl">
                  {step === 'sent' ? 'Check your email' : 'Reset your password'}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close password recovery dialog"
              className="flex size-10 shrink-0 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004700]"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>

          {step === 'request' ? (
            <>
              <p id={descriptionId} className="mt-3 text-sm leading-relaxed text-zinc-600">
                Enter the email address associated with your Olerai Ranchly account and we will send
                you a secure link to choose a new password.
              </p>

              <form className="mt-5 space-y-4" onSubmit={handleSubmit} noValidate>
                <label className="block text-xs font-semibold text-zinc-800" htmlFor={emailInputId}>
                  Account email address
                  <span className="relative mt-1.5 block">
                    <Mail
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
                    />
                    <input
                      ref={inputRef}
                      id={emailInputId}
                      name="recoveryEmail"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="send"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        if (errorMessage) setErrorMessage('');
                      }}
                      placeholder="you@example.com"
                      required
                      className="h-12 w-full rounded-sm border border-zinc-300 bg-white pl-10 pr-3 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
                    />
                  </span>
                </label>

                {errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-sm border-l-2 border-[#C2410C] bg-[#FFF4EE] p-3 text-xs leading-relaxed text-zinc-800"
                  >
                    <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#C2410C]" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSending || !isConfigured}
                  className="flex h-12 w-full items-center justify-between rounded-lg bg-[#063D2D] px-4 text-sm font-bold text-white transition-all hover:bg-[#004700] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E49B0F] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <span className="inline-flex items-center gap-2">
                    {isSending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                    {isSending ? 'Sending recovery link...' : 'Send recovery link'}
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                </button>
              </form>

              <div className="mt-4 flex items-start gap-2.5 rounded-sm border border-zinc-200/80 bg-[#F1F2EB] p-3 text-xs leading-relaxed text-zinc-600">
                <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#004700]" />
                <span>
                  For your privacy, we will send instructions if an account matches that email. Reset
                  links expire automatically and work once.
                </span>
              </div>

              <div className="mt-5 flex justify-center border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-zinc-600 transition-colors hover:text-[#004700]"
                >
                  <ArrowLeft aria-hidden="true" className="size-3.5" />
                  Back to sign in
                </button>
              </div>
            </>
          ) : (
            <>
              <p id={descriptionId} className="mt-3 text-sm leading-relaxed text-zinc-600">
                If an Olerai Ranchly account exists for{' '}
                <strong className="break-all font-semibold text-zinc-950">{sentEmail}</strong>, a
                secure password reset link is on its way.
              </p>

              <ol className="mt-4 space-y-2.5 rounded-sm border border-zinc-200 bg-white p-4 text-xs leading-relaxed text-zinc-700">
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#EAF1E6] font-mono text-[11px] font-bold text-[#004700]">
                    1
                  </span>
                  <span>
                    Open your inbox (and check Spam or Promotions if it does not arrive within 2
                    minutes).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#EAF1E6] font-mono text-[11px] font-bold text-[#004700]">
                    2
                  </span>
                  <span>Tap the one-time reset link to verify your account securely.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#EAF1E6] font-mono text-[11px] font-bold text-[#004700]">
                    3
                  </span>
                  <span>Choose a new password and continue straight into your workspaces.</span>
                </li>
              </ol>

              {statusNote && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-4 flex items-start gap-2.5 rounded-sm border-l-2 border-[#004700] bg-[#EAF1E6] p-3 text-xs leading-relaxed text-zinc-800"
                >
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#004700]" />
                  <span>{statusNote}</span>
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
                <button
                  type="button"
                  disabled={isSending || cooldown > 0}
                  onClick={() => void sendRecoveryLink(sentEmail, true)}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-sm border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-900 transition-colors hover:border-[#004700] hover:text-[#004700] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RefreshCw aria-hidden="true" className={`size-4 ${isSending ? 'animate-spin' : ''}`} />
                  {isSending
                    ? 'Resending link...'
                    : cooldown > 0
                      ? `Resend link in ${cooldown}s`
                      : 'Resend recovery link'}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-12 w-full items-center justify-between rounded-sm bg-[#063D2D] px-4 text-sm font-bold text-white transition-colors hover:bg-[#004700]"
                >
                  <span>Return to sign in</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </button>
              </div>

              <div className="mt-4 flex justify-center border-t border-zinc-200 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setErrorMessage('');
                    setStatusNote('');
                    window.setTimeout(() => inputRef.current?.focus(), 20);
                  }}
                  className="min-h-10 text-xs font-semibold text-[#004700] underline decoration-[#004700]/35 underline-offset-4 hover:decoration-[#004700]"
                >
                  Wrong email? Try a different address
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
