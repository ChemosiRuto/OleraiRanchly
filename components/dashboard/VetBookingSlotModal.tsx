'use client';

import { type FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  Coins,
  MapPin,
  Phone,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  VET_BOOKING_SERVICE_TYPES,
  type VetBookingSlotDraft,
} from '@/lib/vetBookings';
import { getLocalIsoDate } from '@/lib/vetPatients';

type VetBookingSlotModalProps = {
  vetEmail: string;
  defaultVetName?: string;
  defaultPracticeName?: string;
  defaultLocation?: string;
  defaultPhone?: string;
  onClose: () => void;
  onPublish: (draft: VetBookingSlotDraft) => void;
};

export default function VetBookingSlotModal({
  vetEmail,
  defaultVetName = 'Dr. Samuel Otieno',
  defaultPracticeName = 'Olerai Veterinary Practice',
  defaultLocation = 'Bomet County',
  defaultPhone = '+254 712 345 678',
  onClose,
  onPublish,
}: VetBookingSlotModalProps) {
  const today = getLocalIsoDate();
  const [vetName, setVetName] = useState(defaultVetName);
  const [practiceName, setPracticeName] = useState(defaultPracticeName);
  const [serviceType, setServiceType] = useState<string>(VET_BOOKING_SERVICE_TYPES[0]);
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:00');
  const [location, setLocation] = useState(defaultLocation);
  const [phone, setPhone] = useState(defaultPhone);
  const [fee, setFee] = useState('2500');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (!vetName.trim()) {
      setError('Please enter the veterinarian name.');
      return;
    }
    if (!date) {
      setError('Please select a date for this booking slot.');
      return;
    }
    if (!location.trim()) {
      setError('Please enter your county or service area.');
      return;
    }

    const parsedFee = Number(fee);
    const normalizedFee = Number.isFinite(parsedFee) && parsedFee >= 0 ? parsedFee : 0;

    onPublish({
      vetEmail,
      vetName: vetName.trim(),
      practiceName: practiceName.trim() || 'Veterinary Practice',
      serviceType,
      date,
      startTime: startTime || '09:00',
      endTime: endTime || '11:00',
      location: location.trim(),
      phone: phone.trim(),
      fee: normalizedFee,
      notes: notes.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-booking-slot-title"
    >
      <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-5">
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#1C3A4A] bg-[#062E40] shadow-2xl"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#1C3A4A] bg-[#042230] px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/40 bg-[#22D3EE]/15 text-[#22D3EE]">
                <CalendarDays className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 id="publish-booking-slot-title" className="text-sm font-bold text-[#F0F7FA] sm:text-base">
                  Publish booking slot
                </h3>
                <p className="text-[11px] text-[#93B3C3]">
                  Visible immediately to farmers under Vet &amp; advisory for appointment booking.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="shrink-0 rounded-md p-1.5 text-[#93B3C3] hover:bg-white/5 hover:text-white"
            >
              <X className="size-5" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-[#FB7185]/40 bg-[#FB7185]/10 px-3 py-2.5 text-xs font-medium text-[#FDA4AF]">
                <AlertTriangle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Veterinarian name *
                </label>
                <input
                  type="text"
                  value={vetName}
                  onChange={(e) => setVetName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Practice / Clinic name
                </label>
                <input
                  type="text"
                  value={practiceName}
                  onChange={(e) => setPracticeName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  <Stethoscope className="size-3 text-[#22D3EE]" /> Service type
                </label>
                <select
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="mt-1 w-full min-w-0 max-w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                >
                  {VET_BOOKING_SERVICE_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  <Coins className="size-3 text-[#22D3EE]" /> Consultation fee (KSh)
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm font-mono text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="min-w-0">
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  Available date *
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full min-w-0 max-w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div className="min-w-0">
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  <Clock className="size-3 text-[#22D3EE]" /> Start time
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1 w-full min-w-0 max-w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  End time
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="mt-1 w-full min-w-0 max-w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  <MapPin className="size-3 text-[#22D3EE]" /> Service area / County *
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Bomet, Kericho, Narok"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                  <Phone className="size-3 text-[#22D3EE]" /> Contact phone
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 7XX XXX XXX"
                  className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A95A3]">
                Preparation / Service notes for farmers
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Covers dairy cattle, goats, and calves within 30 km. Emergency mastitis & vaccination kit onboard."
                className="mt-1 w-full rounded-md border border-[#1C3A4A] bg-[#042230] px-3 py-2 text-sm text-white outline-none focus:border-[#22D3EE]"
              />
            </div>
            </div>

            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-[#1C3A4A] bg-[#042230] px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-5 sm:py-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 rounded-md border border-[#26536B] px-4 text-xs font-semibold text-[#B8CDD8] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-10 rounded-md bg-[#22D3EE] px-5 text-xs font-bold text-[#031A26] hover:bg-[#67E8F9]"
              >
                Publish booking slot
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
