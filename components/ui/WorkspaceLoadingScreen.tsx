import Image from 'next/image';

type WorkspaceLoadingScreenProps = {
  title: string;
  subtitle?: string;
};

export default function WorkspaceLoadingScreen({
  title,
  subtitle = 'Syncing your live Olerai Ranchly data',
}: WorkspaceLoadingScreenProps) {
  return (
    <main
      role="status"
      aria-live="polite"
      className="flex min-h-dvh flex-col items-center justify-center bg-[#063D2D] px-6 text-center text-white"
    >
      <div className="relative flex size-20 items-center justify-center rounded-full bg-[#04261C] shadow-[0_16px_42px_rgba(0,0,0,0.35)] ring-2 ring-[#E49B0F]/65">
        <Image
          src="/icons/icon-192.png"
          alt="Olerai Ranchly"
          width={80}
          height={80}
          priority
          quality={100}
          className="size-full animate-pulse rounded-full object-contain"
        />
      </div>
      <p className="mt-5 text-[11px] font-bold tracking-[0.2em] text-[#F3C96A]">OLERAI RANCHLY</p>
      <h1 className="mt-2 text-lg font-bold text-white sm:text-xl">{title}</h1>
      <p className="mt-1 text-xs text-emerald-100/75">{subtitle}</p>
      <div className="mt-6 h-1 w-40 overflow-hidden rounded-full bg-white/15">
        <div className="olerai-nav-progress-bar h-full w-full rounded-full bg-[#E49B0F]" />
      </div>
    </main>
  );
}
