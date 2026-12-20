import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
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
import { APPLE_EASE } from '../motion/MotionPrimitives';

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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setProfileDropdownOpen(false);
        setExploreDropdownOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F5F3ED]/95 backdrop-blur-xl border-b border-charcoal-200/60 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-[60px] sm:h-16 gap-2">
          {/* Left: Brand Wordmark + Primary Desktop Nav */}
          <div className="flex items-center gap-3 xl:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('places');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 rounded-xl px-1 min-h-[44px] flex items-center space-x-1.5 shrink-0"
              aria-label="Aashvo home"
            >
              <span className="font-serif text-2xl sm:text-[1.75rem] font-bold tracking-tight text-forest-800 transition-colors group-hover:text-forest-900">
                aashvo
              </span>
              <span className="w-2 h-2 rounded-full bg-sand-500 group-hover:bg-sand-600 transition-colors inline-block translate-y-1" />
            </button>

            {/* Desktop Navigation Links — visible >= 1024px (lg) with zero wrapping */}
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5 xl:gap-1.5 text-xs xl:text-[13px] font-medium">
              {/* 1. Explore */}
              <div
                className="relative"
                onMouseEnter={() => setExploreDropdownOpen(true)}
                onMouseLeave={() => setExploreDropdownOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('places');
                    scrollToSection('discovery-section');
                  }}
                  aria-expanded={exploreDropdownOpen}
                  className={`min-h-[44px] px-3 py-2 rounded-full transition-colors duration-200 flex items-center space-x-1 whitespace-nowrap press-scale text-[13px] tracking-[-0.01em] ${
                    activeTab === 'places' || activeTab === 'flatmates' || activeTab === 'family_stays' || activeTab === 'entire_flats'
                      ? 'text-forest-900 bg-charcoal-900/[0.06] font-semibold'
                      : 'text-charcoal-700 hover:text-charcoal-900 hover:bg-charcoal-900/[0.04] font-medium'
                  }`}
                >
                  <span>Explore</span>
                  <ChevronDown className={`w-3 h-3 text-charcoal-500 transition-transform duration-200 ${exploreDropdownOpen ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {exploreDropdownOpen && (
                    <motion.div
                      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: APPLE_EASE }}
                      className="absolute left-0 mt-1.5 w-52 bg-white/95 backdrop-blur-2xl rounded-2xl shadow-apple border border-charcoal-900/[0.08] py-1.5 z-50"
                    >
                      {[
                        { id: 'flatmates' as const, label: 'Flatmates & Rooms' },
                        { id: 'family_stays' as const, label: 'Family Stays', badge: 'Meals' },
                        { id: 'entire_flats' as const, label: 'Entire Flats' },
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveTab(item.id);
                            setExploreDropdownOpen(false);
                            scrollToSection('discovery-section');
                          }}
                          className={`w-full min-h-[44px] text-left px-3.5 py-2 text-xs flex items-center justify-between hover:bg-ivory-100/80 transition-colors ${
                            activeTab === item.id ? 'text-forest-900 font-semibold bg-forest-50/60' : 'text-charcoal-800 font-medium'
                          }`}
                        >
                          <span>{item.label}</span>
                          {item.badge && (
                            <span className="text-[10px] bg-sand-100 text-forest-950 px-2 py-0.5 rounded-full font-semibold">
                              {item.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 2. Connect */}
              <button
                type="button"
                onClick={() => openConnectModal('discover')}
                className="min-h-[44px] px-3 py-2 rounded-full transition-colors duration-200 flex items-center space-x-1.5 text-[13px] tracking-[-0.01em] text-charcoal-700 hover:text-forest-900 hover:bg-charcoal-900/[0.04] font-medium whitespace-nowrap press-scale"
                title="Aashvo Connect — Swipe & Mutual Matching"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-forest-600 shrink-0" aria-hidden="true" />
                <span>Connect</span>
              </button>

              {/* 3. Saved */}
              <button
                type="button"
                onClick={() => setIsSavedOpen(true)}
                className="min-h-[44px] px-3 py-2 rounded-full transition-colors duration-200 flex items-center text-[13px] tracking-[-0.01em] text-charcoal-700 hover:text-forest-900 hover:bg-charcoal-900/[0.04] font-medium whitespace-nowrap press-scale"
                title="Saved Listings & Shortlists"
              >
                <span>Saved</span>
              </button>

              {/* 4. Messages */}
              <button
                type="button"
                onClick={() => openConnectModal('matches')}
                className="min-h-[44px] px-3 py-2 rounded-full transition-colors duration-200 flex items-center text-[13px] tracking-[-0.01em] text-charcoal-700 hover:text-forest-900 hover:bg-charcoal-900/[0.04] font-medium whitespace-nowrap press-scale"
                title="Conversations & Match Messages"
              >
                <span>Messages</span>
              </button>

              {/* 5. My Activity */}
              <button
                type="button"
                onClick={() => openMyActivityModal('visits')}
                className="min-h-[44px] px-3 py-2 rounded-full transition-colors duration-200 flex items-center text-[13px] tracking-[-0.01em] text-charcoal-700 hover:text-forest-900 hover:bg-charcoal-900/[0.04] font-medium whitespace-nowrap press-scale"
                title="Visits, Agreements, Move-In Checklists & Verifications"
              >
                <span className="xl:hidden">Activity</span>
                <span className="hidden xl:inline">My Activity</span>
              </button>

              {/* Founders anchor */}
              <button
                type="button"
                onClick={() => scrollToSection('our-founders')}
                className="hidden xl:inline-flex min-h-[44px] px-3 py-2 rounded-full text-[13px] tracking-[-0.01em] text-charcoal-700 hover:text-forest-900 hover:bg-charcoal-900/[0.04] font-medium transition-colors duration-200 whitespace-nowrap press-scale items-center"
              >
                Founders
              </button>
            </nav>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-1.5 shrink-0">
            {/* Quick Rent Calculator button */}
            <button
              type="button"
              onClick={() => setIsCalculatorOpen(true)}
              className="hidden xl:flex min-h-[44px] min-w-[44px] items-center justify-center p-2.5 rounded-full text-charcoal-700 hover:text-forest-900 hover:bg-charcoal-900/[0.04] transition-colors duration-200 press-scale"
              title="Rent & Utility Split Calculator"
              aria-label="Open Rent Split Calculator"
            >
              <Calculator className="w-4 h-4" strokeWidth={1.75} />
            </button>

            {/* In-App Notifications Center */}
            <NotificationCenter />

            {/* Admin Badge: Restricted to verified staff identity */}
            {isTrustedAdminSession(currentUser) && (
              <button
                type="button"
                onClick={() => setIsAdminOpen(true)}
                className="min-h-[44px] text-xs font-medium text-charcoal-800 hover:text-forest-900 px-3 py-2 rounded-full hover:bg-charcoal-900/[0.04] flex items-center space-x-1.5 transition-colors duration-200 whitespace-nowrap"
                title="Open Safety & Moderation Queue"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-forest-700 shrink-0" />
                <span>Moderation Console</span>
              </button>
            )}

            {currentUser ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="min-h-[44px] flex items-center space-x-2 text-[13px] font-medium text-charcoal-800 hover:text-forest-900 bg-white/80 px-3 py-1.5 rounded-full border border-charcoal-900/[0.08] shadow-2xs transition-colors duration-200 whitespace-nowrap press-scale"
                >
                  <div className="w-6 h-6 rounded-full bg-forest-100 text-forest-900 font-semibold flex items-center justify-center text-xs shrink-0">
                    {currentUser.name.charAt(0)}
                  </div>
                  <span className="max-w-[110px] truncate">{currentUser.name}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-charcoal-500 shrink-0" />
                </button>

                {profileDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-apple border border-charcoal-200/70 py-2 z-50">
                    {/* Account Identity & System Role */}
                    <div className="px-4 py-2.5 border-b border-charcoal-100">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] text-charcoal-600 uppercase tracking-wider font-bold">Account</p>
                        <span className="text-[10px] bg-charcoal-100 text-charcoal-800 px-2 py-0.5 rounded-full font-semibold uppercase">
                          Role: {currentUser.role}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-charcoal-900 truncate mt-0.5">{currentUser.name}</p>
                      <p className="text-xs text-charcoal-600 truncate">{currentUser.email}</p>

                      {/* Active Marketplace Persona Pill */}
                      <div className="mt-2.5 p-2 bg-forest-50/80 rounded-xl border border-forest-100/80 flex items-center justify-between">
                        <div>
                          <p className="text-[9px] uppercase tracking-wider text-forest-800 font-bold">Active Persona</p>
                          <p className="text-xs font-bold text-forest-900 capitalize">
                            {activeMarketplaceProfile?.displayName || activeMarketplaceProfile?.profileType?.replace('_', ' ') || 'Flatmate Seeker'}
                          </p>
                        </div>
                        <span className="text-[9px] bg-forest-800 text-white font-extrabold px-1.5 py-0.5 rounded">
                          ACTIVE
                        </span>
                      </div>
                    </div>

                    {/* Persona Switcher Quick Actions */}
                    {marketplaceProfiles && marketplaceProfiles.length > 1 && (
                      <div className="px-4 py-2 border-b border-charcoal-100 bg-ivory-50/60">
                        <p className="text-[10px] uppercase font-bold text-charcoal-600 mb-1.5">Switch Persona</p>
                        <div className="space-y-1">
                          {marketplaceProfiles
                            .filter((p) => !p.isCurrentActive)
                            .map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={async () => {
                                  await switchMarketplaceProfile(p.profileType);
                                  setProfileDropdownOpen(false);
                                }}
                                className="w-full min-h-[44px] text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-charcoal-800 hover:bg-forest-50 hover:text-forest-900 flex items-center justify-between transition-colors"
                              >
                                <span className="capitalize">{p.displayName || p.profileType.replace('_', ' ')}</span>
                                <span className="text-[10px] text-forest-700 font-bold">Switch</span>
                              </button>
                            ))}
                        </div>
                      </div>
                    )}

                    {/* My Profile Navigation */}
                    <div className="py-1 border-b border-charcoal-100">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          openMyProfileModal();
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-xs font-bold text-forest-900 hover:bg-forest-50 flex items-center justify-between"
                      >
                        <span className="flex items-center space-x-2">
                          <User className="w-4 h-4 text-forest-700" />
                          <span>My Profile & Personas</span>
                        </span>
                        {profileCompletion && (
                          <span className="text-[10px] bg-sand-200 text-forest-950 px-1.5 py-0.5 rounded-full font-bold tabular-nums">
                            {profileCompletion.totalPercent}%
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          openOnboardingModal();
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-xs text-charcoal-800 hover:bg-ivory-100 flex items-center space-x-2 font-medium"
                      >
                        <PlusCircle className="w-4 h-4 text-forest-700" />
                        <span>Edit / Complete Profile Flow</span>
                      </button>
                    </div>

                    <div className="py-1">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          openConnectModal('discover');
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-sm text-charcoal-800 hover:bg-ivory-100 flex items-center space-x-2 font-medium"
                      >
                        <Sparkles className="w-4 h-4 text-forest-700" />
                        <span>Aashvo Connect (Matches)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          openMyActivityModal('visits');
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-sm text-charcoal-800 hover:bg-ivory-100 flex items-center space-x-2 font-medium"
                      >
                        <Calendar className="w-4 h-4 text-forest-700" />
                        <span>My Activity (Visits & Tenancy)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          setIsSavedOpen(true);
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-sm text-charcoal-700 hover:bg-ivory-100 flex items-center space-x-2"
                      >
                        <Bookmark className="w-4 h-4 text-forest-700" />
                        <span>Saved Listings & Shortlists</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          setIsCalculatorOpen(true);
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-sm text-charcoal-700 hover:bg-ivory-100 flex items-center space-x-2"
                      >
                        <Calculator className="w-4 h-4 text-forest-700" />
                        <span>Rent & Utility Split Calculator</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          setIsRentalTrustOpen(true);
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-sm text-charcoal-700 hover:bg-ivory-100 flex items-center space-x-2"
                      >
                        <ShieldCheck className="w-4 h-4 text-forest-700" />
                        <span>Rental Trust & Ledger</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          setIsHelpOpen(true);
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-sm text-charcoal-700 hover:bg-ivory-100 flex items-center space-x-2"
                      >
                        <HelpCircle className="w-4 h-4 text-forest-700" />
                        <span>Help Centre & Tickets</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          setIsListPropertyOpen(true);
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-sm text-charcoal-700 hover:bg-ivory-100 flex items-center space-x-2"
                      >
                        <PlusCircle className="w-4 h-4 text-forest-700" />
                        <span>Add New Listing</span>
                      </button>
                    </div>

                    <div className="border-t border-charcoal-100 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          logout();
                        }}
                        className="w-full min-h-[44px] text-left px-4 py-2 text-sm text-red-700 hover:bg-red-50 flex items-center space-x-2"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => openAuthModal('signin')}
                  className="min-h-[44px] text-[13px] font-medium text-charcoal-800 hover:text-forest-900 px-3 py-2 rounded-full hover:bg-charcoal-900/[0.04] transition-colors duration-200 whitespace-nowrap press-scale"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('signup')}
                  className="hidden xl:inline-flex min-h-[44px] items-center text-[13px] font-medium text-charcoal-700 hover:text-forest-900 px-3 py-2 rounded-full hover:bg-charcoal-900/[0.04] transition-colors duration-200 whitespace-nowrap press-scale"
                >
                  Register
                </button>
              </div>
            )}

            {/* List Property Main CTA */}
            <button
              type="button"
              onClick={() => setIsListPropertyOpen(true)}
              className="min-h-[40px] sm:min-h-[44px] bg-forest-800 hover:bg-forest-900 text-ivory-50 text-[13px] font-medium px-4 py-2 rounded-full shadow-2xs transition-[background-color,transform] duration-200 flex items-center whitespace-nowrap press-scale"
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
                className="min-h-[44px] px-3 py-2 rounded-full text-[13px] font-medium text-charcoal-900 hover:bg-charcoal-900/[0.04] whitespace-nowrap press-scale"
              >
                Sign in
              </button>
            )}
            <NotificationCenter />
          </div>

          {/* Single Shared Tablet & Mobile Drawer Toggle (< 1024px) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden min-w-[44px] min-h-[44px] p-2.5 flex items-center justify-center rounded-xl text-charcoal-800 hover:text-forest-800 hover:bg-ivory-300/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-forest-700 press-scale shrink-0"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
        </div>
      </div>

      {/* Tablet & Mobile Frosted Drawer (< lg) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            id="mobile-menu-drawer"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: APPLE_EASE }}
            className="lg:hidden bg-[#F5F3ED]/98 backdrop-blur-2xl border-b border-charcoal-200/70 px-4 pt-2 pb-6 space-y-3 shadow-apple max-h-[82dvh] overflow-y-auto"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
              {[
                { id: 'flatmates' as const, label: 'Flatmates & Rooms' },
                { id: 'family_stays' as const, label: 'Family Stays' },
                { id: 'entire_flats' as const, label: 'Entire Flats' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                    scrollToSection('discovery-section');
                  }}
                  className={`min-h-[44px] p-2.5 rounded-xl text-center text-xs font-semibold transition-all press-scale ${
                    activeTab === item.id
                      ? 'bg-forest-700 text-white shadow-sm'
                      : 'bg-white border border-charcoal-200 text-charcoal-800'
                  }`}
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
                className="min-h-[44px] p-2.5 rounded-xl text-center text-xs font-semibold bg-white border border-charcoal-200 text-charcoal-800 hover:text-forest-800 press-scale"
              >
                Our Founders
              </button>
            </div>

            <div className="pt-2 border-t border-charcoal-200/50 space-y-2">
              <button
                type="button"
                onClick={() => {
                  openConnectModal('discover');
                  setMobileMenuOpen(false);
                }}
                className="w-full min-h-[44px] bg-forest-50 border border-forest-200 text-forest-900 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center space-x-2 press-scale"
              >
                <Sparkles className="w-4 h-4 text-forest-700" />
                <span>Aashvo Connect (Swipe & Matches)</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsSavedOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] bg-white border border-charcoal-200 text-charcoal-800 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 press-scale"
                >
                  <Bookmark className="w-4 h-4 text-forest-700" />
                  <span>Saved Listings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openConnectModal('matches');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] bg-white border border-charcoal-200 text-charcoal-800 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 press-scale"
                >
                  <MessageSquare className="w-4 h-4 text-forest-700" />
                  <span>Messages</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    openMyActivityModal('visits');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] bg-white border border-charcoal-200 text-charcoal-800 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 press-scale"
                >
                  <Calendar className="w-4 h-4 text-forest-700" />
                  <span>My Activity</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCalculatorOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] bg-white border border-charcoal-200 text-charcoal-800 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 press-scale"
                >
                  <Calculator className="w-4 h-4 text-forest-700" />
                  <span>Split Calculator</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsListPropertyOpen(true);
                  setMobileMenuOpen(false);
                }}
                className="w-full min-h-[44px] bg-forest-700 text-white py-3 rounded-xl font-semibold text-sm flex items-center justify-center space-x-2 shadow-sm press-scale"
              >
                <PlusCircle className="w-4 h-4 text-sand-300" />
                <span>List a property (Owner / Manager)</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsRentalTrustOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] bg-white border border-sand-300 text-charcoal-800 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center space-x-2 press-scale"
                >
                  <ShieldCheck className="w-4 h-4 text-forest-700" />
                  <span>Rental Trust & Protection</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsHelpOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] bg-white border border-charcoal-200 text-charcoal-800 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center space-x-2 press-scale"
                >
                  <HelpCircle className="w-4 h-4 text-forest-700" />
                  <span>Help Centre & Safety FAQs</span>
                </button>
              </div>

              {isTrustedAdminSession(currentUser) && (
                <button
                  type="button"
                  onClick={() => {
                    setIsAdminOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] bg-white border border-charcoal-200 text-charcoal-800 py-2.5 rounded-xl text-sm font-medium flex items-center justify-center space-x-2"
                >
                  <ShieldCheck className="w-4 h-4 text-forest-700" />
                  <span>Moderation Console</span>
                </button>
              )}

              {currentUser ? (
                <div className="space-y-2 pt-1">
                  <div className="w-full bg-ivory-300/80 text-charcoal-900 p-3 rounded-xl text-sm font-medium">
                    <div className="flex items-center justify-between">
                      <span className="truncate font-bold">{currentUser.name}</span>
                      <span className="text-[10px] bg-forest-100 text-forest-900 px-2 py-0.5 rounded font-semibold ml-2 uppercase">
                        {currentUser.role}
                      </span>
                    </div>
                    <div className="mt-2 pt-2 border-t border-charcoal-200/60 flex items-center justify-between">
                      <span className="text-xs text-charcoal-700">Active Persona:</span>
                      <span className="text-xs font-bold text-forest-900 capitalize">
                        {activeMarketplaceProfile?.displayName || activeMarketplaceProfile?.profileType?.replace('_', ' ') || 'Flatmate Seeker'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        openMyProfileModal();
                        setMobileMenuOpen(false);
                      }}
                      className="w-full min-h-[44px] bg-white border border-charcoal-200 text-forest-900 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5"
                    >
                      <User className="w-4 h-4 text-forest-700" />
                      <span>My Profile</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        openOnboardingModal();
                        setMobileMenuOpen(false);
                      }}
                      className="w-full min-h-[44px] bg-forest-700 text-white py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 shadow-sm"
                    >
                      <PlusCircle className="w-4 h-4 text-sand-300" />
                      <span>Onboarding</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] bg-red-50 hover:bg-red-100 text-red-800 border border-red-200 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      openAuthModal('signin');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] bg-white border border-charcoal-200 text-charcoal-900 py-2.5 rounded-xl text-xs font-semibold text-center"
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openAuthModal('signup');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full min-h-[44px] bg-forest-800 text-white py-2.5 rounded-xl text-xs font-semibold text-center"
                  >
                    Register
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};
