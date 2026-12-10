import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, CheckCheck, RefreshCw, X } from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { formatRelativeDate } from '../lib/workflow';
import { EXPO_EASE } from './ui/MotionPrimitives';

type NotifCategoryFilter = 'all' | 'match' | 'verification' | 'recovery';

export function NotificationDrawer() {
  const {
    notificationDrawerOpen,
    setNotificationDrawerOpen,
    notifications,
    currentUser,
    markNotificationRead,
    markAllNotificationsRead,
    refreshState,
    setSelectedMatchId,
    setView,
  } = useFindIt();

  const [category, setCategory] = useState<NotifCategoryFilter>('all');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!notificationDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotificationDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [notificationDrawerOpen, setNotificationDrawerOpen]);

  const userNotifications = useMemo(() => {
    return notifications
      .filter((n) => n.userId === currentUser.userId || currentUser.role === 'admin')
      .filter((n) => {
        if (category === 'all') return true;
        if (category === 'match') return n.type.includes('match') || n.type.includes('tag');
        if (category === 'verification') return n.type.includes('verification');
        if (category === 'recovery') return n.type.includes('recovery') || n.type.includes('handoff') || n.type.includes('message');
        return true;
      });
  }, [notifications, currentUser, category]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshState();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <AnimatePresence>
      {notificationDrawerOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notif-drawer-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex justify-end bg-[#0B1120]/45 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNotificationDrawerOpen(false);
          }}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.3, ease: EXPO_EASE }}
            className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col shadow-2xl"
          >
        <div className="px-5 py-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
              <h2 id="notif-drawer-title" className="text-base font-bold text-[#0B1120]">
                Notifications
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                aria-label="Refresh notifications"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#4F46E5]' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#4F46E5] hover:bg-indigo-50 rounded-lg"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Mark all read
              </button>
              <button
                type="button"
                onClick={() => setNotificationDrawerOpen(false)}
                aria-label="Close notifications"
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'match', label: 'Matches' },
                { id: 'verification', label: 'Verification' },
                { id: 'recovery', label: 'Recovery' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  category === tab.id
                    ? 'bg-white text-[#0B1120] shadow-2xs'
                    : 'text-slate-600 hover:text-[#0B1120]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div data-lenis-prevent className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {userNotifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No notifications in this category yet. Match discoveries, verification updates, and recovery alerts appear here.
            </div>
          ) : (
            userNotifications.map((n) => (
              <div
                key={n.notificationId}
                className={`p-4 transition-colors ${n.read ? 'bg-white' : 'bg-indigo-50/45'}`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 mb-1">
                  <span className="capitalize font-semibold text-[#4F46E5] flex items-center gap-1.5">
                    {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5]" />}
                    {n.type.replace(/_/g, ' ')}
                  </span>
                  <span className="font-mono">{formatRelativeDate(n.createdAt)}</span>
                </div>
                <p className="text-sm font-semibold text-[#0B1120]">{n.title}</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                <div className="mt-2.5 flex items-center gap-3">
                  {n.relatedMatchId && (
                    <button
                      type="button"
                      onClick={() => {
                        markNotificationRead(n.notificationId);
                        setSelectedMatchId(n.relatedMatchId!);
                        setNotificationDrawerOpen(false);
                        setView('dashboard');
                      }}
                      className="text-xs font-semibold text-[#4F46E5] hover:underline"
                    >
                      Open Investigation →
                    </button>
                  )}
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(n.notificationId)}
                      className="text-xs text-slate-500 hover:text-[#0B1120]"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
