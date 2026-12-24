import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { Search, MapPin, IndianRupee, Home, Users, ArrowRight } from 'lucide-react';
import { ArchitecturalLandscape } from './ArchitecturalLandscape';
import { POPULAR_LOCALITIES } from '../../data/seedData';
import { APPLE_EASE } from '../motion/MotionPrimitives';

export const Hero: React.FC = () => {
  const { filters, setFilters, activeTab, setActiveTab, properties, flatmates } = useApp();
  const shouldReduceMotion = useReducedMotion();

  const handleSearchClick = () => {
    const el = document.getElementById('discovery-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const setLocality = (loc: string) => {
    setFilters((prev) => ({ ...prev, locality: loc }));
    handleSearchClick();
  };

  const activeInventoryCount =
    activeTab === 'flatmates'
      ? flatmates.length
      : properties.filter((p) => p.status === 'active').length;

  // The navbar's generic "places" view is shown under Entire Flats in the discovery
  // section's own tab switcher, so the hero pill mirrors that.
  const isEntireFlatsActive = activeTab === 'entire_flats' || activeTab === 'places';

  const animProps = (delay: number) =>
    shouldReduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 16 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.5, delay, ease: APPLE_EASE },
        };

  // Shared by the three category pills. 13px on phones so "Family Stays" fits a third of a
  // 320px screen; 14px from sm up. Always a 44px target.
  const pillClass = (active: boolean) =>
    `min-h-[44px] flex items-center justify-center gap-1.5 px-1.5 sm:px-5 rounded-full text-footnote sm:text-sm font-semibold whitespace-nowrap press-scale transition-[background-color,color,transform] duration-200 ease-apple ${
      active ? 'bg-forest-800 text-ivory-50 shadow-2xs' : 'text-charcoal-700 hover:text-ink'
    }`;

  // Search controls: 16px below sm so iOS Safari does not zoom the page on focus.
  const selectClass =
    'w-full min-h-[44px] bg-transparent rounded-xl pr-2 md:pr-5 text-base sm:text-sm font-semibold text-ink cursor-pointer';
  const fieldLabelClass =
    'flex items-center gap-1 text-caption font-medium text-charcoal-500 leading-none pb-0.5';

  return (
    <section className="relative pt-16 sm:pt-24 lg:pt-32 bg-canvas overflow-x-clip">
      {/* Subtle architectural daylight radial atmospheric wash with smooth fade */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(235,222,201,0.42)_0%,rgba(245,243,237,0)_72%)] pointer-events-none"
      />

      <div className="max-w-7xl mx-auto px-5 sm:px-8 text-center relative z-20">
        {/* Eyebrow: the hero's single tracked micro-label */}
        <motion.p
          {...animProps(0)}
          className="text-caption font-semibold uppercase tracking-[0.14em] text-forest-700 mb-6"
        >
          Made for moving, anywhere in India
        </motion.p>

        {/* Display headline */}
        <motion.h1
          {...animProps(0.05)}
          className="font-serif text-display font-semibold text-ink text-balance mb-6"
        >
          Affordable living <br />
          <span className="italic font-normal text-forest-700">starts with the right people.</span>
        </motion.h1>

        {/* Supporting Copy & Tagline */}
        <motion.p
          {...animProps(0.1)}
          className="text-lead text-charcoal-500 max-w-2xl mx-auto mb-10"
        >
          Find your flatmate, your room, or a family stay.{' '}
          <span className="font-medium text-ink sm:whitespace-nowrap">
            Find your place. Find your people.
          </span>
        </motion.p>

        {/* Priority Primary Actions: Sleek Apple Segmented Mode Track */}
        <motion.div {...animProps(0.14)} className="flex justify-center mb-4">
          {/* The pills are the hero's only category control (the search panel no longer repeats it) */}
          <div
            role="group"
            aria-label="Living category"
            className="grid w-full grid-cols-3 sm:w-auto sm:inline-flex items-center p-1 bg-charcoal-900/5 rounded-full max-w-full gap-0.5 sm:gap-1"
          >
            <button
              type="button"
              aria-pressed={activeTab === 'flatmates'}
              onClick={() => {
                setActiveTab('flatmates');
                handleSearchClick();
              }}
              className={pillClass(activeTab === 'flatmates')}
            >
              <Users className="hidden sm:inline w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Flatmates</span>
              <span className="hidden sm:inline">Find Flatmates</span>
            </button>

            <button
              type="button"
              aria-pressed={activeTab === 'family_stays'}
              onClick={() => {
                setActiveTab('family_stays');
                handleSearchClick();
              }}
              className={pillClass(activeTab === 'family_stays')}
            >
              <Home className="hidden sm:inline w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Family Stays</span>
              <span className="hidden md:inline text-caption font-semibold leading-none bg-sand-200 text-forest-950 px-2 py-1 rounded-full">
                Meals
              </span>
            </button>

            <button
              type="button"
              aria-pressed={isEntireFlatsActive}
              onClick={() => {
                setActiveTab('entire_flats');
                handleSearchClick();
              }}
              className={pillClass(isEntireFlatsActive)}
            >
              <span className="sm:hidden">Entire Flats</span>
              <span className="hidden sm:inline">Browse Entire Flats</span>
              <ArrowRight className="hidden sm:inline w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </motion.div>

        {/* Search panel: one surface, 44px targets, 16px controls on phones */}
        <motion.div
          {...animProps(0.18)}
          className="apple-bezel-shell rounded-3xl p-2 sm:p-3 max-w-3xl mx-auto"
        >
          {/* Category is chosen with the pills above, so the panel only carries where + how much.
              Phones: locality on its own row, budget + search share the second row.
              sm and up: one row — locality takes the free space, budget gets a fixed column
              wide enough for its longest option, and the search button sizes to its label. */}
          <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_10.5rem_auto] gap-2 items-center">
            {/* Locality Input */}
            <div className="col-span-2 sm:col-span-1 min-w-0 text-left px-2 sm:px-3 border-b pb-2 sm:pb-0 sm:border-b-0 sm:border-r border-charcoal-900/10">
              <label htmlFor="hero-locality-select" className={fieldLabelClass}>
                <MapPin className="w-3.5 h-3.5 text-forest-700 shrink-0" aria-hidden="true" />
                <span>Locality / City</span>
              </label>
              <select
                id="hero-locality-select"
                value={filters.locality}
                onChange={(e) => setFilters((prev) => ({ ...prev, locality: e.target.value }))}
                className={`${selectClass} truncate`}
              >
                {POPULAR_LOCALITIES.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            {/* Max Budget */}
            <div className="col-span-1 min-w-0 text-left px-2 sm:px-3">
              <label htmlFor="hero-budget-select" className={fieldLabelClass}>
                <IndianRupee className="w-3.5 h-3.5 text-forest-700 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Max Budget</span>
              </label>
              <select
                id="hero-budget-select"
                value={filters.maxBudget}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, maxBudget: Number(e.target.value) }))
                }
                className={`${selectClass} tabular-nums`}
              >
                <option value="15000">₹15,000 / mo</option>
                <option value="25000">₹25,000 / mo</option>
                <option value="35000">₹35,000 / mo</option>
                {/* 60000 is BUDGET_NO_CAP: the results filter treats it as uncapped */}
                <option value="60000">No limit</option>
              </select>
            </div>

            {/* Search Action CTA */}
            <div className="col-span-1">
              <button
                type="button"
                onClick={handleSearchClick}
                className="w-full min-h-[48px] bg-forest-800 hover:bg-forest-900 text-ivory-50 font-semibold px-5 md:px-7 rounded-full flex items-center justify-center gap-2 press-scale transition-[background-color,transform] duration-200 ease-apple shadow-soft"
              >
                <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="text-sm whitespace-nowrap">
                  Search{activeInventoryCount > 0 ? ` (${activeInventoryCount})` : ''}
                </span>
              </button>
            </div>
          </div>
        </motion.div>

        {/* Quick Locality Hubs — >= 44px touch height, accessible contrast, clean fade mask on tiny phones */}
        <motion.div
          {...animProps(0.22)}
          className="mt-6 flex items-center justify-start sm:justify-center gap-2 overflow-x-auto no-scrollbar mask-fade-x sm:[mask-image:none] py-1 pr-4 sm:pr-0 text-sm"
        >
          <span className="text-charcoal-500 shrink-0 mr-1">Popular hubs:</span>
          {[
            'DLF Phase 4, Gurugram',
            'Hauz Khas, Delhi',
            'Saket, Delhi',
            'Indiranagar, Bengaluru',
            'Bandra West, Mumbai',
          ].map((hub) => (
            <button
              key={hub}
              type="button"
              onClick={() => setLocality(hub)}
              className="min-h-[44px] inline-flex items-center shrink-0 bg-charcoal-900/5 hover:bg-surface text-charcoal-700 hover:text-ink px-4 rounded-full border border-transparent hover:border-charcoal-900/10 press-scale transition-[background-color,border-color,color,transform] duration-200 ease-apple text-sm font-medium"
            >
              {hub.split(',')[0]}
            </button>
          ))}
        </motion.div>

        <motion.p {...animProps(0.26)} className="hidden sm:block mt-4 text-sm text-charcoal-500">
          100% zero brokerage for owners.
        </motion.p>
      </div>

      {/* Architectural illustration. It closes the hero and may sit below the fold. */}
      <ArchitecturalLandscape />
    </section>
  );
};
