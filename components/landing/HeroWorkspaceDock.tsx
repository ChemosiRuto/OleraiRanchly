'use client';

import { ArrowUpRight, Beef, ShoppingCart, Stethoscope } from 'lucide-react';

export type WorkspaceRoleKey = 'farmer' | 'veterinarian' | 'agro-chemist';

export const WORKSPACE_SELECT_EVENT = 'olerai:select-workspace';

const DOCK_ROLES: {
  key: WorkspaceRoleKey;
  num: string;
  label: string;
  mobileLabel: string;
  detail: string;
  accent: string;
  icon: typeof Beef;
}[] = [
  {
    key: 'farmer',
    num: '01',
    label: 'Farmer',
    mobileLabel: 'Farmer',
    detail: 'Herd register, milk logs, market & vet care',
    accent: 'text-[#34D399]',
    icon: Beef,
  },
  {
    key: 'veterinarian',
    num: '02',
    label: 'Veterinarian',
    mobileLabel: 'Vet',
    detail: 'Patients, drug withdrawals & live booking slots',
    accent: 'text-[#22D3EE]',
    icon: Stethoscope,
  },
  {
    key: 'agro-chemist',
    num: '03',
    label: 'Agro-Vet',
    mobileLabel: 'Agro-Vet',
    detail: 'Walk-in POS, batch stock & live farmer orders',
    accent: 'text-[#FBBF24]',
    icon: ShoppingCart,
  },
];

export default function HeroWorkspaceDock() {
  const handleSelectRole = (role: WorkspaceRoleKey) => {
    window.dispatchEvent(
      new CustomEvent<WorkspaceRoleKey>(WORKSPACE_SELECT_EVENT, { detail: role }),
    );
    const target = document.getElementById('workspaces');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="relative z-10 border-t border-white/15 bg-[#031710]/78 backdrop-blur-md">
      <div className="mx-auto grid max-w-7xl grid-cols-3 divide-x divide-white/15">
        {DOCK_ROLES.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleSelectRole(item.key)}
              className="group flex min-w-0 flex-col justify-between gap-1 px-3 py-3 text-left transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08] focus-visible:outline-none sm:px-6 sm:py-4 lg:px-8"
            >
              <div className="flex w-full items-center justify-between gap-1.5">
                <span
                  className={`inline-flex min-w-0 items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] sm:text-[11px] ${item.accent}`}
                >
                  <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate sm:hidden">{item.mobileLabel}</span>
                  <span className="hidden truncate sm:inline">{item.label}</span>
                </span>
                <span className="hidden items-center gap-1 font-mono text-[10px] text-white/45 sm:inline-flex">
                  {item.num}
                  <ArrowUpRight
                    aria-hidden="true"
                    className="size-3.5 text-white/55 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white"
                  />
                </span>
              </div>
              <span className="line-clamp-1 text-[10px] leading-snug text-emerald-50/75 sm:line-clamp-none sm:text-xs">
                {item.detail}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
