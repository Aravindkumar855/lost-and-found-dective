import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Loader2,
  Lock,
  LogOut,
  Shield,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { DEMO_USERS } from '../lib/demoSeed';
import type {
  ContactPreference,
  NotificationPreferences,
  PrivacySettings,
} from '../types/findit';

type SettingsSection = 'profile' | 'notifications' | 'privacy' | 'security';

const DEFAULT_NOTIF_PREFS: NotificationPreferences = {
  highConfidenceMatches: true,
  verificationRequests: true,
  recoveryUpdates: true,
  smartTagPings: true,
};

const DEFAULT_PRIVACY: PrivacySettings = {
  maskPublicName: true,
  approximateLocationOnly: true,
  allowInAppMessaging: true,
};

export function ProfileSettingsPage() {
  const {
    currentUser,
    blockedUserIds,
    isFirebaseAuthenticated,
    signInWithGoogle,
    signOutUser,
    switchDemoPersona,
    updateUserProfile,
    unblockUser,
    showToast,
  } = useFindIt();

  const [section, setSection] = useState<SettingsSection>('profile');

  // Profile state
  const [name, setName] = useState(currentUser.name);
  const [city, setCity] = useState(currentUser.city || 'Seattle');
  const [contactPreference, setContactPreference] = useState<ContactPreference>(
    currentUser.contactPreference || 'in_app'
  );

  // Notification preferences
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    currentUser.notificationPreferences || DEFAULT_NOTIF_PREFS
  );

  // Privacy preferences
  const [privacy, setPrivacy] = useState<PrivacySettings>(
    currentUser.privacySettings || DEFAULT_PRIVACY
  );

  const [saving, setSaving] = useState(false);

  // Keep form synchronized when switching personas or after sign-in
  useEffect(() => {
    setName(currentUser.name);
    setCity(currentUser.city || 'Seattle');
    setContactPreference(currentUser.contactPreference || 'in_app');
    setNotifPrefs(currentUser.notificationPreferences || DEFAULT_NOTIF_PREFS);
    setPrivacy(currentUser.privacySettings || DEFAULT_PRIVACY);
  }, [currentUser]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      showToast('error', 'Display name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile({
        name: name.trim(),
        city: city.trim() || 'Seattle',
        contactPreference,
      });
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUserProfile({ notificationPreferences: notifPrefs });
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save notification preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUserProfile({ privacySettings: privacy });
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to save privacy settings.');
    } finally {
      setSaving(false);
    }
  };

  const navItems: Array<{ id: SettingsSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'profile', label: 'User Profile', icon: User },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'privacy', label: 'Privacy Controls', icon: Lock },
    { id: 'security', label: 'Security & Access', icon: Shield },
  ];

  return (
    <div className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <p className="text-xs font-semibold text-[#4F46E5] mb-1">
          Account &amp; Safety Preferences · Persisted to Backend
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
          Profile &amp; Settings
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your identity, alert routing, privacy defaults, and blocked accounts across Lost &amp; Found Detective.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Settings Left Rail */}
        <nav
          aria-label="Settings sections"
          className="lg:col-span-3 surface-card p-2 grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-col gap-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center justify-center lg:justify-start gap-2 px-2.5 sm:px-3 py-2.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap lg:w-full text-left ${
                  active
                    ? 'bg-[#0B1120] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1120]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Settings Content Panel */}
        <div className="lg:col-span-9 surface-card p-6 sm:p-7">
          {section === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-[#0B1120] text-white font-bold text-lg flex items-center justify-center shrink-0">
                    {currentUser.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#0B1120]">{currentUser.name}</h2>
                    <p className="text-xs text-slate-500">
                      {currentUser.email} · <span className="capitalize font-medium text-[#4F46E5]">{currentUser.role}</span>
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  ID: {currentUser.userId}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="profileName" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                    Display Name
                  </label>
                  <input
                    id="profileName"
                    type="text"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="profileCity" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                    Default City / Campus Region
                  </label>
                  <input
                    id="profileCity"
                    type="text"
                    maxLength={80}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Seattle"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="profileContactPref" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                    Default Safe Handoff Contact Method
                  </label>
                  <select
                    id="profileContactPref"
                    value={contactPreference}
                    onChange={(e) => setContactPreference(e.target.value as ContactPreference)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                  >
                    <option value="in_app">In-App Secure Messaging (Recommended)</option>
                    <option value="campus_desk">Campus / Transit Desk Handoff</option>
                    <option value="email_relay">Privacy-Safe Email Relay</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-start sm:justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Save Profile Changes
                </button>
              </div>
            </form>
          )}

          {section === 'notifications' && (
            <form onSubmit={handleSaveNotifications} className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#0B1120]">Notification Preferences</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Control which recovery milestones trigger alerts in your inbox.
                </p>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {(
                  [
                    {
                      key: 'highConfidenceMatches',
                      title: 'AI Match Discovery Alerts',
                      desc: 'Notify immediately when Lost & Found Detective discovers a high or medium confidence candidate match.',
                    },
                    {
                      key: 'verificationRequests',
                      title: 'Ownership Verification Updates',
                      desc: 'Notify when verification questions are generated, scored, or approved by a moderator.',
                    },
                    {
                      key: 'recoveryUpdates',
                      title: 'Recovery Timeline & Dual-PIN Escrow',
                      desc: 'Notify on handoff schedule changes, Handshake PIN confirmations, and case closures.',
                    },
                    {
                      key: 'smartTagPings',
                      title: 'Safe-Return Smart Tag Pings',
                      desc: 'Notify immediately if someone scans your printable QR tag and leaves a safe location ping.',
                    },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-4 p-4 cursor-pointer hover:bg-slate-50/70"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#0B1120]">{item.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifPrefs[item.key]}
                      onChange={(e) =>
                        setNotifPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5]"
                    />
                  </label>
                ))}
              </div>

              <div className="pt-2 flex justify-start sm:justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Save Notification Preferences
                </button>
              </div>
            </form>
          )}

          {section === 'privacy' && (
            <form onSubmit={handleSavePrivacy} className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#0B1120]">Privacy &amp; Data Protection</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lost &amp; Found Detective strips private identifying details, storage notes, and personal emails from public endpoints by default.
                </p>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {(
                  [
                    {
                      key: 'maskPublicName',
                      title: 'Mask Display Name on Public Listings',
                      desc: 'Show only a privacy-safe alias on public catalogs and printable flyers.',
                    },
                    {
                      key: 'approximateLocationOnly',
                      title: 'Approximate Zone Projection Only',
                      desc: 'Blur exact street coordinates to approximate neighborhood or campus building radii.',
                    },
                    {
                      key: 'allowInAppMessaging',
                      title: 'Enable In-App Secure Messaging',
                      desc: 'Allow verified counterparts to coordinate safe campus or public desk handoffs without exposing email or phone.',
                    },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-4 p-4 cursor-pointer hover:bg-slate-50/70"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#0B1120]">{item.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={privacy[item.key]}
                      onChange={(e) =>
                        setPrivacy((prev) => ({ ...prev, [item.key]: e.target.checked }))
                      }
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5]"
                    />
                  </label>
                ))}
              </div>

              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Server-side authorization always protects withheld ownership secrets and 6-digit Handshake PINs regardless of display preferences.
                </span>
              </div>

              <div className="pt-2 flex justify-start sm:justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Save Privacy Controls
                </button>
              </div>
            </form>
          )}

          {section === 'security' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#0B1120]">Security &amp; Session Access</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage your authentication session, test demo roles, or unblock previously restricted users.
                </p>
              </div>

              {/* Active Session Box */}
              <div className="p-5 rounded-xl border border-slate-200 bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#4F46E5]">
                    {isFirebaseAuthenticated ? 'Verified Google Session' : 'Isolated Demo Session'}
                  </p>
                  <p className="text-sm font-bold text-[#0B1120] mt-0.5">
                    {isFirebaseAuthenticated
                      ? `${currentUser.name} (${currentUser.email})`
                      : `${currentUser.name} (${
                          currentUser.email.endsWith('@demo.findit.ai')
                            ? currentUser.email
                            : 'guest@demo.findit.ai'
                        })`}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Role:{' '}
                    <span className="capitalize font-medium text-[#0B1120]">
                      {isFirebaseAuthenticated ? currentUser.role : 'user'}
                    </span>{' '}
                    · {isFirebaseAuthenticated ? 'Cloud Firestore sync active' : 'Isolated mock sandbox active'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isFirebaseAuthenticated ? (
                    <button
                      type="button"
                      onClick={() => signInWithGoogle()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Sign In with Google
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => signOutUser()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      Sign Out
                    </button>
                  )}
                </div>
              </div>

              {/* Isolated Demo Persona Switcher */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Isolated Demo Personas (Standard User Only)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {DEMO_USERS.map((u) => {
                    const active = !isFirebaseAuthenticated && currentUser.userId === u.userId;
                    return (
                      <button
                        key={u.userId}
                        type="button"
                        onClick={() => switchDemoPersona(u.userId)}
                        className={`text-left p-3 rounded-xl border transition-colors ${
                          active
                            ? 'border-[#4F46E5] bg-indigo-50/70'
                            : 'border-slate-200 hover:border-[#4F46E5] bg-white'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#0B1120] truncate">{u.name}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">{u.email}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">Standard Demo User</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Blocked Users Management */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0B1120]">
                    Blocked Users ({blockedUserIds.length})
                  </h3>
                </div>
                {blockedUserIds.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    You have not blocked any accounts. Users blocked from secure match messaging appear here.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {blockedUserIds.map((uid, idx) => (
                      <div
                        key={uid}
                        className="p-3 rounded-lg border border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-3"
                      >
                        <span className="font-mono text-xs text-[#0B1120]">
                          Blocked Member #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => unblockUser(uid)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0B1120] bg-white border border-slate-200 hover:border-slate-300 rounded-lg"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
