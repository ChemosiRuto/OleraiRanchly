'use client';

import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import BrandLogo from '@/components/brand/BrandLogo';
import { navigateWithSessionReload } from '@/lib/authNavigation';
import { createClient } from '@/lib/supabase/client';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

type StartFreeTriggerProps = {
  children: ReactNode;
  className?: string;
  id?: string;
  hidePricingCopy?: boolean;
};

function SignupDialog({ onClose, hidePricingCopy = false }: { onClose: () => void; hidePricingCopy?: boolean }) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    const dialog = dialogRef.current;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    dialog?.querySelector<HTMLElement>('#signup-first-name')?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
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
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [onClose]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const firstName = String(formData.get('firstName') ?? '').trim();
    const lastName = String(formData.get('lastName') ?? '').trim();
    if (!firstName || !lastName) {
      setMessage('Please enter both your first name and last name.');
      return;
    }

    if (formData.get('password') !== formData.get('confirmPassword')) {
      setMessage('Your passwords do not match. Please check and try again.');
      return;
    }

    if (formData.get('acceptTerms') !== 'on') {
      setMessage('Please agree to the Terms of Service and Privacy Policy to create an account.');
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setMessage('Authentication setup is required before you can create an account.');
      return;
    }

    const email = String(formData.get('email') ?? '').trim().toLowerCase();
    const password = String(formData.get('password') ?? '');
    const fullName = `${firstName} ${lastName}`;
    setIsSubmitting(true);
    setMessage('');

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/portal#workspaces')}`,
          data: {
            first_name: firstName,
            last_name: lastName,
            full_name: fullName,
          },
        },
      });

      if (error) {
        setMessage(error.status === 429
          ? 'Too many sign-up attempts. Wait a moment, then try again.'
          : 'We could not create your account with those details. Check your email and try again.');
        return;
      }

      if (data.session) {
        navigateWithSessionReload('/portal#workspaces');
        return;
      }

      setMessage('If this email can receive a confirmation, a link is on its way. Open it to activate your account and continue.');
    } catch {
      setMessage('We could not reach the sign-up service. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isConfigured = Boolean(getSupabasePublicConfig());

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-[#031A14]/75 p-4 py-6 backdrop-blur-sm sm:items-center sm:p-4"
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
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-lg border border-zinc-200 bg-[#FCFBF7] shadow-[0_28px_90px_rgba(0,0,0,0.38)] outline-none"
      >
        <section className="relative p-5 pt-6 sm:p-7">
          <div className="relative mb-5 flex items-center justify-center">
            <BrandLogo theme="light" size={52} stacked showTagline compact />
            <button type="button" onClick={onClose} aria-label="Close sign-up dialog" className="absolute right-0 top-0 flex size-9 items-center justify-center rounded-md border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004700]">
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <p className="mb-2 text-center text-[10px] font-bold tracking-[0.18em] text-[#004700]">NEW MEMBER / 01</p>
          <h2 id={titleId} className="text-center text-2xl font-bold leading-tight text-zinc-950">Start with a simple hello.</h2>
          <p id={descriptionId} className="mx-auto mt-2 max-w-sm text-center text-sm leading-relaxed text-zinc-600">Create your account details. You’ll choose your workspace after sign-up.</p>

          <form className="mt-5 space-y-3.5" onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-800" htmlFor="signup-first-name">
                First name
                <span className="relative mt-1.5 block">
                  <User aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                  <input id="signup-first-name" name="firstName" type="text" autoComplete="given-name" enterKeyHint="next" maxLength={80} required className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-3 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm" placeholder="First name" />
                </span>
              </label>

              <label className="block text-xs font-semibold text-zinc-800" htmlFor="signup-last-name">
                Last name
                <span className="relative mt-1.5 block">
                  <User aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                  <input id="signup-last-name" name="lastName" type="text" autoComplete="family-name" enterKeyHint="next" maxLength={80} required className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-3 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm" placeholder="Last name" />
                </span>
              </label>
            </div>

            <label className="block text-xs font-semibold text-zinc-800" htmlFor="signup-email">
              Email address
              <span className="relative mt-1.5 block">
                <Mail aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                <input id="signup-email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" required className="h-11 w-full rounded-lg border border-zinc-300 bg-white pl-10 pr-3 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm" placeholder="you@example.com" />
              </span>
            </label>

            <label className="block text-xs font-semibold text-zinc-800" htmlFor="signup-password">
              Create password
              <span className="relative mt-1.5 block">
                <LockKeyhole aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                <input id="signup-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" minLength={8} required className="h-11 w-full rounded-lg border border-zinc-300 bg-white px-10 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm" placeholder="At least 8 characters" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center text-zinc-500 hover:text-zinc-900">
                  {showPassword ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
                </button>
              </span>
            </label>

            <label className="block text-xs font-semibold text-zinc-800" htmlFor="signup-confirm-password">
              Confirm password
              <span className="relative mt-1.5 block">
                <LockKeyhole aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
                <input id="signup-confirm-password" name="confirmPassword" type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" minLength={8} required className="h-11 w-full rounded-lg border border-zinc-300 bg-white px-10 text-base font-normal text-zinc-950 outline-none transition focus:border-[#004700] focus:ring-2 focus:ring-[#004700]/15 sm:text-sm" placeholder="Re-enter your password" />
                <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center text-zinc-500 hover:text-zinc-900">
                  {showConfirmPassword ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
                </button>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-[11px] leading-relaxed text-zinc-600">
              <input
                type="checkbox"
                name="acceptTerms"
                required
                className="mt-0.5 size-4 shrink-0 accent-[#004700]"
              />
              <span>
                I agree to the{' '}
                <Link href="/terms" target="_blank" className="font-semibold text-[#004700] underline underline-offset-2">
                  Terms of Service
                </Link>{' '}
                (including community UGC rules) and{' '}
                <Link href="/privacy" target="_blank" className="font-semibold text-[#004700] underline underline-offset-2">
                  Privacy Policy
                </Link>.
              </span>
            </label>
            <p className="text-[11px] leading-relaxed text-zinc-500">
              {hidePricingCopy
                ? 'New accounts start with a 7-day free trial across Farmer, Veterinarian, and Agro-Vet workspaces.'
                : 'New accounts start with a 7-day free trial across all three dashboards (KSh 100/month afterward for all features, no additional charges).'}
            </p>
            <button type="submit" disabled={isSubmitting || !isConfigured} className="relative flex h-11 w-full items-center justify-center rounded-md bg-[#E49B0F] px-4 text-sm font-bold text-zinc-950 transition-colors hover:bg-[#F3C96A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004700] disabled:cursor-not-allowed disabled:opacity-50">
              {isSubmitting ? 'Creating account...' : 'Create account'} <ArrowRight aria-hidden="true" className="absolute right-4 size-4" />
            </button>
            {message && <p role="status" aria-live="polite" className="border-l-2 border-[#E49B0F] bg-[#FFF5D9] p-3 text-xs leading-relaxed text-zinc-700">{message}</p>}
            {!isConfigured && <p className="text-xs leading-relaxed text-zinc-500">Account creation is temporarily unavailable while authentication settings finish updating.</p>}
          </form>

          <p className="mt-5 text-center text-sm text-zinc-600">Already have an account? <Link href="/login" onClick={onClose} className="font-bold text-[#004700] underline decoration-[#004700]/30 underline-offset-4 hover:decoration-[#004700]">Log in</Link></p>
        </section>
      </div>
    </div>,
    document.body,
  );
}

export default function StartFreeTrigger({ children, className, id, hidePricingCopy = false }: StartFreeTriggerProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button id={id} type="button" aria-haspopup="dialog" aria-expanded={isOpen} onClick={() => setIsOpen(true)} className={className}>{children}</Button>
      {isOpen && <SignupDialog onClose={() => setIsOpen(false)} hidePricingCopy={hidePricingCopy} />}
    </>
  );
}
