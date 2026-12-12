'use client';

import { type FormEvent, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  Cloud,
  HardDrive,
  Milk,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import type { Animal } from '@/lib/animals';
import {
  type LedgerCloudSyncStatus,
  type LocalMilkEntry,
  MILK_BUYER_CHANNELS,
  MILKING_SLOT_META,
  MILKING_SLOTS,
  type MergedMilkRecord,
  type MilkBuyerChannel,
  type MilkingSlot,
  buildLocalMilkEntriesFromSessions,
  formatKsh,
  roundLitres,
  roundMoney,
} from '@/lib/farmerExpensesAndMilk';

type EntryMode = 'triple' | 'single';

type AddMilkDialogProps = {
  animals: Animal[];
  existingMilkRecords: MergedMilkRecord[];
  defaultAnimalId?: string;
  defaultPricePerLitreKsh: number;
  defaultBuyerChannel: MilkBuyerChannel;
  dateToday: string;
  syncStatus?: LedgerCloudSyncStatus;
  onClose: () => void;
  onSaved: (
    entries: LocalMilkEntry[],
    updatedDefaultPricing?: { pricePerLitreKsh: number; buyerChannel: MilkBuyerChannel },
  ) => Promise<void> | void;
};

export default function AddMilkDialog({
  animals,
  existingMilkRecords,
  defaultAnimalId,
  defaultPricePerLitreKsh,
  defaultBuyerChannel,
  dateToday,
  syncStatus = 'synced',
  onClose,
  onSaved,
}: AddMilkDialogProps) {
  const [mode, setMode] = useState<EntryMode>('triple');
  const [animalId, setAnimalId] = useState(defaultAnimalId ?? animals[0]?.id ?? '');
  const [recordedOn, setRecordedOn] = useState(dateToday);

  // 3x daily inputs
  const [morningLitres, setMorningLitres] = useState('');
  const [middayLitres, setMiddayLitres] = useState('');
  const [eveningLitres, setEveningLitres] = useState('');

  // Single-session inputs
  const [singleSession, setSingleSession] = useState<MilkingSlot>('Morning');
  const [singleLitres, setSingleLitres] = useState('');

  // Pricing & channel
  const [priceDraft, setPriceDraft] = useState(String(defaultPricePerLitreKsh));
  const [buyerChannel, setBuyerChannel] = useState<MilkBuyerChannel>(defaultBuyerChannel);
  const [saveAsDefaultRate, setSaveAsDefaultRate] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Show which of the 3 sessions are already logged for the selected animal + date
  const loggedSlotsForDay = useMemo(() => {
    const map: Record<MilkingSlot, number> = { Morning: 0, Midday: 0, Evening: 0 };
    if (!animalId || !recordedOn) return map;
    for (const rec of existingMilkRecords) {
      if (rec.animalId !== animalId || rec.recordedOn !== recordedOn) continue;
      if (rec.session === 'Morning' || rec.session === 'Midday' || rec.session === 'Evening') {
        map[rec.session] = roundLitres(map[rec.session] + rec.amountLitres);
      }
    }
    return map;
  }, [animalId, existingMilkRecords, recordedOn]);

  const parsedPrice = Number(priceDraft);
  const validPrice = Number.isFinite(parsedPrice) && parsedPrice >= 0 ? roundMoney(parsedPrice) : 0;

  const liveCalculation = useMemo(() => {
    if (mode === 'single') {
      const val = Number(singleLitres);
      const litres = Number.isFinite(val) && val > 0 ? roundLitres(val) : 0;
      return {
        sessions: litres > 0 ? [{ session: singleSession, amountLitres: litres }] : [],
        morning: singleSession === 'Morning' ? litres : 0,
        midday: singleSession === 'Midday' ? litres : 0,
        evening: singleSession === 'Evening' ? litres : 0,
        totalLitres: litres,
        totalValueKsh: roundMoney(litres * validPrice),
      };
    }

    const am = Number(morningLitres);
    const noon = Number(middayLitres);
    const pm = Number(eveningLitres);
    const cleanAm = Number.isFinite(am) && am > 0 ? roundLitres(am) : 0;
    const cleanNoon = Number.isFinite(noon) && noon > 0 ? roundLitres(noon) : 0;
    const cleanPm = Number.isFinite(pm) && pm > 0 ? roundLitres(pm) : 0;
    const sessions: { session: MilkingSlot; amountLitres: number }[] = [];
    if (cleanAm > 0) sessions.push({ session: 'Morning', amountLitres: cleanAm });
    if (cleanNoon > 0) sessions.push({ session: 'Midday', amountLitres: cleanNoon });
    if (cleanPm > 0) sessions.push({ session: 'Evening', amountLitres: cleanPm });
    const totalLitres = roundLitres(cleanAm + cleanNoon + cleanPm);
    return {
      sessions,
      morning: cleanAm,
      midday: cleanNoon,
      evening: cleanPm,
      totalLitres,
      totalValueKsh: roundMoney(totalLitres * validPrice),
    };
  }, [eveningLitres, middayLitres, mode, morningLitres, singleLitres, singleSession, validPrice]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setError('');

    if (!animalId) {
      setError('Choose which animal you are logging milk for.');
      return;
    }
    if (!recordedOn) {
      setError('Pick the date the milk was collected.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Enter a valid price per litre greater than KSh 0.');
      return;
    }

    // Reject negative inputs explicitly
    const rawNums =
      mode === 'single' ? [Number(singleLitres)] : [Number(morningLitres || 0), Number(middayLitres || 0), Number(eveningLitres || 0)];
    if (rawNums.some((n) => Number.isFinite(n) && n < 0)) {
      setError('Milk litres cannot be negative.');
      return;
    }

    if (liveCalculation.sessions.length === 0 || liveCalculation.totalLitres <= 0) {
      setError(
        mode === 'triple'
          ? 'Enter litres for at least one milking session (Morning, Midday, or Evening).'
          : 'Enter a milk amount greater than zero (litres).',
      );
      return;
    }

    const entries = buildLocalMilkEntriesFromSessions({
      animalId,
      recordedOn,
      sessions: liveCalculation.sessions,
      pricePerLitreKsh: validPrice,
      buyerChannel,
      notes: notes.trim() || null,
    });

    const shouldUpdateDefault =
      saveAsDefaultRate &&
      (validPrice !== defaultPricePerLitreKsh || buyerChannel !== defaultBuyerChannel);

    setSaving(true);
    try {
      await onSaved(
        entries,
        shouldUpdateDefault ? { pricePerLitreKsh: validPrice, buyerChannel } : undefined,
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We could not save this milk record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] grid place-items-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Add 3x daily milk record"
        className="my-auto max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#2A4033] bg-[#111D18] p-4 shadow-2xl sm:p-6"
      >
        {/* Header */}
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#22D3EE]/15 text-[#67E8F9] sm:size-11">
              <Milk className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[10px] font-bold tracking-[0.16em] text-[#22D3EE]">
                  3× DAILY MILK PRODUCTION
                </p>
                {syncStatus === 'synced' ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/30 bg-[#34D399]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#6EE7B7]">
                    <Cloud className="size-2.5" /> Supabase
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/25 bg-[#FBBF24]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#FDE68A]">
                    <HardDrive className="size-2.5" /> Offline queue
                  </span>
                )}
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-[#F0F5F2] sm:text-xl">
                Log milk &amp; auto-calculate earnings
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            type="button"
            aria-label="Close dialog"
            className="flex size-9 shrink-0 items-center justify-center rounded-md border border-[#2A4033] text-[#9AA9A0] hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg border border-[#24372D] bg-[#0B1511] p-1">
          <button
            type="button"
            onClick={() => setMode('triple')}
            className={`rounded-md px-3 py-2 text-xs font-bold transition-colors ${
              mode === 'triple'
                ? 'bg-[#22D3EE]/20 text-[#67E8F9]'
                : 'text-[#829189] hover:text-white'
            }`}
          >
            3× Daily Sheet (AM · Noon · PM)
          </button>
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`rounded-md px-3 py-2 text-xs font-bold transition-colors ${
              mode === 'single'
                ? 'bg-[#22D3EE]/20 text-[#67E8F9]'
                : 'text-[#829189] hover:text-white'
            }`}
          >
            Single Session Entry
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Animal & Date */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Animal
              <select
                value={animalId}
                onChange={(event) => setAnimalId(event.target.value)}
                required
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs font-medium text-[#E7EFEA] outline-none focus:border-[#22D3EE]"
              >
                <option value="">Choose an animal…</option>
                {animals.map((animal) => (
                  <option key={animal.id} value={animal.id}>
                    {animal.tagNumber} · {animal.name} ({animal.breed})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#C4D0C9]">
              Collection date
              <input
                type="date"
                required
                value={recordedOn}
                max={dateToday}
                onChange={(e) => setRecordedOn(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-xs text-[#E7EFEA] outline-none focus:border-[#22D3EE]"
              />
            </label>
          </div>

          {/* Existing 3-session status strip */}
          {animalId && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1F3429] bg-[#0B1511]/80 px-3 py-2 text-[10px]">
              <span className="font-bold uppercase tracking-wider text-[#829189]">
                Logged on {recordedOn}:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {MILKING_SLOTS.map((slot) => {
                  const val = loggedSlotsForDay[slot];
                  return (
                    <span
                      key={slot}
                      className={`rounded-full border px-2 py-0.5 font-bold ${
                        val > 0
                          ? MILKING_SLOT_META[slot].bgClass
                          : 'border-[#24372D] text-[#6B7A70]'
                      }`}
                    >
                      {slot}: {val > 0 ? `${val} L ✓` : '—'}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Litres Input Area */}
          {mode === 'triple' ? (
            <div>
              <p className="mb-2 text-xs font-semibold text-[#C4D0C9]">
                Enter litres for any or all 3 milking sessions
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  {
                    slot: 'Morning' as const,
                    value: morningLitres,
                    setter: setMorningLitres,
                    icon: Sunrise,
                    placeholder: 'e.g. 12',
                  },
                  {
                    slot: 'Midday' as const,
                    value: middayLitres,
                    setter: setMiddayLitres,
                    icon: Sun,
                    placeholder: 'e.g. 8.5',
                  },
                  {
                    slot: 'Evening' as const,
                    value: eveningLitres,
                    setter: setEveningLitres,
                    icon: Sunset,
                    placeholder: 'e.g. 10',
                  },
                ].map(({ slot, value, setter, icon: Icon, placeholder }) => {
                  const num = Number(value);
                  const subVal =
                    Number.isFinite(num) && num > 0 ? roundMoney(num * validPrice) : 0;
                  return (
                    <div
                      key={slot}
                      className="rounded-lg border border-[#24372D] bg-[#0B1511] p-2.5 focus-within:border-[#22D3EE]"
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon
                          className="size-3.5 shrink-0"
                          style={{ color: MILKING_SLOT_META[slot].color }}
                        />
                        <span className="text-[11px] font-bold text-[#E7EFEA]">{slot}</span>
                      </div>
                      <p className="mt-0.5 text-[9px] text-[#718178]">
                        {MILKING_SLOT_META[slot].timeHint}
                      </p>
                      <div className="mt-2 flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          step="0.1"
                          value={value}
                          onChange={(e) => setter(e.target.value)}
                          placeholder={placeholder}
                          aria-label={`${slot} milk litres`}
                          className="h-9 w-full rounded border border-[#2A4033] bg-[#111D18] px-2 text-sm font-extrabold text-white outline-none placeholder:text-[#4F6056] focus:border-[#22D3EE]"
                        />
                        <span className="text-[11px] font-bold text-[#829189]">L</span>
                      </div>
                      <p className="mt-1.5 truncate font-mono text-[10px] font-bold text-[#6EE7B7]">
                        {subVal > 0 ? formatKsh(subVal) : 'KSh 0'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <span className="text-xs font-semibold text-[#C4D0C9]">Milking session (3× daily)</span>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {MILKING_SLOTS.map((option) => {
                    const Icon =
                      option === 'Morning' ? Sunrise : option === 'Midday' ? Sun : Sunset;
                    const selected = singleSession === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setSingleSession(option)}
                        className={`flex min-h-10 flex-col items-center justify-center gap-0.5 rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                          selected
                            ? MILKING_SLOT_META[option].bgClass
                            : 'border-[#2A4033] bg-[#0B1511] text-[#9AA9A0] hover:text-white'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          <Icon className="size-3.5" /> {option}
                        </span>
                        <span className="text-[9px] font-normal opacity-80">
                          {MILKING_SLOT_META[option].timeHint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Amount collected (litres)
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={singleLitres}
                  onChange={(e) => setSingleLitres(e.target.value)}
                  placeholder="e.g. 14.5"
                  className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 text-sm font-bold text-[#E7EFEA] outline-none placeholder:text-[#596A60] focus:border-[#22D3EE]"
                />
              </label>
            </div>
          )}

          {/* Price per Litre & Buyer Channel */}
          <div className="rounded-lg border border-[#24372D] bg-[#0B1511]/90 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Price per litre (KSh / L)
                <div className="mt-1.5 flex items-center rounded-md border border-[#2A4033] bg-[#111D18] px-2.5 focus-within:border-[#34D399]">
                  <span className="text-xs font-bold text-[#829189]">KSh</span>
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    step="0.5"
                    required
                    value={priceDraft}
                    onChange={(e) => setPriceDraft(e.target.value)}
                    placeholder="55"
                    className="h-10 w-full bg-transparent px-2 text-sm font-extrabold text-[#6EE7B7] outline-none"
                  />
                  <span className="text-[11px] font-semibold text-[#829189]">/ L</span>
                </div>
              </label>

              <label className="block text-xs font-semibold text-[#C4D0C9]">
                Buyer / selling channel
                <select
                  value={buyerChannel}
                  onChange={(e) => {
                    const ch = e.target.value as MilkBuyerChannel;
                    setBuyerChannel(ch);
                  }}
                  className="mt-1.5 h-10 w-full rounded-md border border-[#2A4033] bg-[#111D18] px-3 text-xs font-semibold text-[#E7EFEA] outline-none focus:border-[#34D399]"
                >
                  {MILK_BUYER_CHANNELS.map((item) => (
                    <option key={item.channel} value={item.channel}>
                      {item.channel}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* 1-tap rate presets */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold text-[#718178]">Quick rates:</span>
              {MILK_BUYER_CHANNELS.slice(0, 4).map((preset) => (
                <button
                  key={preset.channel}
                  type="button"
                  onClick={() => {
                    setPriceDraft(String(preset.suggestedPriceKsh));
                    setBuyerChannel(preset.channel);
                  }}
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                    validPrice === preset.suggestedPriceKsh
                      ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#6EE7B7]'
                      : 'border-[#24372D] bg-[#111D18] text-[#9AA9A0] hover:text-white'
                  }`}
                >
                  {preset.shortLabel} · KSh {preset.suggestedPriceKsh}
                </button>
              ))}
            </div>

            <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 text-[11px] text-[#9AA9A0]">
              <input
                type="checkbox"
                checked={saveAsDefaultRate}
                onChange={(e) => setSaveAsDefaultRate(e.target.checked)}
                className="size-3.5 accent-[#34D399]"
              />
              Remember <strong className="text-[#E7EFEA]">{formatKsh(validPrice)}/L</strong> as my farm default milk price
            </label>
          </div>

          {/* Live Auto-Calculated Product Value Banner */}
          <div className="rounded-xl border border-[#34D399]/35 bg-gradient-to-r from-[#0F291F] via-[#112620] to-[#0E2428] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-[#34D399]/15 text-[#6EE7B7]">
                  <Calculator className="size-4" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6EE7B7]">
                    Auto-Calculated Milk Product
                  </p>
                  <p className="text-xs text-[#C4D0C9]">
                    <strong className="text-white">{liveCalculation.totalLitres} L</strong> ×{' '}
                    <strong className="text-white">{formatKsh(validPrice)}/L</strong>
                    {liveCalculation.sessions.length > 1
                      ? ` (${liveCalculation.sessions.length} sessions)`
                      : ''}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-mono text-lg font-black text-[#6EE7B7] sm:text-xl">
                  {formatKsh(liveCalculation.totalValueKsh)}
                </p>
              </div>
            </div>
          </div>

          {/* Notes */}
          <label className="block text-xs font-semibold text-[#C4D0C9]">
            Notes (optional)
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-[#2A4033] bg-[#0B1511] px-3 py-2 text-xs text-white outline-none placeholder:text-[#596A60] focus:border-[#22D3EE]"
              placeholder="e.g. switched to high-protein dairy meal; strong midday let-down"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-md border border-[#FB7185]/25 bg-[#FB7185]/[0.07] px-3 py-2 text-xs text-[#FDA4AF]"
            >
              <AlertTriangle className="size-3.5 shrink-0" /> {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#24372D] pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-10 rounded-md border border-[#2A4033] px-4 text-xs font-semibold text-[#C4D0C9] hover:border-zinc-500 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 items-center gap-2 rounded-md bg-[#22D3EE] px-4 text-xs font-extrabold text-[#07151A] transition-colors hover:bg-[#67E8F9] disabled:cursor-wait disabled:opacity-60"
            >
              {saving
                ? 'Saving to account…'
                : `Save ${
                    liveCalculation.totalLitres > 0
                      ? `${liveCalculation.totalLitres} L (${formatKsh(liveCalculation.totalValueKsh)})`
                      : 'milk record'
                  }`}{' '}
              <Check className="size-4" />
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
