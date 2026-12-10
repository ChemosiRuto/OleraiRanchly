'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Displays an instant (<16ms) gold progress bar along the top edge whenever a
 * user taps an internal navigation link, giving immediate tactile confirmation
 * on mobile 3G/4G networks before server routes finish streaming.
 */
export default function TopProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navigating, setNavigating] = useState(false);
  const safetyTimerRef = useRef<number | null>(null);
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const prevRouteRef = useRef(routeKey);

  useEffect(() => {
    if (prevRouteRef.current !== routeKey) {
      prevRouteRef.current = routeKey;
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
      const clearId = window.setTimeout(() => setNavigating(false), 0);
      return () => window.clearTimeout(clearId);
    }
    return undefined;
  }, [routeKey]);

  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!target) return;

      const href = target.getAttribute('href');
      const linkTarget = target.getAttribute('target');
      if (!href || linkTarget === '_blank' || target.hasAttribute('download')) return;
      if (
        href.startsWith('#') ||
        href.startsWith('tel:') ||
        href.startsWith('mailto:') ||
        href.startsWith('sms:')
      ) {
        return;
      }

      try {
        const dest = new URL(href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        const currentNoHash = `${window.location.pathname}${window.location.search}`;
        const destNoHash = `${dest.pathname}${dest.search}`;
        if (destNoHash === currentNoHash) return;

        setNavigating(true);
        if (safetyTimerRef.current !== null) {
          window.clearTimeout(safetyTimerRef.current);
        }
        safetyTimerRef.current = window.setTimeout(() => {
          setNavigating(false);
          safetyTimerRef.current = null;
        }, 8000);
      } catch {
        // Ignore malformed hrefs
      }
    };

    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
      }
    };
  }, []);

  if (!navigating) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[200] h-[3px] overflow-hidden bg-[#063D2D]/25"
    >
      <div className="olerai-nav-progress-bar h-full w-full bg-gradient-to-r from-transparent via-[#E49B0F] to-[#F3C96A]" />
    </div>
  );
}
