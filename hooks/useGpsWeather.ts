'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveWeatherPayload } from '@/lib/weather';

const WEATHER_CACHE_KEY = 'olerai_gps_weather_v1';
const CACHE_TTL_MS = 15 * 60 * 1000;

export type GpsWeatherStatus = 'locating' | 'ready' | 'needs-permission' | 'error';

export type UseGpsWeatherState = {
  data: LiveWeatherPayload | null;
  status: GpsWeatherStatus;
  isRefreshing: boolean;
  permissionDenied: boolean;
  errorMessage: string;
  refreshGps: () => void;
};

type CachedWeatherEntry = {
  savedAt: number;
  payload: LiveWeatherPayload;
};

function readCachedWeather(): LiveWeatherPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedWeatherEntry;
    if (!parsed?.payload?.location || !parsed?.payload?.current) return null;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS * 4) return null;
    return parsed.payload;
  } catch {
    return null;
  }
}

function writeCachedWeather(payload: LiveWeatherPayload): void {
  if (typeof window === 'undefined') return;
  try {
    const entry: CachedWeatherEntry = { savedAt: Date.now(), payload };
    window.localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage quota errors
  }
}

function isCacheFresh(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as CachedWeatherEntry;
    return (
      parsed?.payload?.location?.source === 'gps' &&
      Date.now() - parsed.savedAt < CACHE_TTL_MS
    );
  } catch {
    return false;
  }
}

async function fetchWeatherByQuery(
  query: string,
  signal?: AbortSignal,
): Promise<{ ok: true; data: LiveWeatherPayload } | { ok: false; code: string; error: string }> {
  const res = await fetch(`/api/weather?${query}`, {
    method: 'GET',
    cache: 'no-store',
    signal,
  });
  const json = (await res.json().catch(() => null)) as
    | { ok?: boolean; data?: LiveWeatherPayload; code?: string; error?: string }
    | null;

  if (res.ok && json?.ok && json.data) {
    return { ok: true, data: json.data };
  }
  return {
    ok: false,
    code: json?.code ?? 'fetch_error',
    error: json?.error ?? 'Could not load live weather right now.',
  };
}

export function useGpsWeather(): UseGpsWeatherState {
  const [data, setData] = useState<LiveWeatherPayload | null>(null);
  const [status, setStatus] = useState<GpsWeatherStatus>('locating');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const hasDataRef = useRef(false);

  const loadByIpFallback = useCallback(async (deniedByUser: boolean) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await fetchWeatherByQuery('fallback=ip', controller.signal);
      if (!mountedRef.current) return;

      if (result.ok) {
        hasDataRef.current = true;
        setData(result.data);
        writeCachedWeather(result.data);
        setStatus('ready');
        setPermissionDenied(deniedByUser);
        setErrorMessage(
          deniedByUser
            ? 'GPS permission is off — showing approximate area weather. Allow GPS for pinpoint farm coordinates.'
            : '',
        );
      } else if (!hasDataRef.current) {
        setStatus('needs-permission');
        setPermissionDenied(deniedByUser);
        setErrorMessage(
          deniedByUser
            ? 'Location permission is blocked. Enable GPS in your browser or phone settings to see local farm weather.'
            : 'Tap to detect your GPS location for live local weather.',
        );
      }
    } catch {
      if (!mountedRef.current) return;
      if (!hasDataRef.current) {
        setStatus('error');
        setErrorMessage('Could not reach the weather service. Check your connection and tap to retry.');
      }
    } finally {
      if (mountedRef.current) setIsRefreshing(false);
    }
  }, []);

  const fetchForCoordinates = useCallback(
    async (latitude: number, longitude: number, accuracy?: number) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const params = new URLSearchParams({
        lat: latitude.toFixed(5),
        lon: longitude.toFixed(5),
      });
      if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0) {
        params.set('accuracy', String(Math.round(accuracy)));
      }

      try {
        const result = await fetchWeatherByQuery(params.toString(), controller.signal);
        if (!mountedRef.current) return;

        if (result.ok) {
          hasDataRef.current = true;
          setData(result.data);
          writeCachedWeather(result.data);
          setStatus('ready');
          setPermissionDenied(false);
          setErrorMessage('');
        } else if (!hasDataRef.current) {
          setStatus('error');
          setErrorMessage(result.error);
        }
      } catch {
        if (!mountedRef.current) return;
        if (!hasDataRef.current) {
          setStatus('error');
          setErrorMessage('Could not load weather for your GPS position. Tap to retry.');
        }
      } finally {
        if (mountedRef.current) setIsRefreshing(false);
      }
    },
    [],
  );

  const requestGpsLocation = useCallback(
    (highAccuracy: boolean) => {
      if (typeof window === 'undefined') return;

      setIsRefreshing(true);
      if (!hasDataRef.current) {
        setStatus('locating');
      }
      setErrorMessage('');

      if (!('geolocation' in navigator)) {
        void loadByIpFallback(false);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (!mountedRef.current) return;
          void fetchForCoordinates(
            position.coords.latitude,
            position.coords.longitude,
            position.coords.accuracy,
          );
        },
        (geoError) => {
          if (!mountedRef.current) return;
          const isDenied = geoError.code === geoError.PERMISSION_DENIED;
          if (highAccuracy && !isDenied) {
            // Fall back to faster network/cell location if high-accuracy GPS timed out indoors
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                if (!mountedRef.current) return;
                void fetchForCoordinates(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
              },
              () => {
                if (!mountedRef.current) return;
                void loadByIpFallback(false);
              },
              { enableHighAccuracy: false, timeout: 7000, maximumAge: 300000 },
            );
            return;
          }
          void loadByIpFallback(isDenied);
        },
        {
          enableHighAccuracy: highAccuracy,
          timeout: highAccuracy ? 12000 : 8000,
          maximumAge: highAccuracy ? 0 : 300000,
        },
      );
    },
    [fetchForCoordinates, loadByIpFallback],
  );

  useEffect(() => {
    mountedRef.current = true;
    const cached = readCachedWeather();
    const timer = window.setTimeout(() => {
      if (!mountedRef.current) return;
      if (cached) {
        hasDataRef.current = true;
        setData(cached);
        setStatus('ready');
      }
      if (!isCacheFresh()) {
        requestGpsLocation(false);
      }
    }, 0);

    return () => {
      mountedRef.current = false;
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [requestGpsLocation]);

  const refreshGps = useCallback(() => {
    requestGpsLocation(true);
  }, [requestGpsLocation]);

  return {
    data,
    status,
    isRefreshing,
    permissionDenied,
    errorMessage,
    refreshGps,
  };
}
