'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import Image from 'next/image';

const SUNLIT_MOTES: {
  left: string;
  top: string;
  size: number;
  dur: string;
  delay: string;
  mobileVisible?: boolean;
}[] = [
  { left: '54%', top: '26%', size: 3, dur: '11s', delay: '0s', mobileVisible: true },
  { left: '66%', top: '34%', size: 2.5, dur: '14s', delay: '2.2s', mobileVisible: true },
  { left: '78%', top: '22%', size: 3.5, dur: '12.5s', delay: '4.1s', mobileVisible: true },
  { left: '86%', top: '42%', size: 2.5, dur: '10.5s', delay: '1.3s' },
  { left: '61%', top: '54%', size: 3, dur: '13.5s', delay: '3.6s', mobileVisible: true },
  { left: '73%', top: '62%', size: 2.5, dur: '15s', delay: '0.8s' },
  { left: '91%', top: '30%', size: 3, dur: '12s', delay: '5.2s' },
  { left: '46%', top: '32%', size: 2, dur: '14.5s', delay: '6.1s', mobileVisible: true },
  { left: '28%', top: '24%', size: 2.5, dur: '13s', delay: '2.9s', mobileVisible: true },
  { left: '81%', top: '70%', size: 3, dur: '11.5s', delay: '4.7s' },
];

/**
 * Full-bleed motion-driven photographic hero backdrop.
 *
 * Layers:
 * 1. Slow cinematic Ken Burns camera drift anchored on the two Friesian cows.
 * 2. Smooth RAF-damped pointer parallax (desktop) + subtle scroll depth parallax
 *    driven via CSS custom properties (zero React re-renders per frame).
 * 3. Drifting Kenyan Rift Valley highland mist ribbons.
 * 4. Breathing warm golden sunrise rays & sunlit dew motes.
 * 5. Preserved directional readability scrims for WCAG AAA typography legibility.
 */
export default function HeroMotionBackdrop() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof window === 'undefined') return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;

    const finePointer = window.matchMedia('(pointer: fine)').matches;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let targetScroll = 0;
    let currentScroll = 0;
    let rafId = 0;

    const onPointerMove = (event: PointerEvent) => {
      if (!finePointer) return;
      const nx = (event.clientX / window.innerWidth - 0.5) * 2; // -1..1
      const ny = (event.clientY / window.innerHeight - 0.5) * 2; // -1..1
      targetX = nx * -12;
      targetY = ny * -7;
    };

    const onPointerLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    const onScroll = () => {
      targetScroll = Math.min(window.scrollY, 900) * 0.14;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.06;
      currentY += (targetY - currentY) * 0.06;
      currentScroll += (targetScroll - currentScroll) * 0.1;

      el.style.setProperty('--parallax-x', `${currentX.toFixed(2)}px`);
      el.style.setProperty('--parallax-y', `${(currentY + currentScroll).toFixed(2)}px`);
      el.style.setProperty('--mist-shift-x', `${(currentX * 1.45).toFixed(2)}px`);

      rafId = window.requestAnimationFrame(tick);
    };

    if (finePointer) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      document.addEventListener('pointerleave', onPointerLeave, { passive: true });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      style={
        {
          '--parallax-x': '0px',
          '--parallax-y': '0px',
          '--mist-shift-x': '0px',
        } as CSSProperties
      }
    >
      {/* Layer 1: Parallax + Cinematic Ken Burns Ranch Photography */}
      <div
        className="absolute inset-0 will-change-transform"
        style={{
          transform: 'translate3d(var(--parallax-x), var(--parallax-y), 0)',
        }}
      >
        {/* Mobile portrait (< 768px): full uncropped width, gentle Ken Burns drift keeping cows clear above copy */}
        <div className="relative -mt-[26%] aspect-[768/1376] w-full md:hidden">
          <Image
            src="/hero-ranch-mobile.jpg"
            alt="Tagged Friesian dairy cattle standing in lush Kenyan Rift Valley highland pasture at golden sunrise"
            fill
            priority
            quality={100}
            sizes="100vw"
            className="motion-hero-mobile object-cover object-top"
          />
        </div>

        {/* Desktop & tablet landscape (>= 768px): same two Friesian cows with silky Ken Burns camera motion */}
        <Image
          src="/hero-ranch-desktop.jpg"
          alt="Tagged Friesian dairy cattle standing in lush Kenyan Rift Valley highland pasture at golden sunrise"
          fill
          priority
          quality={100}
          sizes="100vw"
          className="motion-hero-desktop hidden object-cover object-[72%_52%] md:block"
        />
      </div>

      {/* Layer 2: Drifting Rift Valley Highland Morning Mist Ribbons */}
      <div
        aria-hidden="true"
        className="absolute inset-x-[-15%] top-[8%] h-[32%] md:top-[16%] md:h-[34%]"
        style={{ transform: 'translate3d(var(--mist-shift-x), 0, 0)' }}
      >
        <div
          className="motion-mist-a h-full w-full rounded-full blur-3xl mix-blend-screen"
          style={{
            background:
              'radial-gradient(ellipse 68% 46% at 58% 50%, rgba(255, 244, 214, 0.42) 0%, rgba(226, 245, 234, 0.16) 52%, transparent 78%)',
          }}
        />
      </div>

      <div
        aria-hidden="true"
        className="absolute inset-x-[-18%] top-[18%] h-[28%] md:top-[28%] md:h-[30%]"
      >
        <div
          className="motion-mist-b h-full w-full rounded-full blur-2xl mix-blend-screen"
          style={{
            background:
              'radial-gradient(ellipse 60% 42% at 42% 50%, rgba(243, 201, 106, 0.24) 0%, rgba(255, 255, 255, 0.12) 48%, transparent 76%)',
          }}
        />
      </div>

      {/* Layer 3: Breathing Golden Morning Sunbeam Shafts */}
      <div
        aria-hidden="true"
        className="motion-sunbeam absolute -right-[12%] -top-[18%] h-[78%] w-[64%] mix-blend-screen blur-2xl"
        style={{
          background:
            'linear-gradient(122deg, rgba(253, 224, 140, 0.36) 0%, rgba(243, 201, 106, 0.14) 38%, transparent 72%)',
        }}
      />

      {/* Layer 4: Delicate Floating Golden Sunlight Motes */}
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        {SUNLIT_MOTES.map((mote, index) => (
          <span
            key={index}
            className={`motion-mote absolute rounded-full bg-[#FDE68A] shadow-[0_0_8px_rgba(253,230,138,0.85)] ${
              mote.mobileVisible ? 'block' : 'hidden md:block'
            }`}
            style={
              {
                left: mote.left,
                top: mote.top,
                width: `${mote.size}px`,
                height: `${mote.size}px`,
                '--mote-dur': mote.dur,
                '--mote-delay': mote.delay,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* Layer 5: Mobile & Desktop Readability Scrims (preserved for crisp contrast) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 md:hidden"
        style={{
          background:
            'linear-gradient(180deg, rgba(3,23,16,0.12) 0%, rgba(3,23,16,0.0) 14%, rgba(3,23,16,0.02) 32%, rgba(3,23,16,0.72) 44%, rgba(3,23,16,0.95) 56%, rgba(3,23,16,1) 70%)',
        }}
      />

      <div
        aria-hidden="true"
        className="absolute inset-0 hidden md:block"
        style={{
          background:
            'linear-gradient(96deg, rgba(3,23,16,0.93) 0%, rgba(3,23,16,0.82) 34%, rgba(3,23,16,0.42) 56%, rgba(3,23,16,0.08) 76%, rgba(3,23,16,0.14) 100%)',
        }}
      />

      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 hidden h-32 bg-gradient-to-t from-[#031710]/85 via-[#031710]/25 to-transparent md:block"
      />
    </div>
  );
}
