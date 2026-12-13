'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * Shared localStorage-backed notification acknowledgment store for all 3 dashboards
 * (Farmer, Veterinarian, Agro-Vet).
 *
 * Once a user opens their notifications panel or taps an alert, every currently visible
 * alert ID is persisted as acknowledged so the red badge disappears immediately and stays
 * hidden across refreshes — while any brand-new alert ID lights up the badge again.
 */

const STORAGE_PREFIX = 'olerai_acked_notifications_v1:';
const EMPTY_ARRAY: readonly string[] = [];

const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; ids: readonly string[] }>();

function storageKey(scopeKey: string): string {
  return `${STORAGE_PREFIX}${scopeKey.trim().toLowerCase()}`;
}

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function getServerSnapshot(): readonly string[] {
  return EMPTY_ARRAY;
}

function getClientSnapshot(scopeKey: string): readonly string[] {
  if (typeof window === 'undefined') return EMPTY_ARRAY;
  const key = storageKey(scopeKey);
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    raw = null;
  }
  const existing = cache.get(key);
  if (existing && existing.raw === raw) {
    return existing.ids;
  }
  if (!raw) {
    cache.set(key, { raw: null, ids: EMPTY_ARRAY });
    return EMPTY_ARRAY;
  }
  try {
    const parsed = JSON.parse(raw);
    const ids = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(-300)
      : EMPTY_ARRAY;
    cache.set(key, { raw, ids });
    return ids;
  } catch {
    cache.set(key, { raw, ids: EMPTY_ARRAY });
    return EMPTY_ARRAY;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(STORAGE_PREFIX)) {
      cache.clear();
      emitChange();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function acknowledgeNotificationIds(scopeKey: string, ids: readonly string[]): void {
  if (typeof window === 'undefined' || ids.length === 0) return;
  const key = storageKey(scopeKey);
  const current = getClientSnapshot(scopeKey);
  const merged = Array.from(new Set([...current, ...ids])).slice(-300);
  if (merged.length === current.length) return;
  const serialized = JSON.stringify(merged);
  cache.set(key, { raw: serialized, ids: merged });
  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    // Ignore storage quota / private mode
  }
  emitChange();
}

export function useNotificationAck(scopeKey: string) {
  const getSnap = useCallback(() => getClientSnapshot(scopeKey), [scopeKey]);
  const ackedIds = useSyncExternalStore(subscribe, getSnap, getServerSnapshot);

  const acknowledge = useCallback(
    (ids: readonly string[]) => {
      acknowledgeNotificationIds(scopeKey, ids);
    },
    [scopeKey],
  );

  return { ackedIds, acknowledge };
}
