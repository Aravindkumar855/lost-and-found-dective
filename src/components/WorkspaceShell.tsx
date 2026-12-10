import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  ChevronRight,
  Compass,
  FilePlus2,
  Home,
  LayoutDashboard,
  Menu,
  PackageCheck,
  QrCode,
  Search,
  Settings,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { useSmoothScroll } from '../context/SmoothScrollContext';
import type { AppView } from '../types/findit';
import { BrandMark } from './ui/DesignSystem';
import { EXPO_EASE, SMOOTH_SPRING } from './ui/MotionPrimitives';

const VIEW_BREADCRUMBS: Record<AppView, { section: string; label: string }> = {
  landing: { section: 'Lost & Found Detective', label: 'Home' },
  dashboard: { section: 'Workspace', label: 'Detective Dashboard' },
  discover: { section: 'Workspace', label: 'Discover Items' },
  'item-detail': { section: 'Discover Items', label: 'Item Details' },
  map: { section: 'Workspace', label: 'Location Radar' },
  'report-lost': { section: 'Reporting', label: 'Report Lost Item' },
  'report-found': { section: 'Reporting', label: 'Report Found Item' },
  tags: { section: 'Protection', label: 'Safe-Return Smart Tags' },
  settings: { section: 'Account', label: 'Profile & Settings' },
  admin: { section: 'Administration', label: 'Admin Console' },
  'not-found': { section: 'Lost & Found Detective', label: 'Page Not Found' },
};

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const {
    view,
    setView,
    currentUser,
    isFirebaseAuthenticated,
    notifications,
    matches,
    moderationQueue,
    setAuthModalOpen,
    setNotificationDrawerOpen,
    setDiscoverTypeFilter,
  } = useFindIt();

  const { scrollToTop } = useSmoothScroll();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const isVerifiedAdmin = isFirebaseAuthenticated && currentUser.role === 'admin';

  const unreadCount = notifications.filter(
    (n) => !n.read && (n.userId === currentUser.userId || isVerifiedAdmin)
  ).length;

  const openModCount = moderationQueue.filter((m) => m.status === 'open').length;

  const handleNav = (next: AppView) => {
    if (next === 'discover') setDiscoverTypeFilter('all');
    setView(next);
    setMobileSidebarOpen(false);
    scrollToTop(true);
  };

  const navGroups: Array<{
    title: string;
    items: Array<{ id: AppView; label: string; icon: React.ReactNode; count?: number }>;
  }> = [
    {
      title: 'Workspace',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard & Matches',
          icon: <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />,
          count: matches.length,
        },
        {
          id: 'discover',
          label: 'Discover Items',
          icon: <Search className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'map',
          label: 'Location Radar',
          icon: <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
      ],
    },
    {
      title: 'Reporting & Protection',
      items: [
        {
          id: 'report-lost',
          label: 'Report Lost Item',
          icon: <FilePlus2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'report-found',
          label: 'Report Found Item',
          icon: <PackageCheck className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        {
          id: 'tags',
          label: 'Smart QR Tags',
          icon: <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
      ],
    },
    {
      title: 'Account',
      items: [
        {
          id: 'settings',
          label: 'Profile & Settings',
          icon: <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />,
        },
        ...(isVerifiedAdmin
          ? [
              {
                id: 'admin' as AppView,
                label: 'Admin Console',
                icon: <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />,
                count: openModCount > 0 ? openModCount : undefined,
              },
            ]
          : []),
      ],
    },
  ];

  const crumb = VIEW_BREADCRUMBS[view] || VIEW_BREADCRUMBS.dashboard;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1120] text-slate-200 select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className="focus-visible:outline-2 rounded-lg"
          aria-label="Back to Lost & Found Detective Homepage"
        >
          <BrandMark dark />
        </button>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav
        aria-label="Workspace Sidebar Navigation"
        data-lenis-prevent
        className="flex-1 overflow-y-auto px-3 py-5 space-y-6"
      >
        {navGroups.map((group) => (
          <div key={group.title}>
            <p className="px-3 mb-2 text-[11px] font-medium text-slate-400">{group.title}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  view === item.id || (view === 'item-detail' && item.id === 'discover');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.id)}
                    className={`relative w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                      active
                        ? 'text-white font-semibold'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.06] font-medium'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: 'spring', ...SMOOTH_SPRING }}
                        className="absolute inset-0 rounded-lg bg-[#4F46E5]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2.5 min-w-0 truncate">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span
                        className={`relative z-10 text-xs font-mono tabular-nums shrink-0 ${
                          active ? 'text-indigo-100' : 'text-slate-400'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Quick Home Return */}
        <div className="pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={() => handleNav('landing')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Back to Public Homepage</span>
          </button>
        </div>
      </nav>

      {/* Account Footer */}
      <div className="p-3 border-t border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="w-full p-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] transition-colors flex items-center gap-3 text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-[#312E81] text-indigo-100 flex items-center justify-center text-xs font-bold shrink-0">
            {currentUser.name
              .split(/\s+/)
              .map((w) => w.replace(/[^a-zA-Z0-9]/g, '')[0])
              .filter(Boolean)
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">{currentUser.name}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {isFirebaseAuthenticated
                ? currentUser.role === 'admin'
                  ? 'Verified Admin'
                  : 'Google Account'
                : 'Demo Member'}
            </p>
          </div>
          <UserCheck className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0B1120]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen border-r border-slate-200/70">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar (renders above toast notifications) */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[60] lg:hidden flex bg-[#0B1120]/50 backdrop-blur-[2px]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileSidebarOpen(false);
            }}
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.28, ease: EXPO_EASE }}
              className="w-72 max-w-[85vw] h-full shadow-2xl"
            >
              {sidebarContent}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact SaaS Top Context Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open workspace menu"
              className="lg:hidden w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline truncate">{crumb.section}</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 hidden sm:inline shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[#0B1120] truncate">{crumb.label}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {view !== 'report-lost' && (
              <button
                type="button"
                onClick={() => handleNav('report-lost')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Report Lost
              </button>
            )}

            <button
              type="button"
              onClick={() => setNotificationDrawerOpen(true)}
              aria-label={`Open notifications (${unreadCount} unread)`}
              className="relative w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center transition-colors shrink-0"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#4F46E5] text-white text-[11px] font-semibold font-mono tabular-nums flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Main Scroll Viewport with safe bottom clearance for floating AI Detective button */}
        <main className="flex-1 min-w-0 pb-24">{children}</main>
      </div>
    </div>
  );
}
