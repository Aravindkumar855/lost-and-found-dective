import React, { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Info, XCircle } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FindItProvider, useFindIt } from './context/FindItContext';
import { SmoothScrollProvider, useSmoothScroll } from './context/SmoothScrollContext';
import { EXPO_EASE, ScrollProgressRail } from './components/ui/MotionPrimitives';
import { Navbar } from './components/Navbar';
import { WorkspaceShell } from './components/WorkspaceShell';
import { LandingPage } from './components/LandingPage';
import { ItemDiscoveryPage } from './components/ItemDiscoveryPage';
import { ItemDetailPage } from './components/ItemDetailPage';
import { ReportItemForm } from './components/ReportItemForm';
import { DetectiveDashboard } from './components/DetectiveDashboard';
import { LocationMapExplorer } from './components/LocationMapExplorer';
import { SmartTagsVault } from './components/SmartTagsVault';
import { ProfileSettingsPage } from './components/ProfileSettingsPage';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { DetectiveAssistant } from './components/DetectiveAssistant';
import { NotFoundPage } from './components/NotFoundPage';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

function FindItShell({ mapsQuotaExceeded }: { mapsQuotaExceeded: boolean }) {
  const { view, toast } = useFindIt();
  const { scrollToTop } = useSmoothScroll();

  useEffect(() => {
    scrollToTop(true);
  }, [view, scrollToTop]);

  const renderWorkspaceView = () => {
    switch (view) {
      case 'discover':
        return <ItemDiscoveryPage />;
      case 'item-detail':
        return <ItemDetailPage />;
      case 'report-lost':
        return <ReportItemForm key="report-lost" mode="lost" />;
      case 'report-found':
        return <ReportItemForm key="report-found" mode="found" />;
      case 'dashboard':
        return <DetectiveDashboard />;
      case 'map':
        return <LocationMapExplorer />;
      case 'tags':
        return <SmartTagsVault />;
      case 'settings':
        return <ProfileSettingsPage />;
      case 'admin':
        return <AdminPanel />;
      default:
        return <DetectiveDashboard />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1120]">
      <ScrollProgressRail />

      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {view === 'landing' ? (
        <>
          <Navbar />
          <main className="flex-1">
            <LandingPage />
          </main>
        </>
      ) : view === 'not-found' ? (
        <>
          <Navbar />
          <main className="flex-1">
            <NotFoundPage />
          </main>
        </>
      ) : (
        <WorkspaceShell>
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EXPO_EASE }}
            >
              {renderWorkspaceView()}
            </motion.div>
          </AnimatePresence>
        </WorkspaceShell>
      )}

      <AuthModal />
      <NotificationDrawer />
      <DetectiveAssistant />

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.message}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.2, ease: EXPO_EASE }}
            className={`fixed top-20 right-4 sm:right-6 z-40 max-w-sm px-4 py-3 rounded-xl border text-sm font-medium shadow-lg flex items-start gap-2.5 ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : toast.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-950'
                  : 'bg-white border-slate-200 text-[#0B1120]'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
            ) : toast.type === 'error' ? (
              <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <Info className="w-4 h-4 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const content = (
    <SmoothScrollProvider>
      <FindItProvider>
        <FindItShell mapsQuotaExceeded={mapsQuotaExceeded} />
      </FindItProvider>
    </SmoothScrollProvider>
  );

  return (
    <ErrorBoundary>
      {GOOGLE_MAPS_API_KEY ? (
        <APIProvider
          apiKey={GOOGLE_MAPS_API_KEY}
          libraries={['places', 'marker', 'maps']}
          language="en"
          region="US"
        >
          {content}
        </APIProvider>
      ) : (
        content
      )}
    </ErrorBoundary>
  );
}

