import React, { Suspense, useRef, useState } from 'react';
// Retries a failed chunk import once, so a brief network drop does not leave a
// dialog permanently broken.
import { lazyWithRetry as lazy } from './utils/lazyWithRetry';
import { MotionConfig } from 'framer-motion';
import { Loader2, AlertCircle, Sparkles, X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/layout/Navbar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { Hero } from './components/hero/Hero';
import { TrustFeatures } from './components/features/TrustFeatures';
import { DiscoverySection } from './components/discovery/DiscoverySection';
import { OurFounders } from './components/about/OurFounders';
import { WaysToLive, LocalityMarquee } from './components/story';
import { Footer } from './components/layout/Footer';
import { Toast } from './components/ui/Toast';
import { useDialog } from './hooks/useDialog';
import { HistoryBridge } from './routing/HistoryBridge';
import { RouteStatusDialog } from './routing/RouteStatusDialog';
import { detailPreloaders } from './routing/useRouteLookup';

// Route-level code splitting & dynamic imports for interactive modals
const PropertyDetailModal = lazy(() =>
  import('./components/property/PropertyDetailModal').then((m) => ({
    default: m.PropertyDetailModal,
  })),
);
const FlatmateDetailModal = lazy(() =>
  import('./components/flatmate/FlatmateDetailModal').then((m) => ({
    default: m.FlatmateDetailModal,
  })),
);
// A page opened by its address fetches its dialog's code alongside its data.
detailPreloaders.listing = PropertyDetailModal.preload;
detailPreloaders.flatmate = FlatmateDetailModal.preload;

const ListPropertyModal = lazy(() =>
  import('./components/listing/ListPropertyModal').then((m) => ({ default: m.ListPropertyModal })),
);
const AdminModerationModal = lazy(() =>
  import('./components/admin/AdminModerationModal').then((m) => ({
    default: m.AdminModerationModal,
  })),
);
const AuthModal = lazy(() =>
  import('./components/auth/AuthModal').then((m) => ({ default: m.AuthModal })),
);
const HelpCenterModal = lazy(() =>
  import('./components/help/HelpCenterModal').then((m) => ({ default: m.HelpCenterModal })),
);
const ReportModal = lazy(() =>
  import('./components/help/ReportModal').then((m) => ({ default: m.ReportModal })),
);
const RentalTrustModal = lazy(() =>
  import('./components/rental/RentalTrustModal').then((m) => ({ default: m.RentalTrustModal })),
);
const ConnectModal = lazy(() =>
  import('./components/connect/ConnectModal').then((m) => ({ default: m.ConnectModal })),
);
const RentSplitCalculatorModal = lazy(() =>
  import('./components/calculator/RentSplitCalculatorModal').then((m) => ({
    default: m.RentSplitCalculatorModal,
  })),
);
const SavedListingsModal = lazy(() =>
  import('./components/saved/SavedListingsModal').then((m) => ({ default: m.SavedListingsModal })),
);
const OnboardingModal = lazy(() =>
  import('./components/onboarding/OnboardingModal').then((m) => ({ default: m.OnboardingModal })),
);
const MyProfileModal = lazy(() =>
  import('./components/profile/MyProfileModal').then((m) => ({ default: m.MyProfileModal })),
);
const MyActivityModal = lazy(() =>
  import('./components/activity/MyActivityModal').then((m) => ({ default: m.MyActivityModal })),
);
const PropertyComparisonModal = lazy(() =>
  import('./components/property/PropertyComparisonModal').then((m) => ({
    default: m.PropertyComparisonModal,
  })),
);
const LegalInfoModal = lazy(() =>
  import('./components/legal/LegalInfoModal').then((m) => ({ default: m.LegalInfoModal })),
);
const AashvoAiConnectDrawer = lazy(() =>
  import('./components/ai/AashvoAiConnectDrawer').then((m) => ({
    default: m.AashvoAiConnectDrawer,
  })),
);

interface ModalFallbackProps {
  onClose?: () => void;
}

/** Shown while a lazy modal chunk downloads. A real dialog: scroll lock, focus trap, Escape. */
const ModalLoadingFallback: React.FC<ModalFallbackProps> = ({ onClose }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialog(panelRef, { onClose, closeOnEscape: Boolean(onClose) });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-5">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Loading"
        aria-busy="true"
        className="relative flex flex-col items-center justify-center px-6 py-10 bg-surface rounded-3xl shadow-card border border-charcoal-900/10 max-w-xs w-full text-center"
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-2 right-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-charcoal-500 hover:text-ink hover:bg-charcoal-900/5 transition-colors duration-200 ease-apple"
            aria-label="Close loading dialog"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
        <Loader2
          className="w-8 h-8 text-forest-700 motion-safe:animate-spin mb-4"
          aria-hidden="true"
        />
        <p className="text-base font-medium text-ink">Loading…</p>
        <span className="sr-only">Please wait while this window loads</span>
      </div>
    </div>
  );
};

interface ModalErrorDialogProps {
  onRetry: () => void;
  onClose?: () => void;
}

const ModalErrorDialog: React.FC<ModalErrorDialogProps> = ({ onRetry, onClose }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialog(panelRef, { onClose, closeOnEscape: Boolean(onClose) });
  const buttonClass =
    'min-h-[44px] px-5 text-sm font-semibold rounded-xl transition-colors duration-200 ease-apple';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-5">
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="modal-error-title"
        aria-describedby="modal-error-desc"
        className="relative p-8 bg-surface rounded-3xl shadow-card border border-charcoal-900/10 max-w-sm w-full text-center"
      >
        <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-danger/10 flex items-center justify-center text-danger">
          <AlertCircle className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 id="modal-error-title" className="text-lg font-semibold text-ink mb-2">
          Unable to load dialog
        </h2>
        <p id="modal-error-desc" className="text-sm text-charcoal-500 mb-6">
          A network issue interrupted loading this window. Please check your connection and try
          again.
        </p>
        <div className="flex gap-2 justify-center">
          <button
            type="button"
            onClick={onRetry}
            className={`${buttonClass} text-ivory-50 bg-forest-800 hover:bg-forest-900`}
          >
            Try Again
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className={`${buttonClass} text-ink bg-charcoal-900/5 hover:bg-charcoal-900/10`}
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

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
      const { onClose } = this.props;
      return (
        <ModalErrorDialog
          onRetry={this.handleRetry}
          onClose={
            onClose
              ? () => {
                  this.setState({ hasError: false, error: null });
                  onClose();
                }
              : undefined
          }
        />
      );
    }
    return this.props.children;
  }
}

/**
 * One lazy modal with its own Suspense and error boundary. A chunk that is still loading,
 * or that failed to load, then affects only this modal: dialogs already open stay mounted
 * with their state, and the fallback's close button and Escape dismiss this modal alone.
 */
const ModalSlot: React.FC<{ onClose: () => void; children: React.ReactNode }> = ({
  onClose,
  children,
}) => (
  <ModalErrorBoundary onClose={onClose}>
    <Suspense fallback={<ModalLoadingFallback onClose={onClose} />}>{children}</Suspense>
  </ModalErrorBoundary>
);

// A TensorPass/OpenRouter sign-in returns to this page (popup or full redirect) with its OAuth
// answer in the query string. Only the SDK inside the drawer chunk can consume it, so that one
// case still loads the chunk at startup; every other page load leaves it alone.
const isAiSignInReturn = () => /[?&](code|error)=/.test(window.location.search);

// Pill offsets. Resting: phones clear the bottom dock (58px of controls plus the dock's own
// safe-area padding); md and up has no dock, so only the device inset matters.
const PILL_RESTING =
  'bottom-[calc(4.75rem+max(0.5rem,env(safe-area-inset-bottom)))] md:bottom-[max(1.5rem,env(safe-area-inset-bottom))]';
// While listings are selected the compare bar (60px tall, DiscoverySection) sits at the same
// offset. Below lg the two overlap, so the pill rides 12px above the bar; from lg the bar
// (max-w-xl, centred) ends well short of the pill and the resting offset is kept.
const PILL_ABOVE_COMPARE_BAR =
  'bottom-[calc(9.5rem+env(safe-area-inset-bottom))] md:bottom-24 lg:bottom-[max(1.5rem,env(safe-area-inset-bottom))]';

/**
 * AI Concierge launcher. The drawer drags in the ~590 kB vendor-mcp chunk (@tensorpass/*,
 * @modelcontextprotocol/*), so it is requested on first open rather than on every page load.
 * It stays mounted afterwards so the conversation survives closing and reopening.
 */
const AiConcierge: React.FC = () => {
  const [isRequested, setIsRequested] = useState(isAiSignInReturn);
  const [isOpen, setIsOpen] = useState(false);
  const { comparedPropertyIds } = useApp();
  const aboveCompareBar = (comparedPropertyIds?.length ?? 0) > 0;

  return (
    <>
      {/* Below sm the pill is an icon-only 48px circle so it does not sit over card content;
          the accessible name stays on the button. z-30 keeps it under the header's menu
          scrim (z-40) and every dialog (z-50). */}
      <button
        type="button"
        onClick={() => {
          setIsRequested(true);
          setIsOpen(true);
        }}
        // The transition utilities are marked important: `.press-scale` is declared after the
        // utilities and would otherwise replace this list, and the pill would jump, not slide,
        // when the compare bar appears under it. Being important they also outrank the global
        // reduced-motion rule, so that case is switched off here by name.
        data-testid="open-ai-concierge-btn"
        aria-label="Open AASHVO AI Concierge"
        className={`fixed ${aboveCompareBar ? PILL_ABOVE_COMPARE_BAR : PILL_RESTING} right-4 sm:right-6 mr-[var(--scroll-lock-gap,0px)] z-30 inline-flex items-center justify-center gap-2 h-12 w-12 sm:w-auto sm:px-5 rounded-full bg-forest-800 hover:bg-forest-900 text-ivory-50 text-sm font-semibold shadow-card press-scale !transition-[background-color,transform,bottom] !duration-200 !ease-apple motion-reduce:!transition-none`}
      >
        <Sparkles className="w-4 h-4 text-sand-300" aria-hidden="true" />
        <span className="hidden sm:inline">AASHVO AI</span>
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
    routeLookup,
    closeRouteLookup,
    retryRouteLookup,
    showRoute,
    setActiveTab,
  } = useApp();

  // A missing page's way out: the results it would have been among.
  const browseInstead = () => {
    const kind = routeLookup?.route.kind;
    closeRouteLookup();
    setActiveTab(kind === 'flatmate' ? 'flatmates' : 'places');
    document.getElementById('discovery-section')?.scrollIntoView();
  };

  const comparedProperties = properties.filter((p) => (comparedPropertyIds || []).includes(p.id));

  return (
    <div className="min-h-[100dvh] bg-canvas text-charcoal flex flex-col font-sans selection:bg-sand-300 selection:text-forest-900">
      {/* Skip link: the first tab stop, visible only while focused */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-70 focus:inline-flex focus:items-center focus:min-h-[44px] focus:px-5 focus:rounded-xl focus:bg-forest-800 focus:text-ivory-50 focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* 1. Frosted Glass Header */}
      <Navbar />

      {/* Main Content Area */}
      {/* tabIndex -1 lets the skip link move focus here; a landmark needs no focus ring. */}
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {/* 2. Hero: headline, category pills, search and the closing illustration */}
        <Hero />

        {/* 2b. Ways to live: pinned three-chapter scene (stacked below 1024px) over real listings */}
        <WaysToLive />

        {/* 3. Property & Flatmate Discovery Grid */}
        <DiscoverySection />

        {/* 4. Transparent-cost, freshness badges, Rent Split & Rental Trust banner */}
        <TrustFeatures />

        {/* 4b. Band of real locality names. The scroll progress bar lives inside <Navbar />. */}
        <LocalityMarquee />

        {/* 5. Our Founders & Mission Section */}
        <OurFounders />
      </main>

      {/* 6. Property-provider CTA banner and complete interactive footer */}
      <Footer />

      {/* 7. Persistent Mobile/Phone Thumb-Zone Navigation Dock */}
      <MobileBottomNav />

      {/* Interactive Modals (Code-Split, Lazy-Loaded, with Accessible Fallback & Error Recovery) */}
      <HistoryBridge />

      {routeLookup && !selectedProperty && !selectedFlatmate && (
        <RouteStatusDialog
          lookup={routeLookup}
          onClose={closeRouteLookup}
          onRetry={retryRouteLookup}
          onBrowse={browseInstead}
        />
      )}

      {/* Keyed by id: another listing is a new dialog, not the old one with new data. */}
      {selectedProperty && (
        <ModalSlot key={selectedProperty.id} onClose={() => setSelectedProperty(null)}>
          <PropertyDetailModal
            property={selectedProperty}
            onClose={() => setSelectedProperty(null)}
          />
        </ModalSlot>
      )}

      {selectedFlatmate && (
        <ModalSlot key={selectedFlatmate.id} onClose={() => setSelectedFlatmate(null)}>
          <FlatmateDetailModal
            flatmate={selectedFlatmate}
            onClose={() => setSelectedFlatmate(null)}
          />
        </ModalSlot>
      )}

      {isListPropertyOpen && (
        <ModalSlot onClose={() => setIsListPropertyOpen(false)}>
          <ListPropertyModal onClose={() => setIsListPropertyOpen(false)} />
        </ModalSlot>
      )}

      {isAdminOpen && (
        <ModalSlot onClose={() => setIsAdminOpen(false)}>
          <AdminModerationModal onClose={() => setIsAdminOpen(false)} />
        </ModalSlot>
      )}

      {isAuthOpen && (
        <ModalSlot onClose={() => setIsAuthOpen(false)}>
          <AuthModal onClose={() => setIsAuthOpen(false)} />
        </ModalSlot>
      )}

      {isHelpOpen && (
        <ModalSlot onClose={() => setIsHelpOpen(false)}>
          <HelpCenterModal onClose={() => setIsHelpOpen(false)} />
        </ModalSlot>
      )}

      {reportingTarget && (
        <ModalSlot onClose={() => setReportingTarget(null)}>
          <ReportModal target={reportingTarget} onClose={() => setReportingTarget(null)} />
        </ModalSlot>
      )}

      {isRentalTrustOpen && (
        <ModalSlot onClose={() => setIsRentalTrustOpen(false)}>
          <RentalTrustModal
            isOpen={isRentalTrustOpen}
            onClose={() => setIsRentalTrustOpen(false)}
            currentUser={currentUser}
          />
        </ModalSlot>
      )}

      {isConnectOpen && (
        <ModalSlot onClose={() => setIsConnectOpen(false)}>
          <ConnectModal
            isOpen={isConnectOpen}
            onClose={() => setIsConnectOpen(false)}
            initialTab={connectInitialTab}
          />
        </ModalSlot>
      )}

      {isMyActivityOpen && (
        <ModalSlot onClose={() => setIsMyActivityOpen(false)}>
          <MyActivityModal
            isOpen={isMyActivityOpen}
            onClose={() => setIsMyActivityOpen(false)}
            initialTab={myActivityInitialTab}
          />
        </ModalSlot>
      )}

      {isMyProfileOpen && (
        <ModalSlot onClose={() => setIsMyProfileOpen(false)}>
          <MyProfileModal
            isOpen={isMyProfileOpen}
            onClose={() => setIsMyProfileOpen(false)}
            onOpenOnboarding={(step) => openOnboardingModal(step)}
          />
        </ModalSlot>
      )}

      {isOnboardingOpen && (
        <ModalSlot onClose={() => setIsOnboardingOpen(false)}>
          <OnboardingModal
            isOpen={isOnboardingOpen}
            onClose={() => setIsOnboardingOpen(false)}
            initialStep={onboardingInitialStep}
          />
        </ModalSlot>
      )}

      {isCalculatorOpen && (
        <ModalSlot onClose={() => setIsCalculatorOpen(false)}>
          <RentSplitCalculatorModal
            isOpen={isCalculatorOpen}
            onClose={() => setIsCalculatorOpen(false)}
          />
        </ModalSlot>
      )}

      {isSavedOpen && (
        <ModalSlot onClose={() => setIsSavedOpen(false)}>
          {/* A saved item outside the loaded results is fetched by its id. */}
          <SavedListingsModal
            isOpen={isSavedOpen}
            onClose={() => setIsSavedOpen(false)}
            onSelectProperty={(id) => showRoute({ kind: 'listing', id })}
            onSelectFlatmate={(id) => showRoute({ kind: 'flatmate', id })}
          />
        </ModalSlot>
      )}

      {isCompareModalOpen && (
        <ModalSlot onClose={() => setIsCompareModalOpen(false)}>
          <PropertyComparisonModal
            isOpen={isCompareModalOpen}
            properties={comparedProperties}
            onClose={() => setIsCompareModalOpen(false)}
            onRemoveProperty={toggleCompareProperty}
            onSelectProperty={(p) => setSelectedProperty(p)}
          />
        </ModalSlot>
      )}

      {isLegalModalOpen && (
        <ModalSlot onClose={() => setIsLegalModalOpen(false)}>
          <LegalInfoModal
            isOpen={isLegalModalOpen}
            onClose={() => setIsLegalModalOpen(false)}
            initialTab={legalModalTab}
          />
        </ModalSlot>
      )}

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
