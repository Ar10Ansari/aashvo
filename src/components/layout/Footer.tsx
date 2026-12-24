import React from 'react';
import { useApp } from '../../context/AppContext';
import { ArrowRight, MapPin, Mail } from 'lucide-react';
import { isTrustedAdminSession } from '../../services/authorizationService';
import { ScrollReveal } from '../motion/MotionPrimitives';
import type { DiscoveryTab } from '../../types';

const CATEGORY_LINKS: { tab: DiscoveryTab; label: string }[] = [
  { tab: 'flatmates', label: 'Find Flatmates & Roommates' },
  { tab: 'family_stays', label: 'Family Stays (with Meals)' },
  { tab: 'entire_flats', label: 'Entire Flats & Apartments' },
];

const FOOTER_HEADING = 'font-sans text-footnote font-semibold text-ivory-50 mb-1 md:mb-3';
const FOOTER_LIST = 'grid grid-cols-2 gap-x-4 md:block md:space-y-1';
const FOOTER_LINK =
  'min-h-[44px] inline-flex items-center text-left text-sm text-ivory-200 hover:text-sand-300 transition-colors duration-200 ease-apple';

export const Footer: React.FC = () => {
  const {
    setActiveTab,
    setIsListPropertyOpen,
    setIsAdminOpen,
    setIsHelpOpen,
    setIsCalculatorOpen,
    openLegalModal,
    currentUser,
    comparedPropertyIds,
  } = useApp();
  // Bottom padding keeps the last line clear of the floating AASHVO AI pill (App.tsx).
  // While listings are being compared the pill rides above the compare bar below lg,
  // so the footer makes room for that higher position too.
  const pillClearance =
    (comparedPropertyIds?.length ?? 0) > 0 ? 'pb-56 md:pb-40 lg:pb-24' : 'pb-36 md:pb-24';

  const goToCategory = (tab: DiscoveryTab) => {
    setActiveTab(tab);
    document.getElementById('discovery-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer className={`on-dark bg-forest-900 text-ivory-100 pt-16 sm:pt-24 ${pillClearance}`}>
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Provider Call to Action Banner */}
        <ScrollReveal>
          <div className="relative overflow-hidden bg-forest-800 rounded-3xl p-6 sm:p-12 mb-12 sm:mb-16 border border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-sand-400/15 blur-3xl"
            />
            <div className="max-w-2xl relative z-10">
              <span className="text-caption font-semibold uppercase tracking-[0.14em] text-sand-300 block">
                For Property Owners Across India
              </span>
              <h2 className="font-serif text-title font-semibold text-ivory-50 mt-3 mb-3">
                Have a flat or room to share?
              </h2>
              <p className="text-ivory-200 text-base leading-relaxed">
                List directly with zero brokerage. Connect with students and working professionals
                with full address and privacy control.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsListPropertyOpen(true)}
              className="relative z-10 min-h-[48px] bg-sand-300 hover:bg-sand-200 text-forest-950 font-semibold px-6 rounded-full press-scale transition-[background-color,transform] duration-200 ease-apple flex items-center gap-2 shrink-0"
            >
              <span>List Property (₹0 Fee)</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </ScrollReveal>

        {/* Main Footer Links (High-Contrast WCAG AA on dark charcoal surface) */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-8 pb-10 border-b border-white/10">
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-baseline space-x-1">
              <span className="font-serif text-3xl font-bold tracking-tight text-ivory-50">
                aashvo
              </span>
              <span aria-hidden="true" className="w-2 h-2 rounded-full bg-sand-400 inline-block" />
            </div>
            <p className="text-sm text-ivory-200 leading-relaxed max-w-sm">
              India&apos;s affordable-living discovery platform for students and working
              professionals. Connecting people with compatible flatmates, affordable rooms in family
              homes with meals, and shared living across Indian cities.
            </p>
            <div className="pt-2 text-sm text-ivory-200 space-y-2">
              <p className="flex items-center space-x-2">
                <MapPin className="w-4 h-4 text-sand-400 shrink-0" aria-hidden="true" />
                <span>
                  Pan-India Shared Living • Connecting flatmates and homes across Indian cities
                </span>
              </p>
              <p className="flex items-center space-x-2">
                <Mail className="w-4 h-4 text-sand-400 shrink-0" aria-hidden="true" />
                <span>support@aashvo.com</span>
              </p>
            </div>
          </div>

          {/* One link per destination; category links switch the discovery tab before scrolling. */}
          <div>
            <h3 className={FOOTER_HEADING}>Explore Living</h3>
            <ul className={FOOTER_LIST}>
              {CATEGORY_LINKS.map((link) => (
                <li key={link.tab}>
                  <button
                    type="button"
                    onClick={() => goToCategory(link.tab)}
                    className={FOOTER_LINK}
                  >
                    {link.label}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => setIsCalculatorOpen?.(true)}
                  className={FOOTER_LINK}
                >
                  Rent Split Calculator
                </button>
              </li>
              <li>
                <a href="#our-founders" className={FOOTER_LINK}>
                  Our Founders
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className={FOOTER_HEADING}>Trust, Safety & Help</h3>
            <ul className={FOOTER_LIST}>
              <li>
                <button type="button" onClick={() => setIsHelpOpen(true)} className={FOOTER_LINK}>
                  Help Centre & Support
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openLegalModal?.('safety')}
                  className={FOOTER_LINK}
                >
                  Zero Advance Payment Rules
                </button>
              </li>
              {isTrustedAdminSession(currentUser) && (
                <li>
                  <button
                    type="button"
                    onClick={() => setIsAdminOpen(true)}
                    className={FOOTER_LINK}
                  >
                    Staff Moderation Console
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className={FOOTER_HEADING}>Legal & Privacy</h3>
            <ul className={FOOTER_LIST}>
              <li>
                <button
                  type="button"
                  onClick={() => openLegalModal?.('privacy')}
                  className={FOOTER_LINK}
                >
                  Privacy Policy (Address Masking)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openLegalModal?.('terms')}
                  className={FOOTER_LINK}
                >
                  Terms of Service
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom copyright */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-center sm:text-left text-footnote text-ivory-200 gap-2 sm:gap-4">
          <p>
            © {new Date().getFullYear()} Aashvo. All rights reserved. Pan-India Affordable Living.
          </p>
          <p className="flex items-center space-x-1 font-serif text-sand-300 italic">
            <span>Find your place. Find your people.</span>
          </p>
        </div>
      </div>
    </footer>
  );
};
