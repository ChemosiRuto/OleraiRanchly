'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Beef, Stethoscope, ShoppingCart, Check } from 'lucide-react';

type Role = 'farmer' | 'veterinarian' | 'agro-chemist';

interface RoleConfig {
  label: string;
  href: string;
  icon: React.ElementType;
  accentBg: string;
  accentText: string;
  border: string;
  bg: string;
  hoverBg: string;
}

const ROLE_CONFIG: Record<Role, RoleConfig> = {
  farmer: {
    label: 'Farmer',
    href: '/dashboard/farmer',
    icon: Beef,
    accentBg: 'bg-[#34D399]/15',
    accentText: 'text-[#6EE7B7]',
    border: 'border-[#34D399]/20',
    bg: 'bg-[#34D399]/[0.07]',
    hoverBg: 'hover:bg-[#34D399]/[0.12]',
  },
  veterinarian: {
    label: 'Veterinarian',
    href: '/dashboard/veterinarian',
    icon: Stethoscope,
    accentBg: 'bg-[#22D3EE]/15',
    accentText: 'text-[#67E8F9]',
    border: 'border-[#22D3EE]/20',
    bg: 'bg-[#22D3EE]/[0.06]',
    hoverBg: 'hover:bg-[#22D3EE]/[0.12]',
  },
  'agro-chemist': {
    label: 'Agro-Vet',
    href: '/dashboard/agro-chemist',
    icon: ShoppingCart,
    accentBg: 'bg-[#FBBF24]/15',
    accentText: 'text-[#FCD34D]',
    border: 'border-[#FBBF24]/20',
    bg: 'bg-[#FBBF24]/[0.06]',
    hoverBg: 'hover:bg-[#FBBF24]/[0.12]',
  },
};

interface RoleSwitcherProps {
  activeRole: Role;
  compact?: boolean;
}

export default function RoleSwitcher({ activeRole, compact = false }: RoleSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const config = ROLE_CONFIG[activeRole];
  const otherRoles = Object.entries(ROLE_CONFIG).filter(
    ([key]) => key !== activeRole
  ) as [Role, RoleConfig][];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={compact ? 'w-full' : 'px-3 pt-4'}>
      <div className="relative">
        {/* Active role trigger card */}
        <button
          onClick={() => setOpen(!open)}
          type="button"
          aria-label={`Switch dashboard role. Current role: ${config.label}`}
          aria-haspopup="menu"
          aria-expanded={open}
          title="Switch dashboard role"
          className={`w-full flex items-center border transition-colors ${compact ? 'min-h-11 flex-col justify-center gap-0.5 rounded-md p-1' : 'gap-3 rounded-lg p-3'} ${config.border} ${config.bg} ${config.hoverBg}`}
        >
          <span className={`flex items-center justify-center rounded-md ${compact ? 'size-6' : 'size-9'} ${config.accentBg} ${config.accentText}`}>
            <config.icon aria-hidden="true" className={compact ? 'size-4' : 'size-5'} />
          </span>
          {compact ? (
            <span className="text-[8px] font-semibold leading-none text-[#9AA9A0]">Role</span>
          ) : (
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A8A82]">
                Active role
              </span>
              <span className="block text-base font-bold text-[#F0F7FA]">{config.label}</span>
            </div>
          )}
          <ChevronDown
            aria-hidden="true"
            className={`text-[#7A8A82] transition-transform ${compact ? 'size-3' : 'size-4'} ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {/* Dropdown menu */}
        {open && (
          <div
            className={`absolute z-50 flex flex-col rounded-lg border border-white/[0.10] bg-[#0B1511] shadow-2xl ${compact ? 'left-full top-0 ml-2 w-52 max-w-[calc(100vw-4.5rem)]' : 'left-0 right-0 mt-3'}`}
            role="menu"
            aria-label="Change dashboard role"
          >
            {/* Active role option (shown at top with checkmark) */}
            <Link
              href={config.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-none border-b border-white/[0.05] px-4 py-3 text-[#F0F7FA]"
            >
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${config.accentBg} ${config.accentText}`}>
                <config.icon aria-hidden="true" className="size-4" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{config.label}</span>
              <Check
                aria-hidden="true"
                className={`size-5 shrink-0 ${config.accentText}`}
              />
            </Link>

            <div className="px-1">
              {otherRoles.map(([role, roleConfig]) => (
                <Link
                  key={role}
                  href={roleConfig.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 rounded-md px-3 py-3 text-[#9AA9A0] transition-all duration-200 hover:bg-white/[0.04] hover:text-white"
                >
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-md shadow-lg ${roleConfig.accentBg} ${roleConfig.accentText}`}>
                    <roleConfig.icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className={`min-w-0 flex-1 truncate text-sm font-bold tracking-wide transition-colors sm:text-base ${roleConfig.accentText}`}>
                    {roleConfig.label}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}