import { ArrowLeftRight, LockKeyhole, ShieldCheck, Smartphone } from 'lucide-react';
import MotionRanchBackdrop from '@/components/visuals/MotionRanchBackdrop';

const ECOSYSTEM_STEPS = [
  {
    step: '01',
    label: 'RECORD & OPERATE',
    title: 'Run daily work cleanly inside your role',
    body: 'Farmers log tagged animals, milk sessions, and treatments. Veterinarians manage patient status and withdrawal windows. Agro-vets run walk-in POS, batch stock, and credit ledgers.',
  },
  {
    step: '02',
    label: 'CONNECT LIVE',
    title: 'Publish once — visible across workspaces',
    body: 'Veterinary booking slots appear directly in Farmer Vet & Advisory. Published Agro-Vet supplies appear live in the Farmer Marketplace with real-time order queueing and stock updates.',
  },
  {
    step: '03',
    label: 'SETTLE DIRECTLY',
    title: 'Transparent terms with zero funds held',
    body: 'Livestock trades, physical agro-vet supplies, and on-farm veterinary visits settle directly between buyer and provider (M-Pesa or cash). Olerai Ranchly never holds client money.',
  },
] as const;

const PLATFORM_STANDARDS = [
  { icon: Smartphone, text: 'Mobile-first PWA & Android ready' },
  { icon: ArrowLeftRight, text: 'Switch roles from one login' },
  { icon: LockKeyhole, text: 'Row-level data isolation in Supabase' },
  { icon: ShieldCheck, text: 'Kenya DPA 2019 & Play policy aligned' },
] as const;

export default function EcosystemFlow() {
  return (
    <section
      id="ecosystem"
      className="relative isolate scroll-mt-20 overflow-hidden border-b border-white/10 bg-[#063D2D] text-white"
      aria-labelledby="ecosystem-heading"
    >
      <MotionRanchBackdrop showPhoto showGrid={false} intensity="subtle" />
      <div className="relative z-10 mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="grid gap-6 border-b border-white/15 pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#F3C96A]">
              How Olerai Ranchly connects
            </p>
            <h2
              id="ecosystem-heading"
              className="mt-2.5 text-3xl font-bold tracking-[-0.025em] leading-tight text-white sm:text-4xl"
            >
              Not three separate apps — one live livestock workflow.
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-emerald-50/80 sm:text-base">
            Every workspace is engineered to stand on its own while sharing the exact touchpoints
            farmers, vets, and agro-vets actually coordinate around in the field.
          </p>
        </div>

        {/* Hairline-divided 3-column architectural grid (zero boxed cards) */}
        <ol className="grid divide-y divide-white/15 md:grid-cols-3 md:divide-x md:divide-y-0">
          {ECOSYSTEM_STEPS.map((item, idx) => (
            <li
              key={item.step}
              className={`py-8 md:py-10 ${
                idx === 0 ? 'md:pr-8' : idx === 1 ? 'md:px-8' : 'md:pl-8'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#F3C96A]">
                  {item.label}
                </span>
                <span className="font-mono text-xs font-semibold text-white/45">
                  {item.step} / 03
                </span>
              </div>
              <h3 className="mt-4 text-xl font-bold leading-snug text-white">{item.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-emerald-50/75">{item.body}</p>
            </li>
          ))}
        </ol>

        {/* Bottom engineering & compliance spec strip */}
        <div className="grid grid-cols-1 gap-3 border-t border-white/15 pt-7 sm:grid-cols-2 lg:grid-cols-4">
          {PLATFORM_STANDARDS.map((spec) => {
            const Icon = spec.icon;
            return (
              <div
                key={spec.text}
                className="flex items-center gap-2.5 text-xs font-medium text-emerald-50/85"
              >
                <Icon aria-hidden="true" className="size-4 shrink-0 text-[#F3C96A]" />
                <span>{spec.text}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
