'use client';

import { type FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  Coins,
  MapPin,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  VET_BOOKING_SERVICE_TYPES,
  type PaidVeterinarianProfile,
  type VetAppointmentBookingDraft,
  type VetBookingSlot,
} from '@/lib/vetBookings';
import { getLocalIsoDate } from '@/lib/vetPatients';

type FarmerAnimalOption = {
  id: string;
  name: string;
  tag: string;
  species: string;
  breed: string;
};

type FarmerBookVetModalProps = {
  slot?: VetBookingSlot | null;
  vet?: PaidVeterinarianProfile | null;
  farmerEmail: string;
  animals: FarmerAnimalOption[];
  onClose: () => void;
  onConfirmBooking: (draft: VetAppointmentBookingDraft) => void;
};

export default function FarmerBookVetModal({
  slot,
  vet,
  farmerEmail,
  animals,
  onClose,
  onConfirmBooking,
}: FarmerBookVetModalProps) {
  const today = getLocalIsoDate();
  const targetVetEmail = slot?.vetEmail ?? vet?.vetEmail ?? '';
  const targetVetName = slot?.vetName ?? vet?.fullName ?? 'Veterinarian';
  const targetPractice = slot?.practiceName ?? vet?.practiceName ?? 'Veterinary Practice';
  const defaultCounty = slot?.location ?? vet?.county ?? '';
  const defaultFee = slot?.fee ?? vet?.consultationFee ?? 2500;

  const [owner, setOwner] = useState(
    farmerEmail ? farmerEmail.split('@')[0].replace(/[._-]+/g, ' ') : '',
  );
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState(defaultCounty);
  const [serviceType, setServiceType] = useState<string>(
    slot?.serviceType ?? VET_BOOKING_SERVICE_TYPES[0],
  );
  const [date, setDate] = useState(slot?.date ?? today);
  const [time, setTime] = useState(slot?.startTime ?? '09:30');
  const [selectedAnimalId, setSelectedAnimalId] = useState(animals[0]?.id ?? '__custom__');
  const [customPatient, setCustomPatient] = useState('');
  const [customAnimal, setCustomAnimal] = useState('Dairy cow');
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

    const chosenAnimal = animals.find((a) => a.id === selectedAnimalId);
    const patientName = chosenAnimal
      ? `${chosenAnimal.name}${chosenAnimal.tag ? ` (${chosenAnimal.tag})` : ''}`
      : customPatient.trim();
    const animalSummary = chosenAnimal
      ? `${chosenAnimal.species} · ${chosenAnimal.breed || 'Livestock'}`
      : customAnimal.trim() || 'Livestock';

    if (!owner.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!phone.trim()) {
      setError('Please enter your phone number so the vet can reach you.');
      return;
    }
    if (!patientName) {
      setError('Please select an animal or enter the animal / herd name.');
      return;
    }
    if (!date) {
      setError('Please choose a preferred appointment date.');
      return;
    }

    onConfirmBooking({
      slotId: slot?.id,
      vetEmail: targetVetEmail,
      vetName: targetVetName,
      farmerEmail,
      owner: owner.trim(),
      phone: phone.trim(),
      location: location.trim() || defaultCounty,
      patient: patientName,
      animal: animalSummary,
      date: slot ? slot.date : date,
      time: slot ? slot.startTime : time || '09:30',
      type: slot ? slot.serviceType : serviceType,
      fee: defaultFee,
      notes: notes.trim() || `Appointment request for ${targetVetName}.`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="farmer-book-vet-title"
    >
      <div className="absolute inset-0 flex items-center justify-center p-3 sm:p-5">
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#24372D] bg-[#111D18] shadow-2xl"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#24372D] bg-[#0B1511] px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#34D399]/35 bg-[#34D399]/10 text-[#6EE7B7]">
                <Stethoscope className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 id="farmer-book-vet-title" className="text-sm font-bold text-[#E7EFEA] sm:text-base">
                  Book veterinary appointment
                </h3>
                <p className="truncate text-[11px] text-[#9AA9A0]">
                  {targetVetName} · {targetPractice}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="shrink-0 rounded-md p-1.5 text-[#9AA9A0] hover:bg-white/5 hover:text-white"
            >
              <X className="size-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {/* Summary Banner */}
            <div className="rounded-xl border border-[#24372D] bg-[#0B1511] p-3.5 text-xs text-[#C4D0C9] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#E7EFEA]">
                  {slot ? slot.serviceType : vet?.specialty || 'Veterinary Consultation'}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-[#6EE7B7]">
                  <Coins className="size-3.5" /> KSh {defaultFee.toLocaleString('en-KE')}
                </span>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-[#9AA9A0]">
                {slot ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="size-3.5 text-[#34D399]" /> {slot.date}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5 text-[#34D399]" /> {slot.startTime} – {slot.endTime}
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5 text-[#34D399]" /> {vet?.availabilityHours || 'Flexible hours'}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5 text-[#34D399]" /> {defaultCounty || 'Local county'}
                </span>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-[#FB7185]/40 bg-[#FB7185]/10 px-3 py-2.5 text-xs font-medium text-[#FDA4AF]">
                <AlertTriangle className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!slot && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
                    Service type
                  </label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-2 text-xs text-white outline-none focus:border-[#34D399]"
                  >
                    {VET_BOOKING_SERVICE_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
                    Preferred date *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-2 text-xs text-white outline-none focus:border-[#34D399]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
                    Preferred time
                  </label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="mt-1 w-full rounded-md border border-[#24372D] bg-[#0B1511] px-2.5 py-2 text-xs text-white outline-none focus:border-[#34D399]"
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
                  Your name *
                </label>
                <input
                  type="text"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  placeholder="Farmer full name"
                  className="mt-1 w-full rounded-md border border-[#24372D] bg-[#0B1511] px-3 py-2 text-sm text-white outline-none focus:border-[#34D399]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
                  Phone number *
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+254 7XX XXX XXX"
                  className="mt-1 w-full rounded-md border border-[#24372D] bg-[#0B1511] px-3 py-2 text-sm text-white outline-none focus:border-[#34D399]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
                Farm location / County
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Bomet Central"
                className="mt-1 w-full rounded-md border border-[#24372D] bg-[#0B1511] px-3 py-2 text-sm text-white outline-none focus:border-[#34D399]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
                Animal / Herd needing care *
              </label>
              {animals.length > 0 && (
                <select
                  value={selectedAnimalId}
                  onChange={(e) => setSelectedAnimalId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#24372D] bg-[#0B1511] px-3 py-2 text-sm text-white outline-none focus:border-[#34D399]"
                >
                  {animals.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} {a.tag ? `(${a.tag})` : ''} — {a.species}
                    </option>
                  ))}
                  <option value="__custom__">Other animal / herd…</option>
                </select>
              )}

              {(animals.length === 0 || selectedAnimalId === '__custom__') && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={customPatient}
                    onChange={(e) => setCustomPatient(e.target.value)}
                    placeholder="e.g. Dairy Cow #14 or Goat Herd"
                    className="w-full rounded-md border border-[#24372D] bg-[#0B1511] px-3 py-2 text-sm text-white outline-none focus:border-[#34D399]"
                  />
                  <input
                    type="text"
                    value={customAnimal}
                    onChange={(e) => setCustomAnimal(e.target.value)}
                    placeholder="Species / Breed"
                    className="w-full rounded-md border border-[#24372D] bg-[#0B1511] px-3 py-2 text-sm text-white outline-none focus:border-[#34D399]"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-[0.12em] text-[#829189]">
                Symptoms / Reason for visit
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Describe symptoms, vaccination request, or directions to your farm…"
                className="mt-1 w-full rounded-md border border-[#24372D] bg-[#0B1511] px-3 py-2 text-sm text-white outline-none focus:border-[#34D399]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#24372D] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-10 rounded-md bg-[#34D399] px-5 text-xs font-bold text-[#052E16] hover:bg-[#6EE7B7]"
              >
                Submit booking request
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
