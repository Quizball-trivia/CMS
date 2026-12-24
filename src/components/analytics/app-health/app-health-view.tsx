'use client';

import { useCallback } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAppVersions } from '@/hooks/use-app-health';
import type { AppHealthFilters, AppHealthRange } from '@/lib/app-health/types';
import { cn } from '@/lib/utils';
import { OverviewTab } from './overview-tab';
import { ProblemsTab } from './problems-tab';
import { SessionsTab, type SessionFilter } from './sessions-tab';

const TABS = [{ key: 'overview', label: 'Overview' }, { key: 'problems', label: 'Problems' }, { key: 'sessions', label: 'Sessions' }] as const;
const RANGES: { key: AppHealthRange; label: string }[] = [{ key: '24h', label: '24 hours' }, { key: '7d', label: '7 days' }, { key: '30d', label: '30 days' }];
const SELECT = 'h-9 rounded-md border border-[#D0D1C9] bg-white px-2 text-sm font-medium text-[#1E1F23]';

/** Tab and filters live in the address, so "back" from a problem or a session returns to the same list. */
export function AppHealthView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('tab'))?.key ?? 'overview';
  const platform = params.get('platform');
  const filters: AppHealthFilters = {
    range: RANGES.find((r) => r.key === params.get('range'))?.key ?? '7d',
    platform: platform === 'ios' || platform === 'android' ? platform : undefined,
    version: params.get('version') || undefined,
    includeTest: params.get('test') === '1',
  };
  const set = useCallback((changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  const setSessions = useCallback((v: SessionFilter) => set({ user: v.user, install: v.install, problems: v.problems ? '1' : '' }), [set]);
  const versions = useAppVersions(filters).data?.versions ?? [];
  const options = filters.version && !versions.includes(filters.version) ? [filters.version, ...versions] : versions;

  return (
    <>
      <div className="mb-4">
        <h1 className="text-[22px] font-bold text-[#1E1F23]">App health</h1>
        <p className="text-sm text-[#5B5E6B]">What players do in the mobile app, and what goes wrong there. Georgia time.</p>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {tab !== 'sessions' && (
          <div className="flex h-9 overflow-hidden rounded-md border border-[#D0D1C9] bg-white" role="group" aria-label="Period">
            {RANGES.map((r) => (
              <button key={r.key} type="button" aria-pressed={filters.range === r.key} onClick={() => set({ range: r.key })}
                className={cn('px-3 text-sm font-medium', filters.range === r.key ? 'bg-[#1E1F23] text-white' : 'text-[#1E1F23] hover:bg-[#F7F8F5]')}>{r.label}</button>
            ))}
          </div>
        )}
        <select aria-label="Phones" value={filters.platform ?? ''} onChange={(e) => set({ platform: e.target.value })} className={SELECT}>
          <option value="">All phones</option><option value="android">Android</option><option value="ios">iPhone</option>
        </select>
        <select aria-label="App version" value={filters.version ?? ''} onChange={(e) => set({ version: e.target.value })} className={SELECT}>
          <option value="">All versions</option>
          {options.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <label className="flex h-9 cursor-pointer items-center gap-2 text-sm text-[#1E1F23]">
          <input type="checkbox" checked={filters.includeTest} onChange={(e) => set({ test: e.target.checked ? '1' : '' })} className="h-4 w-4 accent-[#1d4aff]" />
          Include our test phones
        </label>
      </div>
      <div role="tablist" aria-label="App health" className="mb-4 flex gap-6 border-b border-[#D0D1C9]">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => set({ tab: t.key === 'overview' ? '' : t.key })}
            className={cn('-mb-px border-b-2 px-0.5 py-2.5 text-[15px]',
              tab === t.key ? 'border-[#F54E00] font-medium text-[#F54E00]' : 'border-transparent text-[#5B5E6B] hover:text-[#1E1F23]')}>{t.label}</button>
        ))}
      </div>
      {tab === 'overview' && <OverviewTab filters={filters} />}
      {tab === 'problems' && <ProblemsTab filters={filters} />}
      {tab === 'sessions' && (
        <SessionsTab filters={filters} onChange={setSessions}
          value={{ user: params.get('user') ?? '', install: params.get('install') ?? '', problems: params.get('problems') === '1' }} />
      )}
    </>
  );
}
