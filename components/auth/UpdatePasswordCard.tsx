'use client';

import { type FormEvent, useId, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
} from 'lucide-react';
import { navigateWithSessionReload } from '@/lib/authNavigation';
import { createClient } from '@/lib/supabase/client';

export default function UpdatePasswordCard() {
  const passwordId = useId();
  const confirmationId = useId();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  const hasMinLength = password.length >= 8;
  const passwordsMatch = confirmation.length > 0 && password === confirmation;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!hasMinLength) {
      setMessage('Use at least 8 characters for your new password.');
      return;
    }

    if (password !== confirmation) {
      setMessage('Your passwords do not match. Please check and try again.');
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setMessage('Authentication setup is required before you can update your password.');
      return;
    }

    setIsSubmitting(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        const lower = error.message?.toLowerCase() ?? '';
        if (lower.includes('different from the old')) {
          setMessage('Please choose a new password that is different from your previous one.');
        } else {
          setMessage(
            'We could not update your password. Your reset link may have expired — request a new link from the login page.',
          );
        }
        return;
      }

      // Invalidate the current session for security after a password change,
      // then send the user to the login page so they can sign in with their
      // new credentials. The login page shows a success banner confirming
      // the password was updated.
      await supabase.auth.signOut({ scope: 'local' });
      navigateWithSessionReload('/login?authError=password_updated');
    } catch {
      setMessage('We could not reach the password service. Check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="w-full max-w-md rounded-md border border-zinc-200 bg-[#FCFBF7] p-5 shadow-[0_20px_70px_rgba(6,61,45,0.08)] sm:p-8">
      <p className="mb-2 text-[10px] font-bold tracking-[0.18em] text-[#004700]">
        ACCOUNT SECURITY / 03
      </p>
      <h1 className="text-2xl font-bold leading-tight text-zinc-950 sm:text-3xl">
        Choose a new password.
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-zinc-600">
        Create a strong password with at least 8 characters, then confirm it below.
      </p>

      <form className="mt-6 space-y-4 sm:space-y-5" onSubmit={handleSubmit} noValidate>
        <label className="block text-xs font-semibold text-zinc-800" htmlFor={passwordId}>
          New password
          <span className="relative mt-1.5 block">
            <LockKeyhole
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
            />
            <input
              id={passwordId}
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
                if (message) setMessage('');
              }}
              required
              className="h-12 w-full rounded-sm border border-zinc-300 bg-white pl-10 pr-12 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
              placeholder="At least 8 characters"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide new password' : 'Show new password'}
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-sm text-zinc-500 hover:text-zinc-900"
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" className="size-4" />
              ) : (
                <Eye aria-hidden="true" className="size-4" />
              )}
            </button>
          </span>
        </label>

        <label className="block text-xs font-semibold text-zinc-800" htmlFor={confirmationId}>
          Confirm new password
          <span className="relative mt-1.5 block">
            <LockKeyhole
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
            />
            <input
              id={confirmationId}
              name="confirmPassword"
              type={showConfirmation ? 'text' : 'password'}
              autoComplete="new-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              minLength={8}
              value={confirmation}
              onChange={(event) => {
                setConfirmation(event.target.value);
                if (message) setMessage('');
              }}
              required
              className="h-12 w-full rounded-sm border border-zinc-300 bg-white pl-10 pr-12 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm"
              placeholder="Re-enter your new password"
            />
            <button
              type="button"
              onClick={() => setShowConfirmation((prev) => !prev)}
              aria-label={showConfirmation ? 'Hide confirmation password' : 'Show confirmation password'}
              aria-pressed={showConfirmation}
              className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-sm text-zinc-500 hover:text-zinc-900"
            >
              {showConfirmation ? (
                <EyeOff aria-hidden="true" className="size-4" />
              ) : (
                <Eye aria-hidden="true" className="size-4" />
              )}
            </button>
          </span>
        </label>

        <ul className="space-y-1.5 rounded-sm border border-zinc-200/80 bg-[#F1F2EB] p-3 text-xs text-zinc-600">
          <li className={`flex items-center gap-2 ${hasMinLength ? 'font-medium text-[#004700]' : ''}`}>
            <CheckCircle2
              aria-hidden="true"
              className={`size-3.5 shrink-0 ${hasMinLength ? 'text-[#004700]' : 'text-zinc-400'}`}
            />
            At least 8 characters
          </li>
          <li className={`flex items-center gap-2 ${passwordsMatch ? 'font-medium text-[#004700]' : ''}`}>
            <CheckCircle2
              aria-hidden="true"
              className={`size-3.5 shrink-0 ${passwordsMatch ? 'text-[#004700]' : 'text-zinc-400'}`}
            />
            Both passwords match
          </li>
        </ul>

        {message && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-sm border-l-2 border-[#C2410C] bg-[#FFF4EE] p-3 text-xs leading-relaxed text-zinc-800"
          >
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#C2410C]" />
            <span>{message}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex h-12 w-full items-center justify-between rounded-sm bg-[#063D2D] px-4 text-sm font-bold text-white transition-colors hover:bg-[#004700] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E49B0F] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{isSubmitting ? 'Updating password...' : 'Update password'}</span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
        </button>
      </form>
    </section>
  );
}
