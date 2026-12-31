'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { onDeskLang, readDeskLang } from '@/lib/local-desk-lang';
import { editorHome, editorPages, type EditorRight } from '@/lib/editor-pages';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers';
import { cmsRole, FREECROCO_ROOT, NO_ACCESS, navGroupsForRole, navItemsForRole } from '@/lib/freecroco/access';
import { fcLangForRole, fcText } from '@/lib/freecroco/i18n';
import { DEPARTMENT_LOOK, HQ_ANALYTICS_TOOLS, HQ_DEPARTMENTS, canSeeTool, toolsForUser } from '@/lib/hq-departments';
import type { HqDepartmentKey } from '@/types';
import { BarChart3, Bot, ChevronRight, CircleHelp, Globe, Goal, LayoutDashboard, LogOut, MessagesSquare, PanelLeftClose, PanelLeftOpen, Wallet, Wrench, type LucideIcon } from 'lucide-react';

type NavItem = {
  title: string;
  href: string;
  icon?: LucideIcon;
  /** Active only on this exact path, for an item whose href is a prefix of a sibling's. */
  exact?: boolean;
  /** What the page is for, shown on hover. */
  hint?: string;
  /** How much waits there. */
  count?: number | null;
  /** Other routes that light this item up (Team covers Agents and People). */
  alsoActive?: string[];
};

const EDITOR_ICONS: Record<EditorRight, LucideIcon> = { desk: Globe, goals: Goal, answers: CircleHelp };

type DepartmentGroup = {
  key: HqDepartmentKey;
  title: string;
  icon: LucideIcon;
  /** The department's colour, on its icon. */
  tint: string;
  /** Access rule: every route must be allowed for the group to show (see navGroupsForRole). */
  routes: string[];
  children: NavItem[];
};

// The pages that look across the whole company. Everything else belongs to a department.
const hqItems: NavItem[] = [
  { title: 'Home', href: '/hq', icon: LayoutDashboard, exact: true, hint: 'How we are doing, what the agents are doing, what needs a person' },
  { title: 'Analytics', href: '/analytics', icon: BarChart3, hint: 'Dashboards and app health' },
  { title: 'Revenue', href: '/hq/revenue', icon: Wallet, hint: 'What players pay us, who bought what, and what Stripe holds and charges' },
  { title: 'Feedback', href: '/hq/feedback', icon: MessagesSquare, hint: 'What players write to us, with a recap and translations' },
  { title: 'Engineering', href: '/hq/engineering', icon: Wrench, hint: 'Work on the game that is built by hand: each task comes with a prompt for Claude Code' },
  { title: 'Agents', href: '/hq/agents', icon: Bot, hint: 'Every agent in the company, and the subscriptions they run on' },
];

/** A department's top-level tool routes — sub-pages of another tool (e.g. /freecroco/staff) are left out. */
function rootRoutes(hrefs: string[]): string[] {
  return hrefs.filter((href) => !hrefs.some((other) => other !== href && href.startsWith(`${other}/`)));
}

// One group per department: its own HQ page first (where its agents and numbers live), then the CMS tools it owns.
// `routes` (the group's access rule) lists the top-level tools, so the Partners group stays visible to partner staff
// (just /freecroco) while the links they may not open are filtered per item.
function departmentGroups(email: string | null | undefined, t: (s: string) => string = (s) => s): DepartmentGroup[] {
  return HQ_DEPARTMENTS.map((d) => ({
    key: d.key,
    title: t(d.name),
    icon: DEPARTMENT_LOOK[d.key].icon,
    tint: DEPARTMENT_LOOK[d.key].onInk,
    routes: d.tools.length > 0 ? rootRoutes(d.tools.map((t) => t.href.split('?')[0]!).filter((href) => !href.startsWith('/hq/'))) : [d.home],
    children: [
      { title: t('Overview'), href: d.home, exact: true },
      // Some tools are limited to specific accounts (e.g. Player activity).
      ...toolsForUser(d, email).map((tool) => ({ title: t(tool.title), href: tool.href, icon: tool.icon, exact: tool.exact })),
    ],
  }));
}

function matches(pathname: string, route: string): boolean {
  return pathname === route || pathname.startsWith(`${route}/`);
}

function isItemActive(pathname: string, item: NavItem): boolean {
  if (item.alsoActive?.some((r) => matches(pathname, r))) return true;
  // A player's own page is opened from Players.
  if (item.href === '/users' && matches(pathname, '/analytics/persons')) return true;
  if (item.href === '/analytics' && ['/analytics/persons', '/analytics/app-health'].some((r) => matches(pathname, r))) return false;
  return item.exact ? pathname === item.href : matches(pathname, item.href);
}

const ROW = 'flex h-11 items-center rounded-lg text-sm font-medium transition md:h-9';
const ROW_IDLE = 'text-slate-400 hover:bg-white/5 hover:text-white';
const ROW_ACTIVE = 'bg-white/10 text-white';
const GROUP_LABEL = 'hidden px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 navwide:block';

const NARROW = 'quizball-hq-menu-narrow';
function wasNarrow(): boolean {
  try { return typeof window !== 'undefined' && localStorage.getItem(NARROW) === '1'; } catch { return false; }
}

/** `rail`: the persistent sidebar (md and up). `drawer`: the same navigation, full width, inside the phone menu. */
export function Sidebar({ variant = 'rail' }: { variant?: 'rail' | 'drawer' }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const role = cmsRole(user?.role);
  const isAdmin = role === 'admin';
  const isLocalEditor = role === 'local_editor';
  // Freecroco staff read Georgian; everyone else sees the menu in English.
  const { t } = fcText(fcLangForRole(user?.role));
  const georgian = useSyncExternalStore(onDeskLang, readDeskLang, () => 'en') === 'ka' && isLocalEditor;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const [narrow, setNarrow] = useState(wasNarrow);
  const toggle = () => {
    setNarrow(!narrow);
    try { localStorage.setItem(NARROW, narrow ? '0' : '1'); } catch { /* private window: only until the page is loaded again */ }
  };
  const toggleLabel = t(narrow ? 'Open the menu' : 'Collapse the menu');
  const ToggleIcon = narrow ? PanelLeftOpen : PanelLeftClose;

  const top: NavItem[] = isLocalEditor
    ? editorPages(user?.editor).map((p) => ({ title: georgian ? p.georgian : p.title, href: p.href, icon: EDITOR_ICONS[p.right], exact: true, count: user?.editor?.waiting[p.right] }))
    : navItemsForRole(hqItems, user?.role);
  const analyticsTools = isLocalEditor
    ? []
    : navItemsForRole(
        HQ_ANALYTICS_TOOLS.filter((tool) => canSeeTool(tool, user?.email)).map((tool) => ({
          title: tool.title,
          href: tool.href,
          icon: tool.icon,
          exact: tool.exact,
        })),
        user?.role
      );
  const groups = isLocalEditor
    ? []
    : navGroupsForRole(departmentGroups(user?.email, t), user?.role)
        .map((group) => ({ ...group, children: navItemsForRole(group.children, user?.role) }))
        .filter((group) => group.children.length > 0);
  const inAnalytics = analyticsTools.some((i) => isItemActive(pathname, i));
  const analyticsExpanded = openGroups.analytics ?? inAnalytics;
  const name = user?.nickname || user?.email || 'Signed in';
  const initial = (user?.nickname || user?.email || '?').trim()[0]?.toUpperCase() ?? '?';

  // Below dialogs (z-50): a wide dialog, like a game preview, must cover the menu, not slide under it.
  return (
    <aside
      data-nav-wide={variant === 'drawer' ? '' : undefined}
      data-nav-narrow={variant === 'rail' && narrow ? '' : undefined}
      className={cn('flex flex-col bg-ink text-slate-300', variant === 'drawer' ? 'h-full w-full' : 'sticky top-0 z-40 hidden h-screen w-20 shrink-0 md:flex navwide:w-64')}
    >
      <div className="flex shrink-0 flex-col items-center navwide:flex-row">
        <Link
          href={role === 'partner_staff' ? FREECROCO_ROOT : isLocalEditor ? editorHome(user?.editor) ?? NO_ACCESS : '/hq'}
          aria-label="QuizBall HQ home"
          className="flex h-16 min-w-0 items-center justify-center gap-3 px-3 navwide:flex-1 navwide:justify-start navwide:gap-2 navwide:pl-4 navwide:pr-0"
        >
          <Image src="/assets/brand/quizball-logo.webp" alt="QuizBall" width={181} height={148} priority className="h-9 w-auto object-contain navwide:h-8" />
          <span className="hidden leading-tight navwide:block">
            <span className="block font-display text-[15px] font-semibold tracking-tight text-white">QuizBall HQ</span>
            <span className="block whitespace-nowrap text-[11px] font-medium text-slate-500">
              {isAdmin ? 'Run by agents, steered by us' : isLocalEditor ? (georgian ? 'რედაქტორი' : 'Editor') : t('Partner workspace')}
            </span>
          </span>
        </Link>
        {/* On smaller screens the menu is narrow anyway. */}
        {variant === 'rail' && (
          <button type="button" onClick={toggle} title={toggleLabel} aria-label={toggleLabel} aria-expanded={!narrow} className="hidden size-8 shrink-0 place-items-center rounded-md text-slate-500 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-brand lg:grid navwide:mr-2 navwide:size-7">
            <ToggleIcon className="size-4" aria-hidden />
          </button>
        )}
      </div>

      <nav className="scrollbar-hide flex-1 overflow-y-auto px-3 pb-4" aria-label="CMS navigation">
        {top.length > 0 && (
          <div className="space-y-0.5 pt-2">
            {top.map((item) => {
              if (item.href === '/analytics' && analyticsTools.length > 0) {
                return (
                  <div key={item.href}>
                    <div className={cn('group', ROW, inAnalytics ? ROW_ACTIVE : ROW_IDLE)}>
                      <Link href={item.href} title={item.title} className="flex h-full min-w-0 flex-1 items-center justify-center gap-3 px-3 navwide:justify-start">
                        {item.icon && <item.icon className={cn('size-4 shrink-0', inAnalytics ? 'text-brand' : 'text-slate-400 group-hover:text-white')} aria-hidden />}
                        <span className="hidden min-w-0 flex-1 truncate navwide:block">{item.title}</span>
                      </Link>
                      <button
                        type="button"
                        aria-label={`${analyticsExpanded ? 'Collapse' : 'Expand'} ${item.title}`}
                        aria-expanded={analyticsExpanded}
                        onClick={() => setOpenGroups((prev) => ({ ...prev, analytics: !analyticsExpanded }))}
                        className="mr-1 hidden h-11 w-11 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-white/10 hover:text-white md:h-7 md:w-7 navwide:grid"
                      >
                        <ChevronRight className={cn('size-4 transition', analyticsExpanded && 'rotate-90')} />
                      </button>
                    </div>
                    {analyticsExpanded && (
                      <div className="mt-0.5 hidden space-y-0.5 pb-1 pl-5 navwide:block">
                        {analyticsTools.map((sub) => (
                          <SubLink key={sub.href} item={sub} active={isItemActive(pathname, sub)} />
                        ))}
                      </div>
                    )}
                    {inAnalytics && (
                      <div className="space-y-1 pb-2 pt-1 navwide:hidden">
                        {analyticsTools.map((sub) => (
                          <RailLink key={sub.href} item={sub} active={isItemActive(pathname, sub)} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <div key={item.href}>
                  <NavLink item={item} active={isItemActive(pathname, item)} />
                </div>
              );
            })}
          </div>
        )}

        {groups.length > 0 && (
          <div className="space-y-0.5">
            {isAdmin ? <p className={GROUP_LABEL}>{t('Departments')}</p> : <div className="pt-2" />}
            {groups.map((group) => {
              const containsActive = group.children.some((c) => isItemActive(pathname, c)) || group.routes.some((r) => matches(pathname, r));
              const expanded = openGroups[group.key] ?? containsActive;
              const headerHref = group.children[0].href;

              return (
                <div key={group.key}>
                  <div className={cn('group', ROW, containsActive ? ROW_ACTIVE : ROW_IDLE)}>
                    <Link href={headerHref} title={group.title} className="flex h-full min-w-0 flex-1 items-center justify-center gap-3 px-3 navwide:justify-start">
                      <group.icon className={cn('size-4 shrink-0', group.tint)} aria-hidden />
                      <span className="hidden min-w-0 flex-1 truncate navwide:block">{group.title}</span>
                    </Link>
                    {group.children.length > 1 && (
                      <button
                        type="button"
                        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${group.title}`}
                        aria-expanded={expanded}
                        onClick={() => setOpenGroups((prev) => ({ ...prev, [group.key]: !expanded }))}
                        className="mr-1 hidden h-11 w-11 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-white/10 hover:text-white md:h-7 md:w-7 navwide:grid"
                      >
                        <ChevronRight className={cn('size-4 transition', expanded && 'rotate-90')} />
                      </button>
                    )}
                  </div>

                  {expanded && group.children.length > 1 && (
                    <div className="mt-0.5 hidden space-y-0.5 pb-1 pl-5 navwide:block">
                      {group.children.map((item) => (
                        <SubLink key={item.href} item={item} active={isItemActive(pathname, item)} />
                      ))}
                    </div>
                  )}

                  {/* Narrow menu: the active group's pages as icons. */}
                  {containsActive && group.children.length > 1 && (
                    <div className="space-y-1 pb-2 pt-1 navwide:hidden">
                      {group.children.map((item) => (
                        <RailLink key={item.href} item={item} active={isItemActive(pathname, item)} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </nav>

      {/* Who is signed in, and the way out. */}
      <div className="flex shrink-0 flex-col items-center justify-center gap-2 border-t border-white/10 px-3 py-3 navwide:flex-row navwide:justify-start navwide:gap-3 navwide:px-4">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand" aria-hidden>
          {initial}
        </span>
        <span className="hidden min-w-0 flex-1 leading-tight navwide:block">
          <span className="block truncate text-[13px] font-semibold text-white">{name}</span>
          <span className="block truncate text-[11px] text-slate-500">
            {isAdmin ? 'Admin' : isLocalEditor ? (georgian ? 'რედაქტორი' : 'Editor') : t('Freecroco staff member')}
          </span>
        </span>
        <button
          type="button"
          onClick={() => logout()}
          title={t('Log out')}
          aria-label={t('Log out')}
          className="grid size-11 shrink-0 place-items-center rounded-md text-slate-500 transition hover:bg-white/10 hover:text-white md:size-8"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </aside>
  );
}

/** A page as an icon, for the collapsed rail. */
function RailLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon ?? LayoutDashboard;
  return (
    <Link
      href={item.href}
      title={item.title}
      aria-label={item.title}
      className={cn('mx-auto grid size-9 place-items-center rounded-lg transition', active ? 'bg-white/15 text-white' : 'text-slate-500 hover:bg-white/5 hover:text-white')}
    >
      <Icon className="size-4" />
    </Link>
  );
}

function SubLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      className={cn(
        'flex h-11 items-center gap-2.5 rounded-md border-l px-3 text-[13px] font-medium transition md:h-8',
        active ? 'border-brand bg-white/10 text-white' : 'border-white/10 text-slate-400 hover:bg-white/5 hover:text-white'
      )}
    >
      {item.icon ? <item.icon className="size-3.5 shrink-0" /> : <span className="size-3.5 shrink-0 text-center text-[10px]">•</span>}
      <span className="truncate">{item.title}</span>
    </Link>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon ?? LayoutDashboard;
  return (
    <Link
      href={item.href}
      title={item.hint ? `${item.title} — ${item.hint}` : item.title}
      aria-label={item.count ? `${item.title}, ${item.count} waiting` : item.title}
      className={cn('relative justify-center gap-3 px-3 navwide:justify-start', ROW, active ? ROW_ACTIVE : ROW_IDLE)}
    >
      {active && <span className="absolute inset-y-2 left-0 hidden w-0.5 rounded-full bg-brand navwide:block" aria-hidden />}
      <Icon className={cn('size-4 shrink-0', active && 'text-brand')} />
      <span className="hidden min-w-0 flex-1 truncate navwide:block">{item.title}</span>
      {Boolean(item.count) && <span className="shrink-0 rounded-full bg-brand px-1.5 text-[11px] font-semibold leading-5 tabular-nums text-ink max-md:static">{item.count! > 999 ? '999+' : item.count}</span>}
    </Link>
  );
}
