import React from 'react';
import { Compass, Sparkles, Plus, Bookmark, User } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { APPLE_EASE } from '../motion';

// 48px targets with 12px labels (the type floor). Each aria-label contains its visible label.
const ITEM_BASE =
  'min-h-[48px] flex flex-col items-center justify-center gap-0.5 press-scale rounded-2xl transition-colors duration-200 ease-apple';
const ITEM = `${ITEM_BASE} text-charcoal-700 hover:text-ink`;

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

  const reduce = useReducedMotion();

  const scrollToDiscovery = () => {
    const el = document.getElementById('discovery-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <motion.nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 glass border-t border-charcoal-900/10 pb-safe shadow-dock"
      initial={reduce ? false : { y: '100%' }}
      animate={{ y: 0 }}
      transition={{ duration: 0.7, delay: 0.3, ease: APPLE_EASE }}
    >
      <div className="grid grid-cols-5 items-end max-w-md mx-auto px-1.5 pt-1.5 pb-1">
        <button
          type="button"
          onClick={scrollToDiscovery}
          className={ITEM}
          aria-label="Explore listings"
        >
          <Compass className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-caption font-medium">Explore</span>
        </button>

        <button
          type="button"
          onClick={() => openConnectModal('discover')}
          className={ITEM}
          aria-label="Open Aashvo Connect"
        >
          <Sparkles className="w-5 h-5 text-forest-700" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-caption font-medium">Connect</span>
        </button>

        <button
          type="button"
          onClick={() => setIsListPropertyOpen(true)}
          className={`${ITEM_BASE} text-forest-900`}
          aria-label="List ₹0: list a property for free"
        >
          <span className="-mt-5 w-11 h-11 rounded-full bg-forest-800 ring-4 ring-ivory-100 shadow-lift flex items-center justify-center">
            <Plus className="w-5 h-5 text-sand-300" strokeWidth={2.25} aria-hidden="true" />
          </span>
          <span className="text-caption font-semibold">List ₹0</span>
        </button>

        <button
          type="button"
          onClick={() => setIsSavedOpen(true)}
          className={ITEM}
          aria-label="Saved listings"
        >
          <Bookmark className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-caption font-medium">Saved</span>
        </button>

        <button
          type="button"
          onClick={() => (currentUser ? openMyProfileModal() : openAuthModal('signin'))}
          className={ITEM}
          aria-label={currentUser ? 'My Profile' : 'Account: sign in or register'}
        >
          <User className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-caption font-medium">{currentUser ? 'Profile' : 'Account'}</span>
        </button>
      </div>
    </motion.nav>
  );
};
