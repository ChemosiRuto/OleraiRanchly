import Image from 'next/image';

type MotionRanchBackdropProps = {
  /** Whether to layer the subtle moving Rift Valley ranch silhouette beneath the forest veil */
  showPhoto?: boolean;
  /** Whether to display the slow-drifting architectural coordinate grid */
  showGrid?: boolean;
  /** Controls golden horizon bloom intensity */
  intensity?: 'subtle' | 'rich';
};

/**
 * Reusable pure-CSS, GPU-composited living atmospheric backdrop for deep Kenyan forest
 * surfaces (Portal hero, Login showcase, Ecosystem Flow, and Final CTA).
 * Zero client JavaScript overhead and honors `prefers-reduced-motion`.
 */
export default function MotionRanchBackdrop({
  showPhoto = true,
  showGrid = true,
  intensity = 'subtle',
}: MotionRanchBackdropProps) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {showPhoto && (
        <Image
          src="/hero-ranch-desktop.jpg"
          alt=""
          fill
          sizes="100vw"
          quality={75}
          className={`motion-hero-desktop object-cover object-[72%_52%] ${
            intensity === 'rich' ? 'opacity-[0.22]' : 'opacity-[0.13]'
          }`}
        />
      )}

      {/* Deep Kenyan forest color glaze keeping foreground contrast WCAG AAA */}
      <div
        className="absolute inset-0"
        style={{
          background:
            intensity === 'rich'
              ? 'linear-gradient(125deg, rgba(4,34,25,0.92) 0%, rgba(6,61,45,0.82) 55%, rgba(4,36,27,0.90) 100%)'
              : 'linear-gradient(125deg, rgba(6,61,45,0.94) 0%, rgba(5,48,35,0.88) 55%, rgba(4,36,27,0.95) 100%)',
        }}
      />

      {/* Slowly drifting architectural grid */}
      {showGrid && (
        <div
          className="motion-grid-drift absolute -inset-12 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      )}

      {/* Breathing harvest-gold & emerald atmospheric horizon blooms */}
      <div
        className="motion-aurora absolute -right-24 -top-24 h-80 w-80 rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(228, 155, 15, 0.28) 0%, rgba(243, 201, 106, 0.08) 50%, transparent 74%)',
        }}
      />
      <div
        className="motion-mist-b absolute -bottom-24 left-[12%] h-72 w-[55%] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(52, 211, 153, 0.16) 0%, transparent 70%)',
        }}
      />
    </div>
  );
}
