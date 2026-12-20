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
    setFilters(prev => ({ ...prev, locality: loc }));
    handleSearchClick();
  };

  const activeInventoryCount =
    activeTab === 'flatmates'
      ? flatmates.length
      : properties.filter(p => p.status === 'active').length;

  const animProps = (delay: number) =>
    shouldReduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.45, delay, ease: APPLE_EASE },
        };

  return (
    <section className="relative pt-1.5 sm:pt-3 lg:pt-2.5 xl:pt-4 bg-[#F5F3ED] overflow-x-clip">
      {/* Subtle architectural daylight radial atmospheric wash with smooth fade */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(235,222,201,0.42)_0%,rgba(245,243,237,0)_72%)] pointer-events-none"
      />

      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 text-center relative z-20">
        {/* Eyebrow Pill — crisp WCAG contrast & compact height */}
        <motion.div
          {...animProps(0)}
          className="inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-2 py-0.5 mb-2 max-w-full"
        >
          <div className="flex items-center space-x-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-forest-600" aria-hidden="true" />
            <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-forest-700">
              Made for moving, anywhere in India
            </span>
          </div>
          <span className="hidden sm:inline text-charcoal-400 text-[11px]" aria-hidden="true">
            •
          </span>
          <span className="hidden sm:inline text-[11px] text-charcoal-600 font-medium tracking-wide">
            100% Zero-Brokerage for Owners
          </span>
        </motion.div>

        {/* Tight Apple-Editorial Hero Headline */}
        <motion.h1
          {...animProps(0.05)}
          className="font-serif text-[1.6rem] sm:text-[2.55rem] lg:text-[2.95rem] xl:text-[3.5rem] font-semibold text-charcoal-900 tracking-tight leading-[1.06] mb-1 sm:mb-1.5"
        >
          Affordable living <br />
          <span className="italic font-normal text-forest-700">starts with the right people.</span>
        </motion.h1>

        {/* Supporting Copy & Tagline */}
        <motion.p
          {...animProps(0.1)}
          className="text-[11px] sm:text-[15px] text-charcoal-700 max-w-xl mx-auto font-normal leading-snug mb-1.5 sm:mb-2.5"
        >
          Find your flatmate, your room, or a family stay.{' '}
          <span className="font-semibold text-forest-800 whitespace-nowrap">
            Find your place. Find your people.
          </span>
        </motion.p>

        {/* Priority Primary Actions: Sleek Apple Segmented Mode Track */}
        <motion.div
          {...animProps(0.14)}
          className="flex justify-center mb-3 sm:mb-4"
        >
          <div className="inline-grid grid-cols-3 sm:inline-flex items-center p-1 bg-charcoal-900/[0.05] rounded-full max-w-full gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('flatmates');
                handleSearchClick();
              }}
              className={`min-h-[40px] sm:min-h-[44px] flex items-center justify-center space-x-1.5 px-3 sm:px-5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold press-scale transition-[background-color,color,transform] duration-200 whitespace-nowrap ${
                activeTab === 'flatmates'
                  ? 'bg-forest-800 text-ivory-50 shadow-2xs'
                  : 'text-charcoal-700 hover:text-charcoal-900'
              }`}
            >
              <Users className="hidden sm:inline w-3.5 h-3.5 text-sand-300 shrink-0" />
              <span className="sm:hidden">Flatmates</span>
              <span className="hidden sm:inline">Find Flatmates</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('family_stays');
                handleSearchClick();
              }}
              className={`min-h-[40px] sm:min-h-[44px] flex items-center justify-center space-x-1.5 px-3 sm:px-5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold press-scale transition-[background-color,color,transform] duration-200 whitespace-nowrap ${
                activeTab === 'family_stays'
                  ? 'bg-forest-800 text-ivory-50 shadow-2xs'
                  : 'text-charcoal-700 hover:text-charcoal-900'
              }`}
            >
              <Home className="hidden sm:inline w-3.5 h-3.5 text-sand-500 shrink-0" />
              <span>Family Stays</span>
              <span className="hidden md:inline text-[10px] font-bold uppercase tracking-wider bg-sand-200/90 text-forest-950 px-1.5 py-0.5 rounded-full">
                Meals
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('entire_flats');
                handleSearchClick();
              }}
              className={`min-h-[40px] sm:min-h-[44px] flex items-center justify-center space-x-1.5 px-3 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold press-scale transition-[background-color,color,transform] duration-200 whitespace-nowrap ${
                activeTab === 'entire_flats'
                  ? 'bg-forest-800 text-ivory-50 shadow-2xs'
                  : 'text-charcoal-700 hover:text-charcoal-900'
              }`}
            >
              <span className="sm:hidden">Entire Flats</span>
              <span className="hidden sm:inline">Browse Entire Flats</span>
              <ArrowRight className="hidden sm:inline w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </motion.div>

        {/* Double-Bezel Search Panel — >=44px select tap targets & compact layout */}
        <motion.div
          {...animProps(0.18)}
          className="apple-bezel-shell rounded-[24px] p-1 sm:p-1.5 max-w-4xl mx-auto"
        >
          <div className="bg-white rounded-[20px] p-1.5 sm:p-2.5 border border-charcoal-100/70">
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 sm:gap-2 items-center">
              {/* Locality Input */}
              <div className="col-span-2 sm:col-span-4 text-left px-2 sm:px-2.5 sm:border-r border-charcoal-100">
                <label
                  htmlFor="hero-locality-select"
                  className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-charcoal-600 flex items-center space-x-1 leading-none pt-0.5"
                >
                  <MapPin className="w-3 h-3 text-forest-700 shrink-0" />
                  <span>Locality / City</span>
                </label>
                <select
                  id="hero-locality-select"
                  value={filters.locality}
                  onChange={e => setFilters(prev => ({ ...prev, locality: e.target.value }))}
                  className="w-full min-h-[44px] bg-transparent pr-5 text-xs lg:text-sm font-semibold text-charcoal-900 focus:outline-none cursor-pointer truncate"
                >
                  {POPULAR_LOCALITIES.map(loc => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              {/* Living Category */}
              <div className="col-span-1 sm:col-span-3 text-left px-2 sm:px-2.5 sm:border-r border-charcoal-100">
                <label
                  htmlFor="hero-room-type-select"
                  className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-charcoal-600 flex items-center space-x-1 leading-none pt-0.5"
                >
                  <Home className="w-3 h-3 text-forest-700 shrink-0" />
                  <span className="truncate">Category</span>
                </label>
                <select
                  id="hero-room-type-select"
                  value={filters.roomType}
                  onChange={e => {
                    const val = e.target.value;
                    setFilters(prev => ({ ...prev, roomType: val }));
                    if (val === 'family_stay') {
                      setActiveTab('family_stays');
                    } else if (val === 'entire_flat') {
                      setActiveTab('entire_flats');
                    } else {
                      setActiveTab('flatmates');
                    }
                  }}
                  className="w-full min-h-[44px] bg-transparent pr-5 text-xs lg:text-sm font-semibold text-charcoal-900 focus:outline-none cursor-pointer truncate"
                >
                  <option value="all">All Living Options</option>
                  <option value="private_room">Flatmates & Shared Rooms</option>
                  <option value="family_stay">Family Stays (Resident Hosts)</option>
                  <option value="entire_flat">Entire Flats (1BHK/2BHK)</option>
                </select>
              </div>

              {/* Max Budget */}
              <div className="col-span-1 sm:col-span-3 text-left px-2 sm:px-3">
                <label
                  htmlFor="hero-budget-select"
                  className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-charcoal-500 flex items-center space-x-1 leading-none pt-0.5"
                >
                  <IndianRupee className="w-3 h-3 text-forest-700 shrink-0" />
                  <span className="truncate">Max Budget</span>
                </label>
                <select
                  id="hero-budget-select"
                  value={filters.maxBudget}
                  onChange={e => setFilters(prev => ({ ...prev, maxBudget: Number(e.target.value) }))}
                  className="w-full min-h-[44px] bg-transparent pr-5 text-xs lg:text-sm font-semibold text-charcoal-900 focus:outline-none cursor-pointer tabular-nums"
                >
                  <option value="15000">₹15,000 / mo</option>
                  <option value="25000">₹25,000 / mo</option>
                  <option value="35000">₹35,000 / mo</option>
                  <option value="60000">₹60,000 / mo</option>
                </select>
              </div>

              {/* Search Action CTA */}
              <div className="col-span-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={handleSearchClick}
                  className="w-full min-h-[44px] bg-forest-800 hover:bg-forest-900 text-ivory-50 font-medium py-2 px-4 rounded-full flex items-center justify-center space-x-1.5 press-scale transition-[background-color,transform,box-shadow] duration-200 shadow-sm hover:shadow"
                >
                  <Search className="w-3.5 h-3.5 text-sand-300 shrink-0" />
                  <span className="text-[13px] whitespace-nowrap">
                    Search{activeInventoryCount > 0 ? ` (${activeInventoryCount})` : ''}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Quick Locality Hubs — >= 44px touch height, accessible contrast, clean fade mask on tiny phones */}
        <motion.div
          {...animProps(0.22)}
          className="mt-2 sm:mt-2.5 flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar mask-fade-x sm:[mask-image:none] py-0.5 pr-4 sm:pr-0 text-xs"
        >
          <span className="font-medium text-charcoal-500 shrink-0 mr-1">Popular hubs:</span>
          {[
            'DLF Phase 4, Gurugram',
            'Hauz Khas, Delhi',
            'Saket, Delhi',
            'Indiranagar, Bengaluru',
            'Bandra West, Mumbai',
          ].map(hub => (
            <button
              key={hub}
              type="button"
              onClick={() => setLocality(hub)}
              className="min-h-[40px] sm:min-h-[44px] inline-flex items-center shrink-0 bg-charcoal-900/[0.04] hover:bg-white text-charcoal-800 px-3 py-1 rounded-full border border-transparent hover:border-charcoal-900/[0.1] press-scale transition-[background-color,border-color,transform] duration-200 text-xs font-medium"
            >
              {hub.split(',')[0]}
            </button>
          ))}
        </motion.div>
      </div>

      {/* Interactive 3D Perspective Architectural Villa Art — Visible Above the Fold Across All Devices */}
      <ArchitecturalLandscape />
    </section>
  );
};
