'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { RealDataGate } from '@/components/analytics/real-data-gate';

const TABS = [
  { href: '/analytics', label: 'Dashboards', icon: LayoutGrid, active: (p: string) => p === '/analytics' || (p.startsWith('/analytics/') && !p.startsWith('/analytics/persons')) },
  { href: '/analytics/persons', label: 'Persons', icon: User, active: (p: string) => p.startsWith('/analytics/persons') },
];

/** PostHog-style page frame: warm grey canvas, underline tabs, white cards. */
export function AnalyticsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <RealDataGate>
      <div className="-m-4 min-h-full bg-[#F3F4F0] px-4 pb-10 pt-2 md:-m-6 md:px-6">
        <nav className="mb-5 flex gap-6 border-b border-[#D0D1C9]">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href}
              className={cn('-mb-px flex items-center gap-1.5 border-b-2 px-0.5 py-2.5 text-[15px]',
                t.active(pathname) ? 'border-[#F54E00] font-medium text-[#F54E00]' : 'border-transparent text-[#5B5E6B] hover:text-[#1E1F23]')}>
              <t.icon className="h-4 w-4" />{t.label}
            </Link>
          ))}
        </nav>
        {children}
      </div>
    </RealDataGate>
  );
}

const TAG_COLORS = ['#D4380D', '#C41D7F', '#531DAB', '#389E0D', '#D48806', '#0958D9', '#08979C', '#E8590C'];

export function TagPill({ tag }: { tag: string }) {
  let h = 0;
  for (const ch of tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const color = TAG_COLORS[h % TAG_COLORS.length];
  return (
    <span className="inline-flex rounded-md border px-1.5 py-0.5 text-[13px] font-medium leading-tight" style={{ color, borderColor: color }}>
      {tag}
    </span>
  );
}
