import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LogOut, User, X } from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { DEMO_USERS } from '../lib/demoSeed';
import { EXPO_EASE } from './ui/MotionPrimitives';

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    isFirebaseAuthenticated,
    currentUser,
    signInWithGoogle,
    signOutUser,
    switchDemoPersona,
  } = useFindIt();

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen, setAuthModalOpen]);

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1120]/50 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAuthModalOpen(false);
          }}
        >
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.24, ease: EXPO_EASE }}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl"
          >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-bold text-[#0B1120]">
              Account &amp; Role Access
            </h2>
            <p className="text-xs text-slate-500">
              Sign in with Google via Firebase Auth or evaluate roles in Demo Mode.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            aria-label="Close account modal"
            className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Firebase Authentication
            </h3>
            {isFirebaseAuthenticated ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                <div>
                  <p className="text-sm font-bold text-[#0B1120]">{currentUser.name}</p>
                  <p className="text-xs text-slate-600">{currentUser.email}</p>
                  <p className="text-xs font-semibold text-[#059669] capitalize mt-0.5">
                    Role: {currentUser.role} · Cloud Firestore Sync Active
                  </p>
                </div>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors"
                >
                  Continue with Google (Firebase Auth)
                </button>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Google Sign-In uses Firebase Authentication with verified tokens — passwords are never stored and private item secrets stay isolated.
                </p>
              </div>
            )}
          </div>

          <div className="pt-5 border-t border-slate-200 space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Isolated Demo Mode Personas
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Evaluate claimant and finder workflows using isolated mock accounts. Administrative actions require a verified Firebase Admin account.
              </p>
            </div>

            <div className="space-y-2">
              {DEMO_USERS.map((u) => {
                const active = !isFirebaseAuthenticated && currentUser.userId === u.userId;
                return (
                  <button
                    key={u.userId}
                    type="button"
                    onClick={() => switchDemoPersona(u.userId)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-indigo-50/70 border-[#4F46E5] text-[#0B1120]'
                        : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <User className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{u.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {u.email} · Standard Demo User
                        </p>
                      </div>
                    </div>
                    {active && (
                      <span className="text-xs font-semibold text-[#4F46E5] shrink-0">Active</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
