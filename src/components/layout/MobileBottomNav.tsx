import React from 'react';
import { Compass, Sparkles, PlusCircle, Bookmark, User } from 'lucide-react';
import { useApp } from '../../context/AppContext';

/**
 * Apple iOS-style frosted bottom navigation dock for phone viewports (< 768px).
 * Keeps primary actions comfortably within the thumb zone with >=44px tap targets.
 */
export const MobileBottomNav: React.FC = () => {
  const {
    currentUser,
    openConnectModal,
    setIsListPropertyOpen,
    setIsSavedOpen,
    openMyProfileModal,
    openAuthModal,
  } = useApp();

  const scrollToDiscovery = () => {
    const el = document.getElementById('discovery-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#F5F3ED]/90 backdrop-blur-2xl border-t border-charcoal-900/[0.08] pb-safe shadow-dock"
    >
      <div className="grid grid-cols-5 items-center max-w-md mx-auto px-1.5 pt-1.5 pb-1">
        <button
          type="button"
          onClick={scrollToDiscovery}
          className="min-h-[48px] flex flex-col items-center justify-center text-charcoal-700 hover:text-forest-900 press-scale rounded-2xl transition-colors"
          aria-label="Explore listings"
        >
          <Compass className="w-5 h-5" strokeWidth={1.75} />
          <span className="text-[10px] font-medium mt-0.5 tracking-[-0.01em]">Explore</span>
        </button>

        <button
          type="button"
          onClick={() => openConnectModal('discover')}
          className="min-h-[48px] flex flex-col items-center justify-center text-charcoal-700 hover:text-forest-900 press-scale rounded-2xl transition-colors"
          aria-label="Open Aashvo Connect"
        >
          <Sparkles className="w-5 h-5 text-forest-700" strokeWidth={1.75} />
          <span className="text-[10px] font-medium mt-0.5 tracking-[-0.01em]">Connect</span>
        </button>

        <button
          type="button"
          onClick={() => setIsListPropertyOpen(true)}
          className="min-h-[48px] flex flex-col items-center justify-center press-scale rounded-2xl"
          aria-label="List a property"
        >
          <span className="w-8 h-8 rounded-full bg-forest-800 text-ivory-50 shadow-sm flex items-center justify-center">
            <PlusCircle className="w-4 h-4 text-sand-300" strokeWidth={2} />
          </span>
          <span className="text-[10px] font-semibold text-forest-900 mt-0.5 tracking-[-0.01em]">List ₹0</span>
        </button>

        <button
          type="button"
          onClick={() => setIsSavedOpen(true)}
          className="min-h-[48px] flex flex-col items-center justify-center text-charcoal-700 hover:text-forest-900 press-scale rounded-2xl transition-colors"
          aria-label="Saved listings"
        >
          <Bookmark className="w-5 h-5" strokeWidth={1.75} />
          <span className="text-[10px] font-medium mt-0.5 tracking-[-0.01em]">Saved</span>
        </button>

        <button
          type="button"
          onClick={() => (currentUser ? openMyProfileModal() : openAuthModal('signin'))}
          className="min-h-[48px] flex flex-col items-center justify-center text-charcoal-700 hover:text-forest-900 press-scale rounded-2xl transition-colors"
          aria-label={currentUser ? 'My Profile' : 'Sign in or register'}
        >
          <User className="w-5 h-5" strokeWidth={1.75} />
          <span className="text-[10px] font-medium mt-0.5 tracking-[-0.01em]">{currentUser ? 'Profile' : 'Account'}</span>
        </button>
      </div>
    </nav>
  );
};
