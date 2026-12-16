'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { liveQuery } from 'dexie';
import {
  LayoutGrid,
  Home,
  ListOrdered,
  Users,
  History,
  BarChart3,
  Settings,
  Tv,
  ArrowLeft,
  QrCode,
  Radio,
  MoreHorizontal,
  PanelLeftOpen,
  PanelLeftClose,
  Lock,
} from 'lucide-react';
import { getSidebarCounts, type SidebarCounts } from './sidebarService';

const SIDEBAR_EXPANDED_STORAGE_KEY = 'pickleq.sidebar.expanded';
const SIDEBAR_EXPANDED_EVENT = 'pickleq:sidebar-expanded';

function subscribeSidebarExpanded(callback: () => void): () => void {
  window.addEventListener('storage', callback);
  window.addEventListener(SIDEBAR_EXPANDED_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(SIDEBAR_EXPANDED_EVENT, callback);
  };
}

function getSidebarExpandedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_EXPANDED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getSidebarExpandedServerSnapshot(): boolean {
  return false;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: 'courts' | 'queue';
  requiresPin?: boolean;
}

const PRIMARY_ITEMS: NavItem[] = [
  { label: 'Courts', href: '', icon: LayoutGrid, badge: 'courts' },
  { label: 'Queue', href: '/queue', icon: ListOrdered, badge: 'queue' },
  { label: 'Players', href: '/players', icon: Users },
  { label: 'Summary', href: '/summary', icon: BarChart3 },
];

const SECONDARY_ITEMS: NavItem[] = [
  { label: 'Lobby', href: '/lobby', icon: Home },
  { label: 'Check-In', href: '/check-in', icon: QrCode },
  { label: 'Link Devices', href: '/link', icon: Radio },
  { label: 'Show', href: '/show', icon: Tv },
  { label: 'History', href: '/history', icon: History },
];

const EXPANDED_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Play',
    items: [
      { label: 'Courts', href: '', icon: LayoutGrid, badge: 'courts' },
      { label: 'Queue', href: '/queue', icon: ListOrdered, badge: 'queue' },
      { label: 'Players', href: '/players', icon: Users },
    ],
  },
  {
    title: 'Venue & Devices',
    items: [
      { label: 'Lobby', href: '/lobby', icon: Home },
      { label: 'Check-In', href: '/check-in', icon: QrCode },
      { label: 'Link Devices', href: '/link', icon: Radio },
      { label: 'Show', href: '/show', icon: Tv },
    ],
  },
  {
    title: 'Recap & Admin',
    items: [
      { label: 'Summary', href: '/summary', icon: BarChart3 },
      { label: 'History', href: '/history', icon: History },
      { label: 'Settings', href: '/settings', icon: Settings, requiresPin: true },
    ],
  },
];

interface SessionSidebarProps {
  sessionId: string;
  sessionName?: string;
  status?: string;
}

function renderBadge(
  badge: NavItem['badge'],
  counts: SidebarCounts,
  compact: boolean
): React.ReactNode {
  if (badge === 'courts') {
    const hasActive = counts.activeCourts > 0;
    return (
      <span
        data-testid="sidebar-courts-badge"
        className={`rounded-full font-bold tabular-nums leading-none ${
          compact
            ? 'absolute -top-1 -right-2 px-1 py-0.5 text-[9px]'
            : 'ml-auto px-1.5 py-0.5 text-[10px]'
        } ${
          hasActive
            ? 'bg-volt text-obsidian-dark'
            : 'bg-card-surface text-text-secondary border border-card-border'
        }`}
      >
        {counts.activeCourts}/{counts.totalCourts}
      </span>
    );
  }
  if (badge === 'queue') {
    const hasWaiting = counts.waitingPlayers > 0;
    return (
      <span
        data-testid="sidebar-queue-badge"
        className={`rounded-full font-bold tabular-nums leading-none ${
          compact
            ? 'absolute -top-1 -right-2 px-1.5 py-0.5 text-[9px]'
            : 'ml-auto px-1.5 py-0.5 text-[10px]'
        } ${
          hasWaiting
            ? 'bg-cyan text-obsidian-dark'
            : 'bg-card-surface text-text-secondary border border-card-border'
        }`}
      >
        {counts.waitingPlayers}
      </span>
    );
  }
  return null;
}

export function SessionSidebar({ sessionId, sessionName, status }: SessionSidebarProps) {
  const pathname = usePathname();
  const base = `/sessions/${sessionId}`;

  const expanded = useSyncExternalStore(
    subscribeSidebarExpanded,
    getSidebarExpandedSnapshot,
    getSidebarExpandedServerSnapshot
  );
  const [moreOpenPath, setMoreOpenPath] = useState<string | null>(null);
  const [mobileMoreOpenPath, setMobileMoreOpenPath] = useState<string | null>(null);
  const moreOpen = moreOpenPath === pathname;
  const mobileMoreOpen = mobileMoreOpenPath === pathname;
  const [counts, setCounts] = useState<SidebarCounts>({
    activeCourts: 0,
    totalCourts: 0,
    waitingPlayers: 0,
  });

  const desktopMoreRef = useRef<HTMLDivElement>(null);
  const mobileMoreRef = useRef<HTMLDivElement>(null);

  // Subscribe to live court & queue counts via Dexie liveQuery
  useEffect(() => {
    if (!sessionId) return;
    const subscription = liveQuery(() => getSidebarCounts(sessionId)).subscribe({
      next: (nextCounts) => setCounts(nextCounts),
      error: (err) => console.error('Sidebar liveQuery error:', err),
    });
    return () => subscription.unsubscribe();
  }, [sessionId]);

  // Close popovers on outside click or Escape
  useEffect(() => {
    if (!moreOpen && !mobileMoreOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (moreOpen && desktopMoreRef.current && !desktopMoreRef.current.contains(target)) {
        setMoreOpenPath(null);
      }
      if (mobileMoreOpen && mobileMoreRef.current && !mobileMoreRef.current.contains(target)) {
        setMobileMoreOpenPath(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpenPath(null);
        setMobileMoreOpenPath(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen, mobileMoreOpen]);

  const toggleExpanded = () => {
    const next = !expanded;
    try {
      window.localStorage.setItem(SIDEBAR_EXPANDED_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(SIDEBAR_EXPANDED_EVENT));
    } catch {
      // Ignore storage access errors
    }
    setMoreOpenPath(null);
  };

  const isActive = (href: string) => {
    if (href === '') return pathname === base;
    return pathname === `${base}${href}`;
  };

  const isSecondaryActive = SECONDARY_ITEMS.some((item) => isActive(item.href));

  return (
    <>
      {/* Desktop / Tablet Sidebar (>=768px): 80px compact rail or 208px expanded grouped view */}
      <aside
        data-testid="session-sidebar"
        data-expanded={expanded ? 'true' : 'false'}
        className={`hidden md:flex shrink-0 h-screen bg-obsidian-dark border-r border-card-border flex-col py-3 transition-[width] duration-150 ${
          expanded ? 'w-52 px-3' : 'w-20 items-center px-2'
        }`}
      >
        {/* Logo → courts view */}
        <Link
          href={base}
          className={`mb-3 flex items-center gap-2.5 rounded-xl transition-colors ${
            expanded ? 'px-2 py-1.5 hover:bg-card-surface' : 'justify-center'
          }`}
          title="PaddleQ courts"
        >
          <span className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-volt text-obsidian-dark font-black text-lg">
            P
          </span>
          {expanded && (
            <div className="min-w-0">
              <div className="text-sm font-black tracking-tight text-white truncate">
                PaddleQ
              </div>
              {sessionName && (
                <div className="text-[10px] text-text-secondary truncate">
                  {sessionName}
                </div>
              )}
            </div>
          )}
        </Link>

        {/* Primary navigation */}
        {expanded ? (
          <nav
            aria-label="Session navigation"
            className="flex-1 overflow-y-auto space-y-4 pr-0.5"
          >
            {EXPANDED_GROUPS.map((group) => (
              <div key={group.title}>
                <div className="px-2 mb-1 text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                  {group.title}
                </div>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const active = isActive(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.label}
                        href={`${base}${item.href}`}
                        title={item.label}
                        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-medium transition-all ${
                          active
                            ? 'bg-volt/15 text-volt border border-volt/40'
                            : 'text-text-secondary hover:text-white hover:bg-card-surface border border-transparent'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                        {item.requiresPin && (
                          <Lock className="w-3 h-3 ml-auto shrink-0 text-text-secondary" />
                        )}
                        {renderBadge(item.badge, counts, false)}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        ) : (
          <nav
            aria-label="Session navigation"
            className="flex-1 flex flex-col items-center gap-1.5 w-full"
          >
            {PRIMARY_ITEMS.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={`${base}${item.href}`}
                  title={item.label}
                  className={`w-full py-1.5 px-1 flex flex-col items-center justify-center gap-1 rounded-xl transition-all ${
                    active
                      ? 'bg-volt/15 text-volt border border-volt/40'
                      : 'text-text-secondary hover:text-white hover:bg-card-surface border border-transparent'
                  }`}
                >
                  <div className="relative flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                    {renderBadge(item.badge, counts, true)}
                  </div>
                  <span className="text-[10px] leading-tight font-medium tracking-tight">
                    {item.label}
                  </span>
                </Link>
              );
            })}

            {/* More popover trigger */}
            <div ref={desktopMoreRef} className="relative w-full">
              <button
                type="button"
                onClick={() => setMoreOpenPath((prev) => (prev === pathname ? null : pathname))}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                title="More"
                className={`w-full py-1.5 px-1 flex flex-col items-center justify-center gap-1 rounded-xl transition-all ${
                  moreOpen || isSecondaryActive
                    ? 'bg-volt/15 text-volt border border-volt/40'
                    : 'text-text-secondary hover:text-white hover:bg-card-surface border border-transparent'
                }`}
              >
                <MoreHorizontal className="w-5 h-5" />
                <span className="text-[10px] leading-tight font-medium tracking-tight">
                  More
                </span>
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  aria-label="More navigation"
                  className="absolute left-full top-0 ml-2 w-52 rounded-2xl bg-card-surface border border-card-border shadow-2xl p-2 z-50 space-y-1"
                >
                  {SECONDARY_ITEMS.map((item) => {
                    const active = isActive(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.label}
                        href={`${base}${item.href}`}
                        title={item.label}
                        role="menuitem"
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                          active
                            ? 'bg-volt/15 text-volt border border-volt/40'
                            : 'text-text-secondary hover:text-white hover:bg-obsidian-dark/60 border border-transparent'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>
        )}

        {/* Bottom utility area */}
        <div
          className={`mt-auto pt-2 border-t border-card-border/60 flex flex-col gap-1.5 w-full ${
            expanded ? '' : 'items-center'
          }`}
        >
          {!expanded && (
            <Link
              href={`${base}/settings`}
              title="Settings"
              className={`w-full py-1.5 px-1 flex flex-col items-center justify-center gap-1 rounded-xl transition-all ${
                isActive('/settings')
                  ? 'bg-volt/15 text-volt border border-volt/40'
                  : 'text-text-secondary hover:text-white hover:bg-card-surface border border-transparent'
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Settings className="w-5 h-5" />
                <Lock className="w-2.5 h-2.5 absolute -bottom-0.5 -right-1 text-text-secondary" />
              </div>
              <span className="text-[10px] leading-tight font-medium tracking-tight">
                Settings
              </span>
            </Link>
          )}

          <button
            type="button"
            onClick={toggleExpanded}
            title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            className={`w-full py-1.5 rounded-xl text-text-secondary hover:text-white hover:bg-card-surface border border-transparent transition-all flex items-center ${
              expanded ? 'px-2.5 gap-2.5 text-xs font-medium' : 'flex-col justify-center gap-1 px-1'
            }`}
          >
            {expanded ? (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" />
                <span>Collapse</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="w-5 h-5" />
                <span className="text-[10px] leading-tight font-medium tracking-tight">
                  Expand
                </span>
              </>
            )}
          </button>

          <div
            className={`flex items-center w-full ${
              expanded ? 'justify-between px-1' : 'flex-col gap-2'
            }`}
          >
            <Link
              href="/"
              title="All Sessions / Exit"
              className={`rounded-xl text-text-secondary hover:text-white hover:bg-card-surface border border-transparent transition-all flex items-center ${
                expanded
                  ? 'px-2 py-1.5 gap-2 text-xs font-medium'
                  : 'w-full py-1.5 flex-col justify-center gap-1'
              }`}
            >
              <ArrowLeft className={expanded ? 'w-4 h-4' : 'w-5 h-5'} />
              <span className={expanded ? 'text-xs' : 'text-[10px] leading-tight font-medium'}>
                Exit
              </span>
            </Link>

            {sessionName && (
              <span
                title={`${sessionName} (${status})`}
                data-testid="session-status-indicator"
                className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0"
                style={{ background: status === 'live' ? '#ccff00' : '#ff8a00' }}
              />
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Bottom Tab Bar (<768px): 56px */}
      <nav
        aria-label="Mobile session navigation"
        data-testid="mobile-bottom-bar"
        className="flex md:hidden fixed bottom-0 inset-x-0 h-14 z-40 bg-obsidian-dark border-t border-card-border items-center justify-around px-1"
      >
        {PRIMARY_ITEMS.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={`${base}${item.href}`}
              className={`flex-1 h-full flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
                active ? 'text-volt' : 'text-text-secondary hover:text-white'
              }`}
            >
              <div className="relative flex items-center justify-center">
                <Icon className="w-5 h-5" />
                {renderBadge(item.badge, counts, true)}
              </div>
              <span className="text-[10px] leading-tight font-medium">{item.label}</span>
            </Link>
          );
        })}

        <div ref={mobileMoreRef} className="relative flex-1 h-full">
          <button
            type="button"
            onClick={() => setMobileMoreOpenPath((prev) => (prev === pathname ? null : pathname))}
            aria-expanded={mobileMoreOpen}
            aria-haspopup="menu"
            className={`w-full h-full flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
              mobileMoreOpen || isSecondaryActive || isActive('/settings')
                ? 'text-volt'
                : 'text-text-secondary hover:text-white'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px] leading-tight font-medium">More</span>
          </button>

          {mobileMoreOpen && (
            <div
              role="menu"
              aria-label="Mobile more navigation"
              className="absolute bottom-16 right-1 w-52 rounded-2xl bg-card-surface border border-card-border shadow-2xl p-2 z-50 space-y-1"
            >
              {SECONDARY_ITEMS.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={`${base}${item.href}`}
                    role="menuitem"
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-volt/15 text-volt border border-volt/40'
                        : 'text-text-secondary hover:text-white hover:bg-obsidian-dark/60 border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              <div className="my-1 border-t border-card-border/70" />
              <Link
                href={`${base}/settings`}
                role="menuitem"
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive('/settings')
                    ? 'bg-volt/15 text-volt border border-volt/40'
                    : 'text-text-secondary hover:text-white hover:bg-obsidian-dark/60 border border-transparent'
                }`}
              >
                <Settings className="w-4 h-4 shrink-0" />
                <span>Settings</span>
                <Lock className="w-3.5 h-3.5 ml-auto text-text-secondary" />
              </Link>
              <Link
                href="/"
                role="menuitem"
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-text-secondary hover:text-white hover:bg-obsidian-dark/60"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Exit</span>
              </Link>
            </div>
          )}
        </div>
      </nav>
    </>
  );
}
