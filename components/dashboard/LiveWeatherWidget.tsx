'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Compass,
  Droplets,
  LocateFixed,
  MapPin,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import type { UseGpsWeatherState } from '@/hooks/useGpsWeather';
import type { WeatherIconKey } from '@/lib/weather';

type WeatherTheme = 'farmer' | 'vet' | 'agro';

type LiveWeatherWidgetProps = {
  weather: UseGpsWeatherState;
  theme?: WeatherTheme;
  variant?: 'pill' | 'header' | 'card';
  onSaveAreaToProfile?: (areaLabel: string) => void;
  savedProfileLocation?: string;
};

export function WeatherConditionIcon({
  icon,
  className = 'size-5',
}: {
  icon: WeatherIconKey;
  className?: string;
}) {
  switch (icon) {
    case 'sun':
      return <Sun aria-hidden="true" className={className} />;
    case 'moon':
      return <Moon aria-hidden="true" className={className} />;
    case 'partly-cloudy-night':
      return <CloudMoon aria-hidden="true" className={className} />;
    case 'cloudy':
      return <Cloud aria-hidden="true" className={className} />;
    case 'fog':
      return <CloudFog aria-hidden="true" className={className} />;
    case 'drizzle':
      return <CloudDrizzle aria-hidden="true" className={className} />;
    case 'rain':
    case 'heavy-rain':
      return <CloudRain aria-hidden="true" className={className} />;
    case 'storm':
      return <CloudLightning aria-hidden="true" className={className} />;
    case 'partly-cloudy':
    default:
      return <CloudSun aria-hidden="true" className={className} />;
  }
}

function getThemeClasses(theme: WeatherTheme) {
  if (theme === 'vet') {
    return {
      pillBg:
        'border-[#22D3EE]/25 bg-gradient-to-r from-[#062E40] via-[#062738] to-[#083347] hover:border-[#22D3EE]/50 shadow-[0_8px_24px_rgba(34,211,238,0.08)]',
      iconBox: 'border-[#22D3EE]/25 bg-[#22D3EE]/12 text-[#67E8F9]',
      accentText: 'text-[#67E8F9]',
      primaryText: 'text-[#F0F7FA]',
      mutedText: 'text-[#93B3C3]',
      headerBg: 'border-[#1C3A4A] bg-[#062E40] text-[#93B3C3] hover:border-[#22D3EE]/40',
      modalBg: 'border-[#1C3A4A] bg-[#041F2C] text-[#F0F7FA]',
      cardBg: 'border-[#183847] bg-[#062B3C]',
      heroGradient: 'from-[#06364A] via-[#072B3C] to-[#041D29]',
    };
  }
  if (theme === 'agro') {
    return {
      pillBg:
        'border-[#F59E0B]/25 bg-gradient-to-r from-[#1A211C] via-[#151D19] to-[#1D241C] hover:border-[#F59E0B]/50 shadow-[0_8px_24px_rgba(245,158,11,0.08)]',
      iconBox: 'border-[#F59E0B]/25 bg-[#F59E0B]/12 text-[#FCD34D]',
      accentText: 'text-[#FCD34D]',
      primaryText: 'text-[#F4F7F5]',
      mutedText: 'text-[#9FB0A5]',
      headerBg: 'border-[#2A3930] bg-[#141D18] text-[#9FB0A5] hover:border-[#F59E0B]/40',
      modalBg: 'border-[#26382E] bg-[#0B1410] text-[#F0F5F2]',
      cardBg: 'border-[#1E3127] bg-[#111D18]',
      heroGradient: 'from-[#163628] via-[#0E241B] to-[#0A1712]',
    };
  }
  return {
    pillBg:
      'border-[#22D3EE]/25 bg-gradient-to-r from-[#0F2924] via-[#111D18] to-[#102129] hover:border-[#34D399]/50 shadow-[0_8px_24px_rgba(34,211,238,0.08)]',
    iconBox: 'border-[#22D3EE]/25 bg-[#22D3EE]/12 text-[#67E8F9]',
    accentText: 'text-[#67E8F9]',
    primaryText: 'text-[#F0F5F2]',
    mutedText: 'text-[#9AA9A0]',
    headerBg: 'border-[#24372D] bg-[#111D18] text-[#AAB7AF] hover:border-[#34D399]/40',
    modalBg: 'border-[#22382D] bg-[#0B1612] text-[#F0F5F2]',
    cardBg: 'border-[#1E3329] bg-[#101F19]',
    heroGradient: 'from-[#0A4533] via-[#0C2B22] to-[#091914]',
  };
}

function WeatherDetailsModal({
  weather,
  theme,
  onClose,
  onSaveAreaToProfile,
  savedProfileLocation,
}: {
  weather: UseGpsWeatherState;
  theme: WeatherTheme;
  onClose: () => void;
  onSaveAreaToProfile?: (areaLabel: string) => void;
  savedProfileLocation?: string;
}) {
  const styles = getThemeClasses(theme);
  const { data, isRefreshing, permissionDenied, errorMessage, refreshGps } = weather;
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  const canSaveLocation =
    Boolean(onSaveAreaToProfile && data?.location.displayLabel) &&
    (savedProfileLocation ?? '').trim().toLowerCase() !==
      (data?.location.displayLabel ?? '').trim().toLowerCase();

  const updatedClock = data?.fetchedAt
    ? new Date(data.fetchedAt).toLocaleTimeString('en-KE', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Live GPS farm weather details"
        className={`relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border shadow-[0_28px_80px_rgba(0,0,0,0.55)] sm:rounded-2xl ${styles.modalBg}`}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-white/20 sm:hidden" />

        <div className={`relative border-b border-white/10 bg-gradient-to-br p-5 pb-5 ${styles.heroGradient}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-[0.12em] uppercase ${
                    data?.location.source === 'gps'
                      ? 'bg-[#34D399]/20 text-[#6EE7B7]'
                      : 'bg-[#E49B0F]/20 text-[#F3C96A]'
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full ${
                      data?.location.source === 'gps' ? 'animate-pulse bg-[#34D399]' : 'bg-[#E49B0F]'
                    }`}
                  />
                  {data?.location.source === 'gps' ? 'Live GPS Position' : 'Approximate Area'}
                </span>
                {updatedClock && (
                  <span className="text-[10px] font-medium text-emerald-100/65">
                    Updated {updatedClock}
                  </span>
                )}
              </div>

              <h2 className="mt-2 truncate text-xl font-bold text-white sm:text-2xl">
                {data ? data.location.areaName : 'Detecting your location…'}
              </h2>
              {data && (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-emerald-100/80">
                  <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-[#F3C96A]" />
                  <span>
                    {[data.location.subArea, data.location.county, data.location.country]
                      .filter(Boolean)
                      .join(' · ') || data.location.displayLabel}
                  </span>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close weather details"
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/20 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>

          {data ? (
            <div className="mt-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-[#67E8F9] shadow-inner">
                  <WeatherConditionIcon icon={data.current.icon} className="size-8" />
                </span>
                <div>
                  <p className="text-4xl font-black leading-none tracking-tight text-white">
                    {data.current.tempC}
                    <span className="text-xl font-bold text-[#67E8F9]">°C</span>
                  </p>
                  <p className="mt-1 text-sm font-semibold text-emerald-50">
                    {data.current.condition}
                  </p>
                </div>
              </div>
              <div className="text-right text-xs text-emerald-100/80">
                <p className="font-semibold text-white">Feels like {data.current.feelsLikeC}°C</p>
                <p className="mt-0.5">
                  Low {data.current.todayMinC}° · High {data.current.todayMaxC}°
                </p>
                <p className="mt-1 font-mono text-[10px] text-emerald-200/70">
                  {data.location.coordinatesLabel}
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4 text-xs text-emerald-100/85">
              {errorMessage || 'Acquiring GPS coordinates for live local weather…'}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={refreshGps}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#E49B0F] px-3 py-1.5 text-xs font-bold text-[#071913] transition-all hover:bg-[#F3C96A] disabled:opacity-60"
            >
              {isRefreshing ? (
                <RefreshCw aria-hidden="true" className="size-3.5 animate-spin" />
              ) : (
                <LocateFixed aria-hidden="true" className="size-3.5" />
              )}
              <span>{isRefreshing ? 'Locating GPS…' : 'Refresh GPS Position'}</span>
            </button>

            {canSaveLocation && data && (
              <button
                type="button"
                onClick={() => {
                  onSaveAreaToProfile?.(data.location.displayLabel);
                  setSavedNotice(true);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
              >
                <Compass aria-hidden="true" className="size-3.5 text-[#6EE7B7]" />
                <span>{savedNotice ? 'Saved to farm profile' : 'Set as farm location'}</span>
              </button>
            )}
          </div>

          {permissionDenied && (
            <p className="mt-2.5 rounded-lg border border-[#E49B0F]/35 bg-[#E49B0F]/15 px-3 py-2 text-[11px] leading-relaxed text-[#FDE68A]">
              GPS location access is currently blocked. Allow location access in your phone or browser settings, then tap <strong>Refresh GPS Position</strong> for pinpoint farm coordinates.
            </p>
          )}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {data && (
            <>
              {/* Live Farm Conditions Grid */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className={`rounded-xl border p-3 ${styles.cardBg}`}>
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#67E8F9]">
                    <Droplets aria-hidden="true" className="size-3.5" /> Rain
                  </p>
                  <p className="mt-1.5 text-lg font-black text-white">{data.current.rainChance}%</p>
                  <p className="text-[10px] text-white/60">
                    {data.current.precipitationMm > 0
                      ? `${data.current.precipitationMm} mm now`
                      : 'Dry right now'}
                  </p>
                </div>

                <div className={`rounded-xl border p-3 ${styles.cardBg}`}>
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                    <Thermometer aria-hidden="true" className="size-3.5" /> Humidity
                  </p>
                  <p className="mt-1.5 text-lg font-black text-white">{data.current.humidity}%</p>
                  <p className="text-[10px] text-white/60">THI {data.advisory.thi}</p>
                </div>

                <div className={`rounded-xl border p-3 ${styles.cardBg}`}>
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#F3C96A]">
                    <Wind aria-hidden="true" className="size-3.5" /> Wind
                  </p>
                  <p className="mt-1.5 text-lg font-black text-white">
                    {data.current.windKmh}
                    <span className="ml-0.5 text-xs font-semibold text-white/65">km/h</span>
                  </p>
                  <p className="text-[10px] text-white/60">
                    {data.current.windKmh >= 22 ? 'Breezy drift' : 'Calm for spraying'}
                  </p>
                </div>

                <div className={`rounded-xl border p-3 ${styles.cardBg}`}>
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#FBBF24]">
                    <Sun aria-hidden="true" className="size-3.5" /> Sun &amp; UV
                  </p>
                  <p className="mt-1.5 text-lg font-black text-white">UV {data.current.uvIndexMax}</p>
                  <p className="flex items-center gap-1.5 text-[10px] text-white/60">
                    <Sunrise aria-hidden="true" className="size-3" /> {data.current.sunrise}
                    <Sunset aria-hidden="true" className="size-3" /> {data.current.sunset}
                  </p>
                </div>
              </div>

              {/* AgriTech Livestock & Field Advisory */}
              <div className={`rounded-xl border p-3.5 ${styles.cardBg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#6EE7B7]">
                    <Sprout aria-hidden="true" className="size-3.5" /> Herd &amp; Field Advisory
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      data.advisory.heatStressLevel === 'alert'
                        ? 'bg-[#FB7185]/20 text-[#FDA4AF]'
                        : data.advisory.heatStressLevel === 'watch'
                          ? 'bg-[#E49B0F]/20 text-[#FCD34D]'
                          : 'bg-[#34D399]/20 text-[#6EE7B7]'
                    }`}
                  >
                    {data.advisory.heatStressLabel} · THI {data.advisory.thi}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-white/90">
                  {data.advisory.herdAdvice}
                </p>
                <p className="mt-2 border-t border-white/10 pt-2 text-xs leading-relaxed text-white/75">
                  <strong className="text-[#F3C96A]">Field &amp; spraying:</strong>{' '}
                  {data.advisory.fieldAdvice}
                </p>
              </div>

              {/* Next Hours Horizontal Strip */}
              {data.hourly.length > 0 && (
                <div>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-white/60">
                    Next hours
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {data.hourly.map((point) => (
                      <div
                        key={point.timeIso}
                        className={`flex min-w-[66px] shrink-0 flex-col items-center rounded-xl border px-2 py-2.5 text-center ${styles.cardBg}`}
                      >
                        <span className="text-[10px] font-bold text-white/75">
                          {point.hourLabel}
                        </span>
                        <WeatherConditionIcon
                          icon={point.icon}
                          className="my-1.5 size-4 text-[#67E8F9]"
                        />
                        <span className="text-xs font-black text-white">{point.tempC}°</span>
                        <span className="mt-0.5 text-[9px] font-semibold text-[#67E8F9]">
                          {point.rainChance}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4-Day Local Outlook */}
              {data.daily.length > 0 && (
                <div>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-white/60">
                    Local outlook ({data.location.areaName})
                  </p>
                  <div className={`divide-y divide-white/10 rounded-xl border ${styles.cardBg}`}>
                    {data.daily.map((day) => (
                      <div
                        key={day.dateIso}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <WeatherConditionIcon
                            icon={day.icon}
                            className="size-4 shrink-0 text-[#67E8F9]"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-white">{day.dayLabel}</p>
                            <p className="truncate text-[10px] text-white/60">{day.condition}</p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#67E8F9]">
                            <Droplets aria-hidden="true" className="size-3" /> {day.rainChance}%
                          </span>
                          <span className="w-16 text-right font-mono text-xs font-bold text-white">
                            {day.minC}° / {day.maxC}°
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* GPS Area Details Footnote */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[10px] text-white/60">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck aria-hidden="true" className="size-3.5 text-[#34D399]" />
                  GPS coordinates stay on your device for local weather only
                </span>
                {data.location.accuracyMeters && (
                  <span className="font-mono">±{data.location.accuracyMeters}m</span>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function LiveWeatherWidget({
  weather,
  theme = 'farmer',
  variant = 'pill',
  onSaveAreaToProfile,
  savedProfileLocation,
}: LiveWeatherWidgetProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const styles = getThemeClasses(theme);
  const { data, status, isRefreshing, refreshGps } = weather;

  if (variant === 'header') {
    return (
      <>
        <button
          type="button"
          onClick={() => {
            if (!data && status !== 'locating') {
              refreshGps();
            } else {
              setDetailsOpen(true);
            }
          }}
          className={`hidden items-center gap-2 rounded-md border px-3 py-2 text-[10px] transition-colors sm:flex ${styles.headerBg}`}
          title={
            data
              ? `${data.location.displayLabel} (${data.location.coordinatesLabel}) — Click for live forecast`
              : 'Detect GPS weather'
          }
        >
          {data ? (
            <>
              <WeatherConditionIcon
                icon={data.current.icon}
                className={`size-4 shrink-0 ${styles.accentText}`}
              />
              <span className="max-w-[180px] truncate">
                <strong className={styles.primaryText}>{data.current.tempC}°C</strong> ·{' '}
                {data.location.shortLabel}
              </span>
            </>
          ) : (
            <>
              <LocateFixed
                className={`size-3.5 shrink-0 ${styles.accentText} ${isRefreshing ? 'animate-spin' : ''}`}
              />
              <span>{status === 'locating' ? 'Locating GPS…' : 'Enable GPS weather'}</span>
            </>
          )}
        </button>

        {detailsOpen && (
          <WeatherDetailsModal
            weather={weather}
            theme={theme}
            onClose={() => setDetailsOpen(false)}
            onSaveAreaToProfile={onSaveAreaToProfile}
            savedProfileLocation={savedProfileLocation}
          />
        )}
      </>
    );
  }

  if (variant === 'card') {
    const areaMetaParts = data
      ? [data.location.subArea, data.location.county, data.location.country].filter(Boolean)
      : [];

    return (
      <>
        <section
          aria-label="Live GPS farm weather and area details"
          className="mb-5 overflow-hidden rounded-2xl border border-[#22D3EE]/25 bg-gradient-to-br from-[#0E2F26] via-[#101F1A] to-[#0E222A] p-3.5 shadow-[0_14px_36px_rgba(6,61,45,0.22)] sm:mb-6 sm:p-4"
        >
          {data ? (
            <>
              {/* Top row: Area Name Details + Live GPS Badge + Refresh */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] ${
                        data.location.source === 'gps'
                          ? 'bg-[#34D399]/18 text-[#6EE7B7]'
                          : 'bg-[#E49B0F]/18 text-[#F3C96A]'
                      }`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${
                          data.location.source === 'gps'
                            ? 'animate-pulse bg-[#34D399]'
                            : 'bg-[#E49B0F]'
                        }`}
                      />
                      {data.location.source === 'gps' ? 'Live GPS' : 'Approx. Area'}
                    </span>
                    <span className="truncate font-mono text-[10px] text-[#8DA99D]">
                      {data.location.coordinatesLabel}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <MapPin
                      aria-hidden="true"
                      className="size-3.5 shrink-0 translate-y-0.5 text-[#F3C96A]"
                    />
                    <h2 className="truncate text-sm font-bold text-[#F0F5F2] sm:text-base">
                      {data.location.areaName}
                    </h2>
                  </div>
                  {areaMetaParts.length > 0 && (
                    <p className="mt-0.5 truncate pl-5 text-[11px] text-[#9BB2A7]">
                      {areaMetaParts.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isRefreshing}
                    onClick={refreshGps}
                    aria-label="Refresh GPS location and weather"
                    title="Refresh GPS position"
                    className="flex size-8 items-center justify-center rounded-lg border border-white/12 bg-white/[0.06] text-[#67E8F9] transition-colors hover:border-[#34D399]/45 hover:bg-white/10 disabled:opacity-50"
                  >
                    {isRefreshing ? (
                      <RefreshCw aria-hidden="true" className="size-3.5 animate-spin" />
                    ) : (
                      <LocateFixed aria-hidden="true" className="size-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailsOpen(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-2.5 text-[11px] font-bold text-[#67E8F9] transition-colors hover:bg-[#22D3EE]/20"
                  >
                    <span>Forecast</span>
                    <ChevronRight aria-hidden="true" className="size-3.5" />
                  </button>
                </div>
              </div>

              {/* Middle row: Current Temp + Condition + Key Live Metrics */}
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setDetailsOpen(true)}
                  className="flex items-center gap-3 text-left"
                >
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-[#22D3EE]/25 bg-[#22D3EE]/12 text-[#67E8F9]">
                    <WeatherConditionIcon icon={data.current.icon} className="size-6" />
                  </span>
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-black leading-none tracking-tight text-white sm:text-3xl">
                        {data.current.tempC}
                        <span className="text-base font-bold text-[#67E8F9]">°C</span>
                      </span>
                      <span className="text-xs font-semibold text-[#E7EFEA]">
                        {data.current.condition}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#9AA9A0]">
                      Feels {data.current.feelsLikeC}° · Low {data.current.todayMinC}° · High{' '}
                      {data.current.todayMaxC}°
                    </p>
                  </div>
                </button>

                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  <div className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5 text-center">
                    <p className="flex items-center justify-center gap-1 text-[9px] font-bold uppercase text-[#67E8F9]">
                      <Droplets aria-hidden="true" className="size-3" /> Rain
                    </p>
                    <p className="mt-0.5 text-xs font-black text-white">
                      {data.current.rainChance}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5 text-center">
                    <p className="flex items-center justify-center gap-1 text-[9px] font-bold uppercase text-[#6EE7B7]">
                      <Thermometer aria-hidden="true" className="size-3" /> Humid
                    </p>
                    <p className="mt-0.5 text-xs font-black text-white">
                      {data.current.humidity}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5 text-center">
                    <p className="flex items-center justify-center gap-1 text-[9px] font-bold uppercase text-[#F3C96A]">
                      <Wind aria-hidden="true" className="size-3" /> Wind
                    </p>
                    <p className="mt-0.5 text-xs font-black text-white">
                      {data.current.windKmh}
                      <span className="text-[9px] font-semibold text-white/65">km/h</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Bottom strip: Actionable Livestock & Spraying Advisory */}
              <button
                type="button"
                onClick={() => setDetailsOpen(true)}
                className="mt-3 flex w-full items-center justify-between gap-2.5 rounded-xl border border-[#34D399]/20 bg-[#34D399]/[0.07] px-3 py-2 text-left transition-colors hover:border-[#34D399]/40"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-[#6EE7B7]">
                    <Sprout aria-hidden="true" className="size-3.5 shrink-0" />
                    <span>
                      {data.advisory.heatStressLabel} (THI {data.advisory.thi})
                    </span>
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#D4E3DC]">
                    {data.advisory.fieldAdvice}
                  </p>
                </div>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-[#6EE7B7]" />
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#22D3EE]/25 bg-[#22D3EE]/12 text-[#67E8F9]">
                  <LocateFixed
                    aria-hidden="true"
                    className={`size-5 ${status === 'locating' || isRefreshing ? 'animate-spin' : ''}`}
                  />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#67E8F9]">
                    {status === 'locating' ? 'Detecting your GPS location…' : 'Live GPS Farm Weather'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#D4E3DC]">
                    {status === 'locating'
                      ? 'Reading your GPS coordinates and local area forecast'
                      : weather.errorMessage || 'Allow GPS location access to show weather and area details for your farm.'}
                  </p>
                </div>
              </div>
              {status !== 'locating' && (
                <button
                  type="button"
                  onClick={refreshGps}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#E49B0F] px-3 py-1.5 text-xs font-bold text-[#071913] transition-colors hover:bg-[#F3C96A]"
                >
                  <LocateFixed aria-hidden="true" className="size-3.5" />
                  <span>Detect GPS Location</span>
                </button>
              )}
            </div>
          )}
        </section>

        {detailsOpen && (
          <WeatherDetailsModal
            weather={weather}
            theme={theme}
            onClose={() => setDetailsOpen(false)}
            onSaveAreaToProfile={onSaveAreaToProfile}
            savedProfileLocation={savedProfileLocation}
          />
        )}
      </>
    );
  }

  // Primary Interactive Overview Pill (mobile + desktop)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!data && status !== 'locating') {
            refreshGps();
          } else {
            setDetailsOpen(true);
          }
        }}
        aria-label={
          data
            ? `Live weather for ${data.location.displayLabel}: ${data.current.tempC} degrees Celsius, ${data.current.condition}. Tap for area details and livestock advisory.`
            : 'Detect your GPS location for live local farm weather'
        }
        className={`group flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all sm:min-h-14 sm:px-3 sm:py-2 ${styles.pillBg}`}
      >
        <span
          className={`flex size-8 shrink-0 items-center justify-center rounded-lg border sm:size-9 ${styles.iconBox}`}
        >
          {data ? (
            <WeatherConditionIcon icon={data.current.icon} className="size-4 sm:size-5" />
          ) : (
            <LocateFixed
              aria-hidden="true"
              className={`size-4 sm:size-5 ${isRefreshing || status === 'locating' ? 'animate-spin' : ''}`}
            />
          )}
        </span>

        {data ? (
          <>
            <div className="min-w-0 flex-1">
              <p className={`flex items-center gap-1.5 truncate text-[9px] font-bold tracking-[0.06em] uppercase ${styles.accentText}`}>
                <span
                  className={`size-1.5 shrink-0 rounded-full ${
                    data.location.source === 'gps' ? 'bg-[#34D399]' : 'bg-[#E49B0F]'
                  }`}
                />
                <span className="truncate">{data.location.shortLabel}</span>
                <span className="hidden shrink-0 text-[8px] font-semibold opacity-75 sm:inline">
                  · {data.location.source === 'gps' ? 'LIVE GPS' : 'AREA'}
                </span>
              </p>
              <p className={`truncate text-[10px] font-semibold sm:text-[11px] ${styles.primaryText}`}>
                {data.current.condition}
                {data.current.rainChance >= 20 && (
                  <span className={`ml-1.5 font-normal ${styles.mutedText}`}>
                    · {data.current.rainChance}% rain
                  </span>
                )}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1 text-right">
              <div>
                <p className={`text-sm font-black leading-none tracking-tight sm:text-base ${styles.primaryText}`}>
                  {data.current.tempC}
                  <span className={`text-xs font-bold ${styles.accentText}`}>°C</span>
                </p>
                <p className={`mt-0.5 hidden text-[8px] font-semibold sm:block ${styles.mutedText}`}>
                  L {data.current.todayMinC}° · H {data.current.todayMaxC}°
                </p>
              </div>
              <ChevronRight
                aria-hidden="true"
                className={`size-3.5 transition-transform group-hover:translate-x-0.5 ${styles.mutedText}`}
              />
            </div>
          </>
        ) : (
          <div className="min-w-0 flex-1">
            <p className={`truncate text-[9px] font-bold tracking-[0.08em] uppercase ${styles.accentText}`}>
              {status === 'locating' ? 'DETECTING GPS LOCATION…' : 'GPS WEATHER READY'}
            </p>
            <p className={`truncate text-[10px] font-semibold sm:text-[11px] ${styles.primaryText}`}>
              {status === 'locating'
                ? 'Fetching live local forecast'
                : 'Tap to enable your area forecast'}
            </p>
          </div>
        )}
      </button>

      {detailsOpen && (
        <WeatherDetailsModal
          weather={weather}
          theme={theme}
          onClose={() => setDetailsOpen(false)}
          onSaveAreaToProfile={onSaveAreaToProfile}
          savedProfileLocation={savedProfileLocation}
        />
      )}
    </>
  );
}
