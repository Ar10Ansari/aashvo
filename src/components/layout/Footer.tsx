import React from 'react';
import { useApp } from '../../context/AppContext';
import { ArrowRight, MapPin, Mail } from 'lucide-react';
import { isTrustedAdminSession } from '../../services/authorizationService';
import { ScrollReveal } from '../motion/MotionPrimitives';

export const Footer: React.FC = () => {
  const {
    setIsListPropertyOpen,
    setIsAdminOpen,
    setIsHelpOpen,
    setIsCalculatorOpen,
    openLegalModal,
    currentUser,
  } = useApp();

  return (
    <footer className="bg-[#0E1311] text-ivory-100 pt-10 sm:pt-20 pb-24 md:pb-14 border-t border-white/[0.06]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Provider Call to Action Banner */}
        <ScrollReveal>
          <div className="relative overflow-hidden bg-[#152B20] rounded-[28px] sm:rounded-[32px] p-5 sm:p-12 mb-8 sm:mb-16 border border-white/[0.08] shadow-apple flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-sand-400/15 blur-3xl"
            />
            <div className="max-w-2xl relative z-10">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-300 block">
                For Property Owners Across India
              </span>
              <h2 className="font-serif text-xl sm:text-3xl font-semibold text-white mt-2 sm:mt-2.5 mb-2 sm:mb-2.5 tracking-[-0.02em]">
                Have a flat or room to share?
              </h2>
              <p className="text-ivory-200/85 text-sm leading-relaxed">
                List directly with zero brokerage. Connect with students and working professionals with full address and privacy control.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsListPropertyOpen(true)}
              className="relative z-10 min-h-[48px] bg-sand-300 hover:bg-sand-200 text-forest-950 font-semibold px-6 py-3.5 rounded-full shadow-md press-scale transition-[background-color,transform] duration-200 flex items-center space-x-2 flex-shrink-0"
            >
              <span>List Property (₹0 Fee)</span>
              <ArrowRight className="w-4 h-4 text-forest-950" />
            </button>
          </div>
        </ScrollReveal>

        {/* Main Footer Links (High-Contrast WCAG AA on dark charcoal surface) */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-5 sm:gap-8 pb-6 sm:pb-10 border-b border-charcoal-700/80">
          <div className="md:col-span-2 space-y-2.5 sm:space-y-4">
            <div className="flex items-baseline space-x-1">
              <span className="font-serif text-3xl font-bold tracking-tight text-white">aashvo</span>
              <span className="w-2 h-2 rounded-full bg-sand-400 inline-block" />
            </div>
            <p className="text-xs sm:text-sm text-ivory-200/85 leading-relaxed max-w-sm">
              India&apos;s affordable-living discovery platform for students and working professionals. Connecting people with compatible flatmates, affordable rooms in family homes with meals, and shared living across Indian cities.
            </p>
            <div className="pt-2 text-xs text-ivory-200/85 space-y-1.5">
              <p className="flex items-center space-x-2">
                <MapPin className="w-3.5 h-3.5 text-sand-400 shrink-0" />
                <span>Pan-India Shared Living • Connecting flatmates and homes across Indian cities</span>
              </p>
              <p className="flex items-center space-x-2">
                <Mail className="w-3.5 h-3.5 text-sand-400 shrink-0" />
                <span>support@aashvo.com</span>
              </p>
            </div>
          </div>

          <div>
            <h3 className="font-serif text-sm font-semibold text-white uppercase tracking-wider mb-1 md:mb-3">
              Explore Living
            </h3>
            <ul className="grid grid-cols-2 gap-x-4 md:block md:space-y-1 text-xs text-ivory-200/90">
              <li>
                <a href="#discovery-section" className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 transition-colors">
                  Find Flatmates & Roommates
                </a>
              </li>
              <li>
                <a href="#discovery-section" className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 transition-colors">
                  Family Stays (with Meals)
                </a>
              </li>
              <li>
                <a href="#discovery-section" className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 transition-colors">
                  Entire Flats & Apartments
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setIsCalculatorOpen?.(true)}
                  className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 text-left transition-colors"
                >
                  Rent Split Calculator
                </button>
              </li>
              <li>
                <a href="#our-founders" className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 transition-colors font-medium text-sand-300">
                  Our Founders →
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-serif text-sm font-semibold text-white uppercase tracking-wider mb-1 md:mb-3">
              Trust, Safety & Help
            </h3>
            <ul className="grid grid-cols-2 gap-x-4 md:block md:space-y-1 text-xs text-ivory-200/90">
              <li>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 text-left transition-colors font-semibold text-sand-300"
                >
                  Help Centre & FAQs
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 text-left transition-colors"
                >
                  Contact Support Team
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openLegalModal?.('safety')}
                  className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 text-left transition-colors"
                >
                  Zero Advance Payment Rules
                </button>
              </li>
              {isTrustedAdminSession(currentUser) && (
                <li>
                  <button
                    type="button"
                    onClick={() => setIsAdminOpen(true)}
                    className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 text-left transition-colors"
                  >
                    Staff Moderation Console
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="font-serif text-sm font-semibold text-white uppercase tracking-wider mb-1 md:mb-3">
              Legal & Privacy
            </h3>
            <ul className="grid grid-cols-2 gap-x-4 md:block md:space-y-1 text-xs text-ivory-200/90">
              <li>
                <button
                  type="button"
                  onClick={() => openLegalModal?.('privacy')}
                  className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 text-left transition-colors"
                >
                  Privacy Policy (Address Masking)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openLegalModal?.('terms')}
                  className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 text-left transition-colors"
                >
                  Terms of Service
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 text-left transition-colors"
                >
                  Track Your Support Ticket
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(true)}
                  className="min-h-[44px] inline-flex items-center py-2 hover:text-sand-300 text-left transition-colors"
                >
                  Report Community Guideline Issue
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom copyright */}
        <div className="pt-5 sm:pt-8 flex flex-col sm:flex-row items-center justify-between text-center sm:text-left text-xs text-ivory-200/85 gap-2 sm:gap-4">
          <p>© {new Date().getFullYear()} Aashvo. All rights reserved. Pan-India Affordable Living.</p>
          <p className="flex items-center space-x-1 font-serif text-sand-300 italic">
            <span>Find your place. Find your people.</span>
          </p>
        </div>
      </div>
    </footer>
  );
};
