import React, { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  motion,
  AnimatePresence,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from 'framer-motion';
import { useApp } from '../../context/AppContext';
import {
  Menu,
  X,
  PlusCircle,
  ShieldCheck,
  LogOut,
  ChevronDown,
  HelpCircle,
  Sparkles,
  Calculator,
  Bookmark,
  MessageSquare,
  Calendar,
  User,
} from 'lucide-react';
import { isTrustedAdminSession } from '../../services/authorizationService';
import { NotificationCenter } from '../notifications/NotificationCenter';
import { APPLE_EASE, ScrollProgress } from '../motion';
import { useDialog } from '../../hooks/useDialog';

/** Past this many px of page scroll the bar turns from transparent to glass. */
const GLASS_AFTER_PX = 24;

/** Closes a popover when a press or keyboard focus lands outside `ref`. */
function useDismissOutside(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  close: () => void,
): void {
  useEffect(() => {
    if (!open) return;
    const onOutside = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('focusin', onOutside);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('focusin', onOutside);
    };
  }, [ref, open, close]);
}

const EXPLORE_ITEMS = [
  { id: 'flatmates', label: 'Flatmates & Rooms' },
  { id: 'family_stays', label: 'Family Stays', badge: 'Meals' },
  { id: 'entire_flats', label: 'Entire Flats' },
] as const;

// Shared class strings: one text link style for the bar, one row style for menus and the drawer.
const NAV_LINK =
  'min-h-[44px] px-3 rounded-full inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap press-scale transition-colors duration-200 ease-apple';
const NAV_LINK_IDLE = 'text-charcoal-700 hover:text-ink hover:bg-charcoal-900/5';
const MENU_ROW_BASE =
  'w-full min-h-[44px] px-4 flex items-center gap-3 text-left text-sm transition-colors duration-200 ease-apple';
const MENU_ROW = `${MENU_ROW_BASE} font-medium text-charcoal-700 hover:text-ink hover:bg-charcoal-900/5`;
// Drawer rows are touch-first: 48px tall and 16px text.
const DRAWER_ROW_BASE =
  'w-full min-h-[48px] px-3 rounded-xl flex items-center gap-3 text-left text-base transition-colors duration-200 ease-apple';
const DRAWER_ROW = `${DRAWER_ROW_BASE} font-medium text-charcoal-700 hover:text-ink hover:bg-charcoal-900/5`;
const DRAWER_LABEL = 'px-3 pb-1 text-caption text-charcoal-500';

export const Navbar: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    setIsListPropertyOpen,
    setIsAdminOpen,
    openAuthModal,
    setIsHelpOpen,
    setIsRentalTrustOpen,
    openConnectModal,
    openMyActivityModal,
    setIsCalculatorOpen,
    setIsSavedOpen,
    marketplaceProfiles,
    activeMarketplaceProfile,
    switchMarketplaceProfile,
    openMyProfileModal,
    openOnboardingModal,
    profileCompletion,
    currentUser,
    logout,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [exploreDropdownOpen, setExploreDropdownOpen] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  // Transparent over the hero, glass once the page moves. The motion value fires per scroll
  // frame, but React only re-renders when the boolean flips at the threshold.
  const [scrolled, setScrolled] = useState(
    () => typeof window !== 'undefined' && window.scrollY > GLASS_AFTER_PX,
  );
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > GLASS_AFTER_PX));

  const exploreRef = useRef<HTMLDivElement>(null);
  const exploreButtonRef = useRef<HTMLButtonElement>(null);
  const focusFirstExploreItem = useRef(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  const closeExplore = useCallback(() => setExploreDropdownOpen(false), []);
  const closeProfile = useCallback(() => setProfileDropdownOpen(false), []);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);
  // A menu item that opens a dialog is unmounted in the same commit, which would leave
  // focus on <body> and give the dialog no opener to return to. Park focus on the
  // account button first, so closing the dialog lands back on it.
  const focusProfileButton = () => profileButtonRef.current?.focus();

  useDismissOutside(exploreRef, exploreDropdownOpen, closeExplore);
  useDismissOutside(profileRef, profileDropdownOpen, closeProfile);
  // The drawer is a modal overlay: scroll lock, focus trap, Escape, focus back to the toggle.
  useDialog(drawerRef, { open: mobileMenuOpen, onClose: closeMobileMenu });
  // The drawer and its toggle are `lg:hidden`. Widening past lg with it open would leave
  // the page scroll-locked and Tab trapped on controls nobody can see, so close it there.
  useEffect(() => {
    if (!mobileMenuOpen || typeof window.matchMedia !== 'function') return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileMenuOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [mobileMenuOpen]);

  // ArrowDown on the closed Explore button opens the menu and lands on its first item.
  useEffect(() => {
    if (!exploreDropdownOpen || !focusFirstExploreItem.current) return;
    focusFirstExploreItem.current = false;
    exploreRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [exploreDropdownOpen]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  // Keyboard support for an open role="menu": arrows, Home and End move between items;
  // Escape closes it and returns focus to the button that opened it.
  const handleMenuKeyDown = (
    event: React.KeyboardEvent<HTMLElement>,
    open: boolean,
    close: () => void,
    trigger: RefObject<HTMLButtonElement | null>,
  ) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      trigger.current?.focus();
      return;
    }
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next: HTMLElement | undefined;
    if (event.key === 'ArrowDown') next = items[(index + 1) % items.length];
    else if (event.key === 'ArrowUp') next = items[index <= 0 ? items.length - 1 : index - 1];
    else if (event.key === 'Home') next = items[0];
    else if (event.key === 'End') next = items[items.length - 1];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  const personaLabel =
    activeMarketplaceProfile?.displayName ||
    activeMarketplaceProfile?.profileType?.replace('_', ' ') ||
    'Flatmate Seeker';

  // Secondary destinations. They live in the account menu (desktop) and the drawer
  // (phones and tablets) only, so the bar itself stays short.
  const utilityItems = [
    { label: 'Messages', icon: MessageSquare, onSelect: () => openConnectModal('matches') },
    { label: 'My Activity', icon: Calendar, onSelect: () => openMyActivityModal('visits') },
    { label: 'Split Calculator', icon: Calculator, onSelect: () => setIsCalculatorOpen(true) },
    {
      label: 'Rental Trust & Protection',
      icon: ShieldCheck,
      onSelect: () => setIsRentalTrustOpen(true),
    },
    { label: 'Help Centre', icon: HelpCircle, onSelect: () => setIsHelpOpen(true) },
  ];

  return (
    <header
      data-scrolled={scrolled ? 'true' : 'false'}
      // Three surfaces: solid above an open drawer (wherever the page is), glass with its
      // own hairline once the page has moved, and clear over the hero at the very top.
      className={`sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow] duration-300 ease-apple ${
        mobileMenuOpen
          ? 'bg-canvas border-charcoal-900/10'
          : scrolled
            ? 'glass border-transparent'
            : 'bg-transparent border-transparent'
      }`}
    >
      {/* Reading progress: a 2px bar hanging under the bar (not rendered under reduced motion) */}
      <ScrollProgress className="absolute inset-x-0 top-full h-0.5 bg-sand-500" />
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div
          className="flex items-center justify-between h-16 gap-2"
          onClickCapture={(e) => {
            // Any bar control other than the toggle dismisses the open drawer first.
            if (mobileMenuOpen && !menuToggleRef.current?.contains(e.target as Node)) {
              setMobileMenuOpen(false);
            }
          }}
        >
          {/* Left: Brand Wordmark + Primary Desktop Nav */}
          <div className="flex items-center gap-4 xl:gap-8 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('places');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="group text-left rounded-xl -ml-1 px-1 min-h-[44px] flex items-center gap-1.5 shrink-0"
              aria-label="Aashvo home"
            >
              <span className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-forest-800 transition-colors duration-200 ease-apple group-hover:text-forest-900">
                aashvo
              </span>
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-sand-500 inline-block translate-y-1"
              />
            </button>

            {/* Desktop navigation (lg and up): four destinations, nothing duplicated in the account menu */}
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
              {/* Explore: a click (or Enter, Space, ArrowDown) opens the category menu.
                  Opening also shows all places, which is what the button always did. */}
              <div
                ref={exploreRef}
                className="relative"
                onKeyDown={(e) =>
                  handleMenuKeyDown(e, exploreDropdownOpen, closeExplore, exploreButtonRef)
                }
              >
                <button
                  ref={exploreButtonRef}
                  type="button"
                  onClick={() => {
                    if (!exploreDropdownOpen) {
                      setActiveTab('places');
                      scrollToSection('discovery-section');
                    }
                    setExploreDropdownOpen(!exploreDropdownOpen);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== 'ArrowDown' || exploreDropdownOpen) return;
                    e.preventDefault();
                    focusFirstExploreItem.current = true;
                    setExploreDropdownOpen(true);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={exploreDropdownOpen}
                  aria-controls="explore-menu"
                  className={`${NAV_LINK} ${
                    exploreDropdownOpen ? 'text-ink bg-charcoal-900/5' : NAV_LINK_IDLE
                  }`}
                >
                  <span>Explore</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`w-4 h-4 text-charcoal-500 transition-transform duration-200 ease-apple ${exploreDropdownOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                <AnimatePresence>
                  {exploreDropdownOpen && (
                    <motion.div
                      id="explore-menu"
                      role="menu"
                      aria-label="Explore"
                      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                      transition={{ duration: 0.2, ease: APPLE_EASE }}
                      className="absolute left-0 mt-2 w-60 bg-surface rounded-2xl shadow-card border border-charcoal-900/10 py-2 z-50"
                    >
                      {EXPLORE_ITEMS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab(item.id);
                            setExploreDropdownOpen(false);
                            exploreButtonRef.current?.focus();
                            scrollToSection('discovery-section');
                          }}
                          className={`${activeTab === item.id ? `${MENU_ROW_BASE} font-semibold text-ink bg-charcoal-900/5` : MENU_ROW} justify-between`}
                        >
                          <span>{item.label}</span>
                          {'badge' in item && (
                            <span className="text-caption bg-sand-100 text-forest-950 px-2 py-0.5 rounded-full font-semibold">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={() => openConnectModal('discover')}
                className={`${NAV_LINK} ${NAV_LINK_IDLE}`}
              >
                Connect
              </button>
              <button
                type="button"
                onClick={() => setIsSavedOpen(true)}
                className={`${NAV_LINK} ${NAV_LINK_IDLE}`}
              >
                Saved
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('our-founders')}
                className={`${NAV_LINK} ${NAV_LINK_IDLE}`}
              >
                Founders
              </button>
            </nav>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-2 shrink-0">
              {/* In-App Notifications Center */}
              <NotificationCenter />

              {/* Admin Badge: Restricted to verified staff identity */}
              {isTrustedAdminSession(currentUser) && (
                <button
                  type="button"
                  onClick={() => setIsAdminOpen(true)}
                  className={`${NAV_LINK} ${NAV_LINK_IDLE}`}
                >
                  <ShieldCheck className="w-4 h-4 text-forest-700 shrink-0" aria-hidden="true" />
                  <span>Moderation Console</span>
                </button>
              )}

              {currentUser ? (
                <div
                  ref={profileRef}
                  className="relative"
                  onKeyDown={(e) =>
                    handleMenuKeyDown(e, profileDropdownOpen, closeProfile, profileButtonRef)
                  }
                >
                  <button
                    ref={profileButtonRef}
                    type="button"
                    onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                    aria-haspopup="menu"
                    aria-expanded={profileDropdownOpen}
                    aria-controls="account-menu"
                    className="min-h-[44px] flex items-center gap-2 text-sm font-medium text-charcoal-700 hover:text-ink bg-surface pl-2 pr-3 rounded-full border border-charcoal-900/10 transition-colors duration-200 ease-apple whitespace-nowrap press-scale"
                  >
                    <span
                      aria-hidden="true"
                      className="w-7 h-7 rounded-full bg-forest-100 text-forest-900 font-semibold flex items-center justify-center text-caption shrink-0"
                    >
                      {currentUser.name.charAt(0)}
                    </span>
                    <span className="max-w-[110px] truncate">{currentUser.name}</span>
                    <ChevronDown
                      aria-hidden="true"
                      className="w-4 h-4 text-charcoal-500 shrink-0"
                    />
                  </button>

                  {profileDropdownOpen && (
                    <div
                      id="account-menu"
                      role="menu"
                      aria-label="Account"
                      className="absolute right-0 mt-2 w-72 bg-surface rounded-2xl shadow-card border border-charcoal-900/10 py-2 z-50"
                    >
                      <div className="px-4 pt-2 pb-3 border-b border-charcoal-900/10">
                        <p className="text-sm font-semibold text-ink truncate">
                          {currentUser.name}
                        </p>
                        <p className="text-caption text-charcoal-500 truncate">
                          {currentUser.email}
                        </p>
                        <p className="mt-2 text-caption text-charcoal-500">
                          Active persona:{' '}
                          <span className="font-semibold text-ink capitalize">{personaLabel}</span>
                          <span aria-hidden="true"> · </span>
                          Role: <span className="capitalize">{currentUser.role}</span>
                        </p>
                      </div>

                      {marketplaceProfiles && marketplaceProfiles.length > 1 && (
                        <div className="py-2 border-b border-charcoal-900/10">
                          <p className="px-4 pb-1 text-caption text-charcoal-500">Switch persona</p>
                          {marketplaceProfiles
                            .filter((p) => !p.isCurrentActive)
                            .map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                role="menuitem"
                                onClick={async () => {
                                  await switchMarketplaceProfile(p.profileType);
                                  setProfileDropdownOpen(false);
                                }}
                                className={`${MENU_ROW} justify-between`}
                              >
                                <span className="capitalize">
                                  {p.displayName || p.profileType.replace('_', ' ')}
                                </span>
                                <span className="text-caption text-forest-700 font-semibold">
                                  Switch
                                </span>
                              </button>
                            ))}
                        </div>
                      )}

                      <div className="py-2">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            focusProfileButton();
                            openMyProfileModal();
                          }}
                          className={MENU_ROW}
                        >
                          <User className="w-4 h-4 text-forest-700 shrink-0" aria-hidden="true" />
                          <span className="flex-1">My Profile & Personas</span>
                          {profileCompletion && (
                            <span className="text-caption bg-sand-100 text-forest-950 px-2 py-0.5 rounded-full font-semibold tabular-nums">
                              {profileCompletion.totalPercent}%
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            focusProfileButton();
                            openOnboardingModal();
                          }}
                          className={MENU_ROW}
                        >
                          <PlusCircle
                            className="w-4 h-4 text-forest-700 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Edit / Complete Profile Flow</span>
                        </button>
                        {utilityItems.map(({ label, icon: Icon, onSelect }) => (
                          <button
                            key={label}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setProfileDropdownOpen(false);
                              focusProfileButton();
                              onSelect();
                            }}
                            className={MENU_ROW}
                          >
                            <Icon className="w-4 h-4 text-forest-700 shrink-0" aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>

                      <div className="border-t border-charcoal-900/10 pt-2">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            logout();
                          }}
                          className={`${MENU_ROW_BASE} font-medium text-danger underline-offset-4 hover:underline`}
                        >
                          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Sign out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Logged-out: a single text link. Registration is the second tab of the sign-in dialog. */
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  className={`${NAV_LINK} ${NAV_LINK_IDLE}`}
                >
                  Sign in
                </button>
              )}

              {/* List Property Main CTA (opens the listing wizard for everyone, signed in or not) */}
              <button
                type="button"
                onClick={() => setIsListPropertyOpen(true)}
                className="min-h-[44px] bg-forest-800 hover:bg-forest-900 text-ivory-50 text-sm font-semibold px-5 rounded-full transition-[background-color,transform] duration-200 ease-apple flex items-center whitespace-nowrap press-scale"
              >
                <span>Get started</span>
              </button>
            </div>

            {/* Mobile Controls (< 768px): Quick Sign in + Notification Bell */}
            <div className="flex md:hidden items-center gap-1 shrink-0">
              {!currentUser && (
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  className={`${NAV_LINK} ${NAV_LINK_IDLE}`}
                >
                  Sign in
                </button>
              )}
              <NotificationCenter />
            </div>

            {/* Single Shared Tablet & Mobile Drawer Toggle (< 1024px) */}
            <button
              type="button"
              ref={menuToggleRef}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-charcoal-700 hover:text-ink hover:bg-charcoal-900/5 transition-colors duration-200 ease-apple press-scale shrink-0"
              aria-label="Toggle navigation menu"
              aria-haspopup="dialog"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-menu-drawer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Drawer (below lg): an overlay under the bar with a scrim, so it never pushes the page.
          The bar stays above the scrim: the toggle and Sign in remain clickable. */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            key="mobile-menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, pointerEvents: 'auto' }}
            // While fading out, the scrim must not swallow the next tap.
            exit={{ opacity: 0, pointerEvents: 'none' }}
            transition={{ duration: 0.3, ease: APPLE_EASE }}
            className="lg:hidden absolute inset-x-0 top-full h-[calc(100dvh-100%)]"
          >
            <div
              aria-hidden="true"
              onClick={closeMobileMenu}
              className="absolute inset-0 bg-scrim"
            />
            <motion.div
              ref={drawerRef}
              id="mobile-menu-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              initial={shouldReduceMotion ? false : { y: -16 }}
              animate={{ y: 0 }}
              exit={shouldReduceMotion ? undefined : { y: -16 }}
              transition={{ duration: 0.3, ease: APPLE_EASE }}
              className="relative max-h-full overflow-y-auto bg-canvas rounded-b-3xl shadow-card border-b border-charcoal-900/10 px-2 sm:px-5 pt-4 pb-6"
            >
              <p className={DRAWER_LABEL}>Explore</p>
              {EXPLORE_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-current={activeTab === item.id ? 'true' : undefined}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                    scrollToSection('discovery-section');
                  }}
                  className={
                    activeTab === item.id
                      ? `${DRAWER_ROW_BASE} font-semibold text-ink bg-charcoal-900/5`
                      : DRAWER_ROW
                  }
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  scrollToSection('our-founders');
                }}
                className={DRAWER_ROW}
              >
                Our Founders
              </button>

              <div className="mt-3 pt-3 border-t border-charcoal-900/10">
                <button
                  type="button"
                  onClick={() => {
                    openConnectModal('discover');
                    setMobileMenuOpen(false);
                  }}
                  className={DRAWER_ROW}
                >
                  <Sparkles className="w-5 h-5 text-forest-700 shrink-0" aria-hidden="true" />
                  <span>Aashvo Connect (Swipe & Matches)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsSavedOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className={DRAWER_ROW}
                >
                  <Bookmark className="w-5 h-5 text-forest-700 shrink-0" aria-hidden="true" />
                  <span>Saved Listings</span>
                </button>
                {utilityItems.map(({ label, icon: Icon, onSelect }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      onSelect();
                      setMobileMenuOpen(false);
                    }}
                    className={DRAWER_ROW}
                  >
                    <Icon className="w-5 h-5 text-forest-700 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
                {isTrustedAdminSession(currentUser) && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdminOpen(true);
                      setMobileMenuOpen(false);
                    }}
                    className={DRAWER_ROW}
                  >
                    <ShieldCheck className="w-5 h-5 text-forest-700 shrink-0" aria-hidden="true" />
                    <span>Moderation Console</span>
                  </button>
                )}
              </div>

              <div className="mt-3 pt-3 border-t border-charcoal-900/10">
                {currentUser ? (
                  <>
                    <div className="px-3 pb-2">
                      <p className="text-base font-semibold text-ink truncate">
                        {currentUser.name}
                      </p>
                      <p className="text-caption text-charcoal-500">
                        Active persona:{' '}
                        <span className="font-semibold text-ink capitalize">{personaLabel}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="capitalize">{currentUser.role}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        openMyProfileModal();
                        setMobileMenuOpen(false);
                      }}
                      className={DRAWER_ROW}
                    >
                      <User className="w-5 h-5 text-forest-700 shrink-0" aria-hidden="true" />
                      <span>My Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        openOnboardingModal();
                        setMobileMenuOpen(false);
                      }}
                      className={DRAWER_ROW}
                    >
                      <PlusCircle className="w-5 h-5 text-forest-700 shrink-0" aria-hidden="true" />
                      <span>Onboarding</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        setMobileMenuOpen(false);
                      }}
                      className={`${DRAWER_ROW_BASE} font-medium text-danger-strong`}
                    >
                      <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>Sign out</span>
                    </button>
                  </>
                ) : (
                  <div className="grid grid-cols-2 gap-2 px-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        openAuthModal('signin');
                        setMobileMenuOpen(false);
                      }}
                      className="min-h-[48px] rounded-full bg-surface border border-charcoal-900/10 text-ink text-base font-semibold press-scale"
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        openAuthModal('signup');
                        setMobileMenuOpen(false);
                      }}
                      className="min-h-[48px] rounded-full bg-forest-800 hover:bg-forest-900 text-ivory-50 text-base font-semibold press-scale transition-[background-color,transform] duration-200 ease-apple"
                    >
                      Register
                    </button>
                  </div>
                )}
              </div>

              {/* Reachable by keyboard and screen reader; sighted pointer users have the toggle. */}
              <button
                type="button"
                onClick={closeMobileMenu}
                className="sr-only focus:not-sr-only focus:mt-3 focus:mx-3 focus:min-h-[44px] focus:px-4 focus:inline-flex focus:items-center focus:rounded-xl focus:text-sm focus:font-semibold focus:text-ink focus:bg-charcoal-900/5"
              >
                Close menu
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
