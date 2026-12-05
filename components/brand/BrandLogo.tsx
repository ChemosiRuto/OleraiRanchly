import Image from 'next/image';

export type BrandLogoTheme = 'light' | 'dark' | 'farmer' | 'veterinarian' | 'agro-chemist';

const LOCKUP_WIDTH = 926;
const LOCKUP_HEIGHT = 244;

const LOGO_ASSETS: Record<
  BrandLogoTheme,
  {
    lockupSrc: string;
    crestSrc: string;
    subtitleText: string;
    glowClass: string;
  }
> = {
  light: {
    lockupSrc: '/brand/navbar-logo.png',
    crestSrc: '/brand/crest-light.png',
    subtitleText: 'text-zinc-600',
    glowClass: '',
  },
  dark: {
    lockupSrc: '/brand/logo-lockup-dark.png',
    crestSrc: '/brand/crest-dark.png',
    subtitleText: 'text-emerald-100/75',
    glowClass: 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)]',
  },
  farmer: {
    lockupSrc: '/brand/logo-lockup-dark.png',
    crestSrc: '/brand/crest-dark.png',
    subtitleText: 'text-[#6EE7B7]',
    glowClass: 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]',
  },
  veterinarian: {
    lockupSrc: '/brand/logo-lockup-dark.png',
    crestSrc: '/brand/crest-dark.png',
    subtitleText: 'text-[#67E8F9]',
    glowClass: 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]',
  },
  'agro-chemist': {
    lockupSrc: '/brand/logo-lockup-dark.png',
    crestSrc: '/brand/crest-dark.png',
    subtitleText: 'text-[#FCD34D]',
    glowClass: 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]',
  },
};

export function BrandMark({
  theme = 'light',
  size = 44,
  priority = false,
  className = '',
}: {
  theme?: BrandLogoTheme;
  size?: number;
  priority?: boolean;
  className?: string;
}) {
  const asset = LOGO_ASSETS[theme];

  return (
    <Image
      src={asset.crestSrc}
      alt=""
      width={size}
      height={size}
      priority={priority}
      quality={100}
      className={`shrink-0 object-contain ${asset.glowClass} ${className}`}
    />
  );
}

function resolveHeightClasses(size: number, compact: boolean, stacked: boolean): string {
  if (size <= 36) {
    return 'h-[34px] w-auto max-w-full';
  }
  if (stacked) {
    return compact
      ? 'h-11 w-auto max-w-[210px] sm:h-12 sm:max-w-[230px]'
      : 'h-12 w-auto max-w-[225px] sm:h-[56px] sm:max-w-[245px]';
  }
  if (compact) {
    return 'h-9 w-auto max-w-[165px] sm:h-11 sm:max-w-[200px]';
  }
  if (size >= 48) {
    return 'h-12 w-auto max-w-[205px] sm:h-[54px] sm:max-w-[230px]';
  }
  return 'h-10 w-auto max-w-[185px] sm:h-12 sm:max-w-[215px]';
}

export default function BrandLogo({
  theme = 'light',
  size = 44,
  priority = false,
  subtitle,
  showTagline = false,
  stacked = false,
  compact = false,
  className = '',
}: {
  theme?: BrandLogoTheme;
  size?: number;
  priority?: boolean;
  subtitle?: string;
  showTagline?: boolean;
  stacked?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const asset = LOGO_ASSETS[theme];
  const heightClasses = resolveHeightClasses(size, compact, stacked);
  // Keep showTagline prop accepted for backwards compatibility — the lockup image itself includes the tagline.
  void showTagline;

  return (
    <span
      className={`inline-flex min-w-0 flex-col ${
        stacked ? 'items-center text-center' : 'items-start'
      } ${className}`}
    >
      <Image
        src={asset.lockupSrc}
        alt="Olerai Ranchly — Build to Grow, Be Your Own Boss"
        width={LOCKUP_WIDTH}
        height={LOCKUP_HEIGHT}
        priority={priority}
        quality={100}
        className={`object-contain ${heightClasses} ${asset.glowClass}`}
      />
      {subtitle && (
        <span
          className={`mt-1.5 block font-bold uppercase leading-none tracking-[0.18em] ${asset.subtitleText} ${
            size <= 36 ? 'text-[7px]' : 'text-[9px]'
          }`}
        >
          {subtitle}
        </span>
      )}
    </span>
  );
}
