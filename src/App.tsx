import React, { Suspense, lazy, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { Loader2, AlertCircle, Sparkles, X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/layout/Navbar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { Hero } from './components/hero/Hero';
import { TrustFeatures } from './components/features/TrustFeatures';
import { DiscoverySection } from './components/discovery/DiscoverySection';
import { OurFounders } from './components/about/OurFounders';
import { Footer } from './components/layout/Footer';
import { Toast } from './components/ui/Toast';
import { ScrollProgressBar } from './components/motion/MotionPrimitives';

// Route-level code splitting & dynamic imports for interactive modals
const PropertyDetailModal = lazy(() =>
  import('./components/property/PropertyDetailModal').then(m => ({ default: m.PropertyDetailModal }))
);
const FlatmateDetailModal = lazy(() =>
  import('./components/flatmate/FlatmateDetailModal').then(m => ({ default: m.FlatmateDetailModal }))
);
const ListPropertyModal = lazy(() =>
  import('./components/listing/ListPropertyModal').then(m => ({ default: m.ListPropertyModal }))
);
const AdminModerationModal = lazy(() =>
  import('./components/admin/AdminModerationModal').then(m => ({ default: m.AdminModerationModal }))
);
const AuthModal = lazy(() =>
  import('./components/auth/AuthModal').then(m => ({ default: m.AuthModal }))
);
const HelpCenterModal = lazy(() =>
  import('./components/help/HelpCenterModal').then(m => ({ default: m.HelpCenterModal }))
);
const ReportModal = lazy(() =>
  import('./components/help/ReportModal').then(m => ({ default: m.ReportModal }))
);
const RentalTrustModal = lazy(() =>
  import('./components/rental/RentalTrustModal').then(m => ({ default: m.RentalTrustModal }))
);
const ConnectModal = lazy(() =>
  import('./components/connect/ConnectModal').then(m => ({ default: m.ConnectModal }))
);
const RentSplitCalculatorModal = lazy(() =>
  import('./components/calculator/RentSplitCalculatorModal').then(m => ({ default: m.RentSplitCalculatorModal }))
);
const SavedListingsModal = lazy(() =>
  import('./components/saved/SavedListingsModal').then(m => ({ default: m.SavedListingsModal }))
);
const OnboardingModal = lazy(() =>
  import('./components/onboarding/OnboardingModal').then(m => ({ default: m.OnboardingModal }))
);
const MyProfileModal = lazy(() =>
  import('./components/profile/MyProfileModal').then(m => ({ default: m.MyProfileModal }))
);
const MyActivityModal = lazy(() =>
  import('./components/activity/MyActivityModal').then(m => ({ default: m.MyActivityModal }))
);
const PropertyComparisonModal = lazy(() =>
  import('./components/property/PropertyComparisonModal').then(m => ({ default: m.PropertyComparisonModal }))
);
const LegalInfoModal = lazy(() =>
  import('./components/legal/LegalInfoModal').then(m => ({ default: m.LegalInfoModal }))
);
const AashvoAiConnectDrawer = lazy(() =>
  import('./components/ai/AashvoAiConnectDrawer').then(m => ({ default: m.AashvoAiConnectDrawer }))
);

interface ModalFallbackProps {
  onClose?: () => void;
}

const ModalLoadingFallback: React.FC<ModalFallbackProps> = ({ onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
    role="dialog"
    aria-modal="true"
    aria-label="Loading modal"
    aria-busy="true"
  >
    <div className="relative flex flex-col items-center justify-center p-6 bg-white rounded-2xl shadow-2xl border border-slate-100 max-w-xs w-full text-center">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 min-w-[44px] min-h-[44px] p-2 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-600"
          aria-label="Close loading dialog"
        >
          <X className="w-4 h-4 mx-auto" />
        </button>
      )}
      <Loader2 className="w-8 h-8 text-forest-700 animate-spin mb-3" />
      <p className="text-sm font-medium text-slate-800">Loading dialog...</p>
      <span className="sr-only">Please wait while the dialog content is loaded</span>
    </div>
  </div>
);

interface ModalErrorBoundaryProps {
  children: React.ReactNode;
  onClose?: () => void;
}

interface ModalErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ModalErrorBoundary extends React.Component<ModalErrorBoundaryProps, ModalErrorBoundaryState> {
  constructor(props: ModalErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ModalErrorBoundaryState {
    return { hasError: true, error };
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="modal-error-title"
          aria-describedby="modal-error-desc"
        >
          <div className="relative p-6 bg-white rounded-2xl shadow-2xl border border-rose-100 max-w-sm w-full text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-rose-50 flex items-center justify-center text-rose-600">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h3 id="modal-error-title" className="text-base font-semibold text-slate-900 mb-1">
              Unable to load dialog
            </h3>
            <p id="modal-error-desc" className="text-xs text-slate-600 mb-5">
              A network issue interrupted loading this window. Please check your connection and try again.
            </p>
            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={this.handleRetry}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-forest-700 hover:bg-forest-800 rounded-xl transition-colors focus:outline-none focus:ring-2 focus:ring-forest-600"
              >
                Try Again
              </button>
              {this.props.onClose && (
                <button
                  type="button"
                  onClick={() => {
                    this.setState({ hasError: false, error: null });
                    this.props.onClose!();
                  }}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// A TensorPass/OpenRouter sign-in returns to this page (popup or full redirect) with its OAuth
// answer in the query string. Only the SDK inside the drawer chunk can consume it, so that one
// case still loads the chunk at startup; every other page load leaves it alone.
const isAiSignInReturn = () => /[?&](code|error)=/.test(window.location.search);

/**
 * AI Concierge launcher. The drawer drags in the ~590 kB vendor-mcp chunk (@tensorpass/*,
 * @modelcontextprotocol/*), so it is requested on first open rather than on every page load.
 * It stays mounted afterwards so the conversation survives closing and reopening.
 */
const AiConcierge: React.FC = () => {
  const [isRequested, setIsRequested] = useState(isAiSignInReturn);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsRequested(true);
          setIsOpen(true);
        }}
        data-testid="open-ai-concierge-btn"
        aria-label="Open AASHVO AI Concierge"
        className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-forest-900 hover:bg-forest-950 text-white px-4 py-3 text-xs font-semibold shadow-xl border border-sand-300/25 transition-all hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-forest-700"
      >
        <Sparkles className="w-4 h-4 text-sand-300" />
        <span>AASHVO AI</span>
      </button>
      {isRequested && (
        <ModalErrorBoundary
          onClose={() => {
            setIsOpen(false);
            setIsRequested(false);
          }}
        >
          <Suspense
            fallback={isOpen ? <ModalLoadingFallback onClose={() => setIsOpen(false)} /> : null}
          >
            <AashvoAiConnectDrawer open={isOpen} onOpenChange={setIsOpen} />
          </Suspense>
        </ModalErrorBoundary>
      )}
    </>
  );
};

const MainLayout: React.FC = () => {
  const {
    properties,
    selectedProperty,
    setSelectedProperty,
    selectedFlatmate,
    setSelectedFlatmate,
    isListPropertyOpen,
    setIsListPropertyOpen,
    isAdminOpen,
    setIsAdminOpen,
    isAuthOpen,
    setIsAuthOpen,
    isHelpOpen,
    setIsHelpOpen,
    isRentalTrustOpen,
    setIsRentalTrustOpen,
    isConnectOpen,
    setIsConnectOpen,
    connectInitialTab,
    isMyActivityOpen,
    setIsMyActivityOpen,
    myActivityInitialTab,
    isMyProfileOpen,
    setIsMyProfileOpen,
    openOnboardingModal,
    isOnboardingOpen,
    setIsOnboardingOpen,
    onboardingInitialStep,
    isCalculatorOpen,
    setIsCalculatorOpen,
    isSavedOpen,
    setIsSavedOpen,
    comparedPropertyIds,
    toggleCompareProperty,
    isCompareModalOpen,
    setIsCompareModalOpen,
    isLegalModalOpen,
    setIsLegalModalOpen,
    legalModalTab,
    reportingTarget,
    setReportingTarget,
    currentUser,
  } = useApp();

  const comparedProperties = properties.filter((p) => (comparedPropertyIds || []).includes(p.id));

  const closeAllModals = () => {
    setSelectedProperty(null);
    setSelectedFlatmate(null);
    setIsListPropertyOpen(false);
    setIsAdminOpen(false);
    setIsAuthOpen(false);
    setIsHelpOpen(false);
    setReportingTarget(null);
    setIsRentalTrustOpen(false);
    setIsConnectOpen(false);
    setIsMyActivityOpen(false);
    setIsMyProfileOpen(false);
    setIsOnboardingOpen(false);
    setIsCalculatorOpen(false);
    setIsSavedOpen(false);
    setIsCompareModalOpen(false);
    setIsLegalModalOpen(false);
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F3ED] text-[#292D2A] flex flex-col font-sans selection:bg-sand-300 selection:text-forest-900">
      {/* Scroll Progress Hairline */}
      <ScrollProgressBar />

      {/* 1. Frosted Glass Header */}
      <Navbar />

      {/* Main Content Area */}
      <main className="flex-1">
        {/* 2. Above-the-Fold Hero Composition & 3D Perspective Architectural Landscape */}
        <Hero />

        {/* 3. Property & Flatmate Discovery Grid (listings come straight after the hero) */}
        <DiscoverySection />

        {/* 4. Transparent-cost, freshness badges, Rent Split & Rental Trust banner */}
        <TrustFeatures />

        {/* 5. Our Founders & Mission Section */}
        <OurFounders />
      </main>

      {/* 6. Property-provider CTA banner and complete interactive footer */}
      <Footer />

      {/* 7. Persistent Mobile/Phone Thumb-Zone Navigation Dock */}
      <MobileBottomNav />

      {/* Interactive Modals (Code-Split, Lazy-Loaded, with Accessible Fallback & Error Recovery) */}
      <ModalErrorBoundary onClose={closeAllModals}>
        <Suspense fallback={<ModalLoadingFallback onClose={closeAllModals} />}>
          {selectedProperty && (
            <PropertyDetailModal
              property={selectedProperty}
              onClose={() => setSelectedProperty(null)}
            />
          )}

          {selectedFlatmate && (
            <FlatmateDetailModal
              flatmate={selectedFlatmate}
              onClose={() => setSelectedFlatmate(null)}
            />
          )}

          {isListPropertyOpen && (
            <ListPropertyModal
              onClose={() => setIsListPropertyOpen(false)}
            />
          )}

          {isAdminOpen && (
            <AdminModerationModal
              onClose={() => setIsAdminOpen(false)}
            />
          )}

          {isAuthOpen && (
            <AuthModal
              onClose={() => setIsAuthOpen(false)}
            />
          )}

          {isHelpOpen && (
            <HelpCenterModal
              onClose={() => setIsHelpOpen(false)}
            />
          )}

          {reportingTarget && (
            <ReportModal
              target={reportingTarget}
              onClose={() => setReportingTarget(null)}
            />
          )}

          {isRentalTrustOpen && (
            <RentalTrustModal
              isOpen={isRentalTrustOpen}
              onClose={() => setIsRentalTrustOpen(false)}
              currentUser={currentUser}
            />
          )}

          {isConnectOpen && (
            <ConnectModal
              isOpen={isConnectOpen}
              onClose={() => setIsConnectOpen(false)}
              initialTab={connectInitialTab}
            />
          )}

          {isMyActivityOpen && (
            <MyActivityModal
              isOpen={isMyActivityOpen}
              onClose={() => setIsMyActivityOpen(false)}
              initialTab={myActivityInitialTab}
            />
          )}

          {isMyProfileOpen && (
            <MyProfileModal
              isOpen={isMyProfileOpen}
              onClose={() => setIsMyProfileOpen(false)}
              onOpenOnboarding={(step) => openOnboardingModal(step)}
            />
          )}

          {isOnboardingOpen && (
            <OnboardingModal
              isOpen={isOnboardingOpen}
              onClose={() => setIsOnboardingOpen(false)}
              initialStep={onboardingInitialStep}
            />
          )}

          {isCalculatorOpen && (
            <RentSplitCalculatorModal
              isOpen={isCalculatorOpen}
              onClose={() => setIsCalculatorOpen(false)}
            />
          )}

          {isSavedOpen && (
            <SavedListingsModal
              isOpen={isSavedOpen}
              onClose={() => setIsSavedOpen(false)}
            />
          )}

          {isCompareModalOpen && (
            <PropertyComparisonModal
              isOpen={isCompareModalOpen}
              properties={comparedProperties}
              onClose={() => setIsCompareModalOpen(false)}
              onRemoveProperty={toggleCompareProperty}
              onSelectProperty={(p) => setSelectedProperty(p)}
            />
          )}

          {isLegalModalOpen && (
            <LegalInfoModal
              isOpen={isLegalModalOpen}
              onClose={() => setIsLegalModalOpen(false)}
              initialTab={legalModalTab}
            />
          )}
        </Suspense>
      </ModalErrorBoundary>

      {/* Global Status Toast */}
      <Toast />

      {/* TensorPass AI Connect Concierge (drawer chunk loads on first open) */}
      <AiConcierge />
    </div>
  );
};

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <MainLayout />
      </AppProvider>
    </MotionConfig>
  );
}

export default App;
