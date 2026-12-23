import React, { useState, useMemo, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { PropertyCard } from '../property/PropertyCard';
import { PropertyFilters } from '../property/PropertyFilters';
import { FlatmateCard } from '../flatmate/FlatmateCard';
import {
  Users,
  UtensilsCrossed,
  Building2,
  RotateCcw,
  HeartHandshake,
  AlertCircle,
  Sparkles,
  PlusCircle,
  Home,
  Scale,
  X,
} from 'lucide-react';
import { FoodHabit, MealsOffered, RoomType } from '../../types';
import { ScrollReveal } from '../motion/MotionPrimitives';
import { AskAashvoAiPanel } from '../ai/AskAashvoAiPanel';

export const DiscoverySection: React.FC = () => {
  const {
    properties,
    flatmates,
    filters,
    activeTab,
    setActiveTab,
    setSelectedProperty,
    setSelectedFlatmate,
    resetFilters,
    openConnectModal,
    setIsListPropertyOpen,
    isLoadingData,
    dataLoadError,
    dataLoadFailures,
    retryDataLoad,
    comparedPropertyIds,
    clearCompareProperties,
    setIsCompareModalOpen,
  } = useApp();

  const shouldReduceMotion = useReducedMotion();

  // Local filter states for Family Stays & Flatmates
  const [selectedMealFilter, setSelectedMealFilter] = useState<MealsOffered | 'all'>('all');
  const [selectedFoodHabit, setSelectedFoodHabit] = useState<FoodHabit | 'all'>('all');
  const [flatmateRoomStatus, setFlatmateRoomStatus] = useState<'all' | 'has_room' | 'needs_room'>('all');

  // Filter properties logic (memoized to eliminate redundant renders)
  const filteredProperties = useMemo(() => {
    return properties.filter(prop => {
      if (prop.status !== 'active') return false;

      if (activeTab === 'family_stays') {
        if (prop.category !== 'family_stays' && !prop.familyLivesOnProperty) {
          return false;
        }
        if (selectedMealFilter !== 'all' && prop.mealsOffered !== selectedMealFilter) {
          return false;
        }
      } else if (activeTab === 'entire_flats') {
        if (prop.roomType !== 'entire_flat') {
          return false;
        }
      }

      if (filters.searchQuery) {
        const q = filters.searchQuery.toLowerCase();
        const match =
          prop.title.toLowerCase().includes(q) ||
          prop.locality.toLowerCase().includes(q) ||
          prop.city.toLowerCase().includes(q) ||
          prop.description.toLowerCase().includes(q) ||
          prop.amenities.some(a => a.toLowerCase().includes(q));
        if (!match) return false;
      }

      if (filters.locality && filters.locality !== 'All Localities') {
        const cleanLoc = filters.locality.split(',')[0].trim();
        if (!prop.locality.toLowerCase().includes(cleanLoc.toLowerCase())) {
          return false;
        }
      }

      if (activeTab !== 'family_stays' && activeTab !== 'entire_flats' && filters.roomType && filters.roomType !== 'all') {
        if (prop.roomType !== filters.roomType) return false;
      }

      if (filters.furnishing && filters.furnishing !== 'all' && prop.furnishing !== filters.furnishing) {
        return false;
      }

      if (filters.providerType && filters.providerType !== 'all' && prop.providerType !== filters.providerType) {
        return false;
      }

      if (prop.rent > filters.maxBudget) {
        return false;
      }

      return true;
    });
  }, [properties, activeTab, selectedMealFilter, filters]);

  // Filter flatmates logic (memoized to eliminate redundant renders)
  const filteredFlatmates = useMemo(() => {
    return flatmates.filter(mate => {
      if (filters.searchQuery) {
        const q = filters.searchQuery.toLowerCase();
        const match =
          mate.name.toLowerCase().includes(q) ||
          mate.occupation.toLowerCase().includes(q) ||
          mate.targetLocalities.some(l => l.toLowerCase().includes(q)) ||
          mate.bio.toLowerCase().includes(q);
        if (!match) return false;
      }

      if (selectedFoodHabit !== 'all' && mate.foodHabit !== selectedFoodHabit) {
        return false;
      }

      if (flatmateRoomStatus === 'has_room' && !mate.hasRoom) return false;
      if (flatmateRoomStatus === 'needs_room' && mate.hasRoom) return false;

      if (mate.budgetMax > filters.maxBudget) {
        return false;
      }

      return true;
    });
  }, [flatmates, filters, selectedFoodHabit, flatmateRoomStatus]);

  // Category counts (memoized in a single pass)
  const { familyStayCount, entireFlatCount } = useMemo(() => {
    let family = 0;
    let entire = 0;
    for (const p of properties) {
      if (p.status === 'active') {
        if (p.category === 'family_stays' || p.familyLivesOnProperty) family++;
        if (p.roomType === 'entire_flat') entire++;
      }
    }
    return { familyStayCount: family, entireFlatCount: entire };
  }, [properties]);

  const compareCount = comparedPropertyIds?.length || 0;

  // A load that is still running or that failed must never read as "0 results":
  // counts are shown only once the matching resource has actually loaded.
  const isFlatmatesTab = activeTab === 'flatmates';
  const flatmateCountKnown = !isLoadingData && !dataLoadFailures.flatmates;
  const propertyCountKnown = !isLoadingData && !dataLoadFailures.properties;
  const activeTabLoadFailed = isFlatmatesTab ? dataLoadFailures.flatmates : dataLoadFailures.properties;
  const activeTabHasResults = isFlatmatesTab ? filteredFlatmates.length > 0 : filteredProperties.length > 0;
  // The error state replaces the empty state whenever the active tab has nothing to show because its load failed.
  const showLoadErrorState = !isLoadingData && activeTabLoadFailed && !activeTabHasResults;
  // Partial success: the active tab still has results, so keep it usable and surface the failure as a notice.
  const showLoadErrorNotice = !isLoadingData && Boolean(dataLoadError) && !showLoadErrorState;

  // Retry swaps the error UI for the loading skeleton, which unmounts the Retry button.
  // Park focus on the results region first so keyboard and screen-reader users are not
  // thrown back to the top of the page (document.body) while the marketplace reloads.
  const resultsRegionRef = useRef<HTMLDivElement>(null);
  const handleRetryDataLoad = () => {
    const region = resultsRegionRef.current;
    if (region) {
      // Focusable only while it holds the parked focus: a permanent tabindex would also
      // pull focus onto the whole region on every mouse click inside the results.
      region.setAttribute('tabindex', '-1');
      region.focus({ preventScroll: true });
    }
    retryDataLoad();
  };
  const releaseResultsRegionFocus = (event: React.FocusEvent<HTMLDivElement>) => {
    const region = event.currentTarget;
    // Switching windows also blurs the region but leaves it as the document's active element;
    // keep it focusable then, so focus is still parked there when the user comes back.
    if (event.target === region && document.activeElement !== region) {
      region.removeAttribute('tabindex');
    }
  };

  return (
    <section id="discovery-section" className="py-14 sm:py-20 lg:py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-20">
      {/* Section Header & Apple Segmented Tab Switcher */}
      <ScrollReveal>
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-9 pb-6 border-b border-charcoal-900/[0.08] gap-5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700 block mb-2.5">
              {activeTab === 'flatmates' && 'Flatmates & Shared Rooms'}
              {activeTab === 'family_stays' && 'Family Stays • Home Meals'}
              {(activeTab === 'entire_flats' || activeTab === 'places') && 'Independent Flats'}
            </span>

            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-charcoal-900 tracking-[-0.025em]">
              {activeTab === 'flatmates' && 'Find compatible flatmates.'}
              {activeTab === 'family_stays' && 'Family stays with home meals.'}
              {(activeTab === 'entire_flats' || activeTab === 'places') && 'Independent flats & apartments.'}
            </h2>

            <p className="text-sm text-charcoal-600 mt-2 max-w-xl leading-relaxed">
              {activeTab === 'flatmates' &&
                'Connect directly with students and professionals seeking shared rooms or looking to team up.'}
              {activeTab === 'family_stays' &&
                'Private and shared rooms in resident family homes with verified hosts and home-cooked meal options.'}
              {(activeTab === 'entire_flats' || activeTab === 'places') &&
                'Independent 1BHK, 2BHK, and studio flats with itemized costs and zero broker markup.'}
            </p>
          </div>

          {/* Apple Segmented Control Switcher (Smooth sliding dark-forest pill backdrop) */}
          <div className="flex flex-wrap items-center bg-charcoal-900/[0.05] p-1 rounded-2xl sm:rounded-full gap-1 self-start lg:self-end">
            {(
              [
                {
                  id: 'flatmates' as const,
                  label: flatmateCountKnown ? `Flatmates (${flatmates.length})` : 'Flatmates',
                  icon: Users,
                },
                {
                  id: 'family_stays' as const,
                  label: propertyCountKnown ? `Family Stays (${familyStayCount})` : 'Family Stays',
                  icon: UtensilsCrossed,
                },
                {
                  id: 'entire_flats' as const,
                  label: propertyCountKnown ? `Entire Flats (${entireFlatCount})` : 'Entire Flats',
                  icon: Building2,
                },
              ]
            ).map((tab) => {
              const Icon = tab.icon;
              const isSelected =
                tab.id === 'entire_flats'
                  ? activeTab === 'entire_flats' || activeTab === 'places'
                  : activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative min-h-[40px] sm:min-h-[44px] flex items-center space-x-2 px-4 py-2 rounded-xl sm:rounded-full text-xs font-semibold transition-colors duration-200 z-10 whitespace-nowrap press-scale ${
                    isSelected
                      ? 'text-ivory-50'
                      : 'text-charcoal-700 hover:text-charcoal-900'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="discoveryTabHighlight"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 400, damping: 34 }
                      }
                      className="absolute inset-0 rounded-xl sm:rounded-full bg-forest-800 -z-10 shadow-2xs"
                    />
                  )}
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-sand-300' : 'text-forest-700'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </ScrollReveal>

      {/* Ask Aashvo AI Grounded Semantic Search & Policy Assistant */}
      <AskAashvoAiPanel
        properties={properties}
        activeTab={activeTab}
        maxRent={filters.maxBudget > 0 ? filters.maxBudget : undefined}
        mealsOffered={selectedMealFilter}
        roomType={
          filters.roomType === 'private_room' ||
          filters.roomType === 'shared_room' ||
          filters.roomType === 'entire_flat'
            ? (filters.roomType as RoomType)
            : 'all'
        }
        onSelectProperty={setSelectedProperty}
      />

      {/* Side-by-Side Comparison Floating Bar (Appears dynamically when 1+ properties shortlisted for compare) */}
      {compareCount > 0 && (
        <div className="mb-6 bg-forest-900 text-white rounded-2xl p-3.5 sm:p-4 border border-forest-700 shadow-lg flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5 text-xs sm:text-sm font-semibold">
            <Scale className="w-4 h-4 text-sand-300 shrink-0" />
            <span>{compareCount} listing{compareCount > 1 ? 's' : ''} selected for side-by-side comparison</span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setIsCompareModalOpen?.(true)}
              className="min-h-[44px] px-4 py-2 rounded-full bg-sand-300 hover:bg-sand-200 text-forest-950 font-bold text-xs press-scale transition-all"
            >
              Compare Now
            </button>
            <button
              type="button"
              onClick={() => clearCompareProperties?.()}
              aria-label="Clear compared listings"
              className="min-w-[44px] min-h-[44px] p-2 rounded-full bg-forest-800 hover:bg-forest-700 text-ivory-100 flex items-center justify-center press-scale transition-all"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Category-Specific Sub-filter bars */}
      {activeTab === 'family_stays' && (
        <div className="mb-6 bg-white rounded-2xl p-4 border border-charcoal-200/70 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-charcoal-700 flex items-center space-x-1.5 mr-2">
              <UtensilsCrossed className="w-3.5 h-3.5 text-forest-700" />
              <span>Meal Options:</span>
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Family Stays' },
                  { id: 'included', label: 'Meals Included in Rent' },
                  { id: 'optional_extra', label: 'Meals Extra (Optional)' },
                  { id: 'none', label: 'Self-Catering Only' },
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedMealFilter(opt.id)}
                  className={`min-h-[44px] text-xs px-3.5 py-2 rounded-xl font-medium transition-all press-scale ${
                    selectedMealFilter === opt.id
                      ? 'bg-forest-700 text-white shadow-sm'
                      : 'bg-ivory-100 text-charcoal-800 hover:bg-ivory-200 border border-charcoal-200/50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs text-charcoal-700 bg-sand-50 border border-sand-200 px-3 py-2 rounded-xl">
            <strong>Resident Family Rule:</strong> Only families living on premise are eligible.
          </div>
        </div>
      )}

      {activeTab === 'flatmates' && (
        <>
          {/* Aashvo Connect Swipe-Deck Feature Banner */}
          <ScrollReveal>
            <div className="mb-6 relative overflow-hidden bg-[#102219] rounded-[28px] p-6 sm:p-8 text-white shadow-apple flex flex-col md:flex-row md:items-center justify-between gap-5 border border-white/[0.08]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-sand-400/15 blur-3xl"
              />
              <div className="space-y-2 relative z-10">
                <div className="inline-flex items-center space-x-1.5 text-sand-300 text-[11px] font-semibold uppercase tracking-[0.14em]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Aashvo Connect</span>
                </div>
                <h3 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-white">
                  Swipe-Based Flatmate Discovery & Mutual Matching
                </h3>
                <p className="text-xs sm:text-sm text-ivory-200/85 max-w-xl leading-relaxed">
                  Compare 7-dimension compatibility (budget, location, lifestyle, food, sleep, move-in date, shared interests) and match before chatting. Direct profile inquiries remain available below.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openConnectModal()}
                className="relative z-10 min-h-[46px] px-6 py-3 rounded-full bg-sand-300 text-forest-950 font-semibold text-xs sm:text-sm hover:bg-sand-200 shadow-sm press-scale transition-[background-color,transform] duration-200 self-start md:self-center flex items-center space-x-2 flex-shrink-0"
              >
                <Sparkles className="w-4 h-4 text-forest-950" />
                <span>Launch Aashvo Connect</span>
              </button>
            </div>
          </ScrollReveal>

          <div className="mb-7 bg-white rounded-[20px] p-3.5 sm:p-4 border border-charcoal-900/[0.07] shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-charcoal-700 flex items-center space-x-1.5 mr-1">
                <HeartHandshake className="w-3.5 h-3.5 text-forest-700" />
                <span>Lifestyle Habits:</span>
              </span>
              <select
                aria-label="Filter by food habit"
                value={selectedFoodHabit}
                onChange={e => setSelectedFoodHabit(e.target.value as FoodHabit | 'all')}
                className="min-h-[44px] bg-ivory-100 text-xs font-medium text-charcoal-900 rounded-xl px-3.5 py-2 border border-charcoal-200 focus:outline-none focus:ring-2 focus:ring-forest-700 cursor-pointer"
              >
                <option value="all">Any Food Habits</option>
                <option value="Vegetarian">Strict Vegetarian</option>
                <option value="Non-Vegetarian">Non-Vegetarian</option>
                <option value="Eggetarian">Eggetarian</option>
                <option value="Vegan">Vegan</option>
              </select>

              <select
                aria-label="Filter by room availability status"
                value={flatmateRoomStatus}
                onChange={e => setFlatmateRoomStatus(e.target.value as 'all' | 'has_room' | 'needs_room')}
                className="min-h-[44px] bg-ivory-100 text-xs font-medium text-charcoal-900 rounded-xl px-3.5 py-2 border border-charcoal-200 focus:outline-none focus:ring-2 focus:ring-forest-700 cursor-pointer"
              >
                <option value="all">All Profiles</option>
                <option value="has_room">Has a Vacant Room to Share</option>
                <option value="needs_room">Seeking a Room / Team Up</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedFoodHabit('all');
                setFlatmateRoomStatus('all');
                resetFilters();
              }}
              className="min-h-[44px] text-xs font-medium text-charcoal-700 hover:text-forest-800 flex items-center space-x-1.5 px-3 py-2 rounded-xl hover:bg-ivory-100 press-scale"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Profile Filters</span>
            </button>
          </div>
        </>
      )}

      {/* Multi-dimensional Property Filter Bar for Family Stays & Entire Flats */}
      {(activeTab === 'family_stays' || activeTab === 'entire_flats' || activeTab === 'places') && <PropertyFilters />}

      {/* Partial-Load Notice — the active tab still has results, another part of the marketplace did not load */}
      {showLoadErrorNotice && (
        <div
          role="alert"
          className="mb-6 bg-rose-50 border border-rose-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-900"
        >
          <div className="flex items-start space-x-2.5">
            <AlertCircle aria-hidden="true" className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-semibold">Some results could not be loaded</strong>
              <span className="text-rose-800">{dataLoadError}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRetryDataLoad}
            className="min-h-[44px] px-5 py-2.5 bg-rose-900 text-white rounded-full font-semibold hover:bg-rose-800 transition-colors self-start sm:self-center shrink-0 press-scale flex items-center space-x-1.5"
          >
            <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Content Grid — Skeleton Shimmers instead of Spinners during Load (ux-feedback).
          The wrapper stays mounted across loading, error and results so it can hold focus through a Retry. */}
      <div
        ref={resultsRegionRef}
        role="region"
        aria-label={isFlatmatesTab ? 'Flatmate profiles' : 'Property listings'}
        onBlur={releaseResultsRegionFocus}
        className="rounded-3xl focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-700"
      >
        {isLoadingData ? (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            aria-label={isFlatmatesTab ? 'Loading flatmate profiles' : 'Loading verified listings'}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-4">
              {[1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  aria-hidden="true"
                  className="bg-white rounded-3xl p-5 border border-charcoal-200/60 shadow-xs space-y-4"
                >
                  <div className="aspect-[4/3] w-full rounded-2xl bg-ivory-300/80 animate-pulse" />
                  <div className="h-4 w-2/3 rounded bg-ivory-300/80 animate-pulse" />
                  <div className="h-3 w-full rounded bg-ivory-200 animate-pulse" />
                  <div className="flex justify-between items-center pt-3 border-t border-charcoal-100">
                    <div className="h-6 w-24 rounded bg-ivory-300/80 animate-pulse" />
                    <div className="w-11 h-11 rounded-full bg-ivory-300/80 animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-center text-xs text-charcoal-600 font-medium">
              {isFlatmatesTab ? 'Loading flatmate profiles...' : 'Loading verified inventory across India...'}
            </p>
          </div>
        ) : showLoadErrorState ? (
          /* Load-Failure State — shown instead of the empty state so an unreachable API never reads as "no results" */
          <div
            role="alert"
            className="bg-white rounded-3xl p-8 sm:p-12 text-center border border-rose-200 max-w-lg mx-auto shadow-card"
          >
            <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto mb-4">
              <AlertCircle aria-hidden="true" className="w-7 h-7" />
            </div>
            <h3 className="font-serif text-xl sm:text-2xl font-bold text-charcoal-900 mb-2">
              {isFlatmatesTab ? "We couldn't load flatmate profiles" : "We couldn't load listings"}
            </h3>
            <p className="text-xs sm:text-sm text-charcoal-600 mb-6 leading-relaxed max-w-md mx-auto">
              {dataLoadError ?? 'Check your connection or try again in a moment.'}
            </p>
            <button
              type="button"
              onClick={handleRetryDataLoad}
              className="min-h-[44px] bg-forest-700 hover:bg-forest-800 text-white px-6 py-2.5 rounded-full text-xs font-semibold shadow-sm press-scale transition-all inline-flex items-center space-x-1.5"
            >
              <RotateCcw aria-hidden="true" className="w-3.5 h-3.5 text-sand-300" />
              <span>Retry</span>
            </button>
          </div>
        ) : activeTab === 'flatmates' ? (
          filteredFlatmates.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {filteredFlatmates.map(flatmate => (
                <FlatmateCard
                  key={flatmate.id}
                  flatmate={flatmate}
                  onSelect={setSelectedFlatmate}
                />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-8 sm:p-12 text-center border border-charcoal-200/70 max-w-lg mx-auto shadow-card">
              <div className="w-14 h-14 rounded-2xl bg-forest-50 text-forest-800 flex items-center justify-center mx-auto mb-4">
                <Users className="w-7 h-7" />
              </div>
              <h3 className="font-serif text-xl sm:text-2xl font-bold text-charcoal-900 mb-2">
                {flatmates.length === 0
                  ? 'No flatmate profiles found'
                  : filters.locality && filters.locality !== 'All Localities'
                  ? `No flatmates in ${filters.locality} yet`
                  : 'No matching flatmates found'}
              </h3>
              <p className="text-xs sm:text-sm text-charcoal-600 mb-6 leading-relaxed max-w-md mx-auto">
                {flatmates.length === 0
                  ? 'Create your profile to be discovered by compatible flatmates, or compare lifestyle habits with Aashvo Connect.'
                  : filters.locality && filters.locality !== 'All Localities'
                  ? 'No flatmate profiles active in this exact area yet. Try expanding your search or launch Aashvo Connect.'
                  : "We couldn't find flatmate profiles matching your active filters. Try expanding your food preferences or resetting filters."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => openConnectModal()}
                  className="min-h-[44px] bg-forest-700 hover:bg-forest-800 text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-sm press-scale transition-all flex items-center space-x-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-sand-300" />
                  <span>Launch Aashvo Connect</span>
                </button>
                {(selectedFoodHabit !== 'all' || flatmateRoomStatus !== 'all' || (filters.locality && filters.locality !== 'All Localities')) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFoodHabit('all');
                      setFlatmateRoomStatus('all');
                      resetFilters();
                    }}
                    className="min-h-[44px] bg-ivory-200 hover:bg-ivory-300 text-charcoal-800 px-4 py-2.5 rounded-full text-xs font-semibold press-scale transition-all flex items-center space-x-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Filters</span>
                  </button>
                )}
              </div>
            </div>
          )
        ) : filteredProperties.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredProperties.map(property => (
              <PropertyCard
                key={property.id}
                property={property}
                onSelect={setSelectedProperty}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-8 sm:p-12 text-center border border-charcoal-200/70 max-w-lg mx-auto shadow-card">
            <div className="w-14 h-14 rounded-2xl bg-forest-50 text-forest-800 flex items-center justify-center mx-auto mb-4">
              <Home className="w-7 h-7" />
            </div>
            <h3 className="font-serif text-xl sm:text-2xl font-bold text-charcoal-900 mb-2">
              {properties.length === 0 || (filters.locality && filters.locality !== 'All Localities')
                ? 'No listings in this area yet'
                : 'No matching listings found'}
            </h3>
            <p className="text-xs sm:text-sm text-charcoal-600 mb-6 leading-relaxed max-w-md mx-auto">
              {properties.length === 0 || (filters.locality && filters.locality !== 'All Localities')
                ? 'Be the first to list your property with 100% zero brokerage and reach verified students and professionals.'
                : `We couldn't find any active ${activeTab === 'family_stays' ? 'Family Stays' : 'flats'} matching your exact budget or meal options. Try adjusting your filters or list a new property.`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsListPropertyOpen(true)}
                className="min-h-[44px] bg-forest-700 hover:bg-forest-800 text-white px-5 py-2.5 rounded-full text-xs font-semibold shadow-sm press-scale transition-all flex items-center space-x-1.5"
              >
                <PlusCircle className="w-3.5 h-3.5 text-sand-300" />
                <span>List Your Property (₹0 Fee)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedMealFilter('all');
                  resetFilters();
                }}
                className="min-h-[44px] bg-ivory-200 hover:bg-ivory-300 text-charcoal-800 px-4 py-2.5 rounded-full text-xs font-semibold press-scale transition-all flex items-center space-x-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset All Filters</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
