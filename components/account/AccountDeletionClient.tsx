'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';

export default function AccountDeletionClient({
  signedInEmail,
  isAndroidApp = false,
}: {
  signedInEmail: string | null;
  isAndroidApp?: boolean;
}) {
  const router = useRouter();
  const [confirmEmail, setConfirmEmail] = useState('');
  const [reason, setReason] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [doneMessage, setDoneMessage] = useState('');

  const handleDelete = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!signedInEmail) return;

    if (confirmEmail.trim().toLowerCase() !== signedInEmail.toLowerCase()) {
      setError('Please enter your exact account email address to confirm permanent deletion.');
      return;
    }
    if (!understood) {
      setError('Please confirm that you understand this deletion is permanent.');
      return;
    }

    setBusy(true);
    setError('');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          confirmEmail: confirmEmail.trim(),
          reason: reason.trim(),
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string; error?: string }
        | null;
      if (!response.ok || !payload?.ok) {
        setError(payload?.error || 'Could not complete deletion. Please try again.');
        setBusy(false);
        return;
      }

      // Clear local browser/device workspace caches and flush native cookies
      try {
        window.localStorage.clear();
      } catch {
        // Ignore storage restrictions
      }
      try {
        (window as Window & { OleraiNative?: { flushCookies?: () => void } }).OleraiNative?.flushCookies?.();
      } catch {
        // Ignore native bridge unavailability
      }

      setDoneMessage(
        payload.message || 'Your OleraiRanchly account and associated data have been deleted.',
      );
      router.refresh();
    } catch {
      setError('Network error while deleting your account. Please try again.');
    } finally {
      window.clearTimeout(timeoutId);
      setBusy(false);
    }
  };

  if (doneMessage) {
    return (
      <div className="rounded-xl border border-[#34D399]/35 bg-[#34D399]/10 p-5 text-sm text-[#E7EFEA]">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#34D399]" />
          <div>
            <h2 className="font-bold text-white">Account deletion processed</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#C4D0C9]">{doneMessage}</p>
            <Link
              href={isAndroidApp ? '/login?source=android-app' : '/'}
              className="mt-4 inline-flex min-h-10 items-center rounded-md bg-[#34D399] px-4 text-xs font-bold text-[#052E16] hover:bg-[#6EE7B7]"
            >
              {isAndroidApp ? 'Return to sign in' : 'Return to home page'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!signedInEmail) {
    return (
      <div className="rounded-xl border border-[#24372D] bg-[#111D18] p-5">
        <h2 className="text-base font-bold text-white">Sign in to delete your account immediately</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#9AA9A0]">
          To protect your records from unauthorized deletion, verify your identity by signing in first. Once signed in,
          you will return straight to this page to permanently purge your account and associated workspace data.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/login?next=/account-deletion"
            className="inline-flex min-h-10 items-center justify-center rounded-md bg-[#FB7185] px-4 text-xs font-bold text-[#1F070C] hover:bg-[#FDA4AF]"
          >
            Sign in to delete account
          </Link>
          <a
            href="mailto:privacy@olerairanchly.co.ke?subject=Account%20Deletion%20Request"
            className="inline-flex min-h-10 items-center justify-center rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:border-[#34D399] hover:text-white"
          >
            Email deletion request instead
          </a>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleDelete} className="space-y-4 rounded-xl border border-[#FB7185]/35 bg-[#1A1114] p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[#FB7185]" />
        <div>
          <h2 className="text-base font-bold text-white">Permanently delete your account</h2>
          <p className="mt-1 text-xs leading-relaxed text-[#FDA4AF]">
            Signed in as <strong className="text-white">{signedInEmail}</strong>. This action permanently removes your
            herd records, milk &amp; medicine logs, vet patient records, bookings, agro-vet shop records,
            marketplace listings, community posts, and uploaded photos.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-md border border-[#FB7185]/40 bg-[#FB7185]/15 p-3 text-xs text-[#FECDD3]">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="confirm-delete-email" className="block text-xs font-semibold text-[#E7EFEA]">
          Type your email address ({signedInEmail}) to confirm *
        </label>
        <input
          id="confirm-delete-email"
          type="email"
          required
          value={confirmEmail}
          onChange={(e) => setConfirmEmail(e.target.value)}
          placeholder={signedInEmail}
          className="mt-1.5 h-10 w-full rounded-md border border-[#3F232A] bg-[#0F0A0C] px-3 text-sm text-white outline-none focus:border-[#FB7185]"
        />
      </div>

      <div>
        <label htmlFor="delete-reason" className="block text-xs font-semibold text-[#C4D0C9]">
          Reason for leaving (optional)
        </label>
        <textarea
          id="delete-reason"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Optional feedback to help us improve OleraiRanchly…"
          className="mt-1.5 w-full rounded-md border border-[#3F232A] bg-[#0F0A0C] px-3 py-2 text-sm text-white outline-none focus:border-[#FB7185]"
        />
      </div>

      <label className="flex items-start gap-2.5 text-xs text-[#D4DED8]">
        <input
          type="checkbox"
          checked={understood}
          onChange={(e) => setUnderstood(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-[#FB7185]"
        />
        <span>
          {isAndroidApp
            ? 'I understand that deleting my account is permanent and cannot be undone.'
            : 'I understand that deleting my account is permanent and cannot be undone. Any active web-managed membership should also be cancelled separately.'}
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <Link
          href="/portal"
          className="inline-flex min-h-10 items-center justify-center rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:text-white"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-[#FB7185] px-4 text-xs font-bold text-[#1F070C] hover:bg-[#FDA4AF] disabled:opacity-60"
        >
          <Trash2 className="size-4" />
          {busy ? 'Deleting account & data…' : 'Permanently delete account'}
        </button>
      </div>
    </form>
  );
}
