import React, { useRef } from 'react';
import { motion, useReducedMotion, useTransform } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { ArrowRight, MapPin, Mail } from 'lucide-react';
import { isTrustedAdminSession } from '../../services/authorizationService';
import {
  Magnetic,
  Parallax,
  Reveal,
  Stagger,
  StaggerItem,
  TextReveal,
  useSectionProgress,
} from '../motion';
import type { DiscoveryTab } from '../../types';

/**
 * The closing wordmark: decorative, so hidden from assistive tech (the brand name is already in
 * the footer copy). It rises and brightens as the page reaches its end, driven by a motion value.
 */
const RisingWordmark: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const progress = useSectionProgress(ref, ['start end', 'end end']);
  const y = useTransform(progress, [0, 1], ['55%', '0%']);
  const opacity = useTransform(progress, [0, 0.6, 1], [0.25, 0.7, 1]);
  return (
    <div ref={ref} aria-hidden="true" className="overflow-hidden select-none pointer-events-none">
      <motion.div
        style={reduce ? undefined : { y, opacity }}
        className="font-serif font-bold tracking-tighter text-center whitespace-nowrap leading-[0.8] text-[31vw] bg-gradient-to-b from-sand-300/80 via-sand-300/40 to-sand-300/10 bg-clip-text text-transparent"
      >
        aashvo
      </motion.div>
    </div>
  );
};

const CATEGORY_LINKS: { tab: DiscoveryTab; label: string }[] = [
  { tab: 'flatmates', label: 'Find Flatmates & Roommates' },
  { tab: 'family_stays', label: 'Family Stays (with Meals)' },
  { tab: 'entire_flats', label: 'Entire Flats & Apartments' },
];

const FOOTER_HEADING = 'font-sans text-footnote font-semibold text-ivory-50 mb-1 md:mb-3';
const FOOTER_LIST = 'grid grid-cols-1 md:block md:space-y-1';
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
  // The last line of copy must stay clear of the floating AASHVO AI pill (App.tsx). The
  // decorative wordmark below the copyright gives that room from md up (it is taller than the
  // pill's reach there); on phones it is short, so padding makes up the rest. While listings
  // are being compared the pill rides above the compare bar, so phones get more room.
  const pillClearance = (comparedPropertyIds?.length ?? 0) > 0 ? 'pb-40 md:pb-0' : 'pb-20 md:pb-0';

  const goToCategory = (tab: DiscoveryTab) => {
    setActiveTab(tab);
    document.getElementById('discovery-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer
      data-nav-tone="dark"
      className={`on-dark relative overflow-hidden bg-forest-900 text-ivory-100 pt-16 sm:pt-24 ${pillClearance}`}
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Provider Call to Action scene */}
        <Reveal y={40} duration={0.9}>
          <div className="relative isolate overflow-hidden bg-forest-800 bg-scene-light rounded-[2rem] px-6 py-12 sm:px-12 sm:py-20 lg:px-16 mb-14 sm:mb-20 border border-white/10 grid lg:grid-cols-12 gap-8 items-end">
            <Parallax
              speed={0.9}
              range={160}
              className="pointer-events-none absolute -z-10 -top-36 -right-24 w-96 h-96"
            >
              <div
                aria-hidden="true"
                className="w-full h-full rounded-full bg-sand-400/25 blur-3xl"
              />
            </Parallax>
            <div className="lg:col-span-8">
              <span className="eyebrow">For Property Owners Across India</span>
              <TextReveal
                as="h2"
                text="Have a flat or room to share?"
                className="font-serif text-title font-semibold text-ivory-50 mt-4 mb-5 text-balance"
              />
              <p className="text-ivory-200 text-lead max-w-2xl">
                List directly with zero brokerage. Connect with students and working professionals
                with full address and privacy control.
              </p>
            </div>

            <div className="lg:col-span-4 flex lg:justify-end">
              <Magnetic className="w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setIsListPropertyOpen(true)}
                  className="group w-full min-h-[56px] bg-sand-300 hover:bg-sand-200 text-forest-950 font-semibold pl-7 pr-2 rounded-full press-scale transition-[background-color,transform] duration-200 ease-apple flex items-center justify-between sm:justify-center gap-3 shrink-0"
                >
                  <span>List Property (₹0 Fee)</span>
                  <span className="w-10 h-10 rounded-full bg-forest-950 text-sand-300 flex items-center justify-center transition-transform duration-300 ease-apple group-hover:translate-x-0.5">
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </button>
              </Magnetic>
            </div>
          </div>
        </Reveal>

        {/* Main Footer Links (High-Contrast WCAG AA on dark charcoal surface) */}
        <Stagger
          gap={0.1}
          className="grid grid-cols-1 md:grid-cols-5 gap-8 pb-10 border-b border-white/10"
        >
          <StaggerItem y={20} className="md:col-span-2 space-y-4">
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
            <div className="pt-2 text-sm text-ivory-200 space-y-1">
              <p className="flex items-center space-x-2">
                <MapPin className="w-4 h-4 text-sand-400 shrink-0" aria-hidden="true" />
                <span>
                  Pan-India Shared Living • Connecting flatmates and homes across Indian cities
                </span>
              </p>
              <a
                href="mailto:support@aashvo.com"
                className="min-h-[44px] inline-flex items-center space-x-2 hover:text-sand-300 transition-colors duration-200 ease-apple"
              >
                <Mail className="w-4 h-4 text-sand-400 shrink-0" aria-hidden="true" />
                <span>support@aashvo.com</span>
              </a>
            </div>
          </StaggerItem>

          {/* One link per destination; category links switch the discovery tab before scrolling. */}
          <StaggerItem y={20}>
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
          </StaggerItem>

          <StaggerItem y={20}>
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
          </StaggerItem>

          <StaggerItem y={20}>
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
          </StaggerItem>
        </Stagger>

        {/* Bottom copyright */}
        <div className="pt-8 pb-10 sm:pb-14 flex flex-col sm:flex-row items-center justify-between text-center sm:text-left text-footnote text-ivory-200 gap-2 sm:gap-4">
          <p>
            © {new Date().getFullYear()} Aashvo. All rights reserved. Pan-India Affordable Living.
          </p>
          <p className="flex items-center space-x-1 font-serif text-sand-300 italic">
            <span>Find your place. Find your people.</span>
          </p>
        </div>
      </div>
      <RisingWordmark />
    </footer>
  );
};
