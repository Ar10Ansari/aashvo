import React, { useEffect, useState, useMemo, useRef, useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { PropertyCard } from '../property/PropertyCard';
import {
  PropertyFilters,
  BUDGET_NO_CAP,
  ALL_LOCALITIES,
  filterFieldClass,
  FILTER_LABEL_CLASS,
} from '../property/PropertyFilters';
import { FlatmateCard } from '../flatmate/FlatmateCard';
import {
  Users,
  UtensilsCrossed,
  Building2,
  RotateCcw,
  AlertCircle,
  Sparkles,
  PlusCircle,
  Home,
  Scale,
  X,
} from 'lucide-react';
import { Flatmate, FoodHabit, MealsOffered, Property, RoomType } from '../../types';
import { isOnListingsTab } from '../../utils/listingTabs';
import { AskAashvoAiPanel } from '../ai/AskAashvoAiPanel';
import { Magnetic, Reveal, Stagger, StaggerItem } from '../motion';

/** Seconds between neighbouring cards in a row (spec: 60ms). */
const CARD_STAGGER = 0.06;

/** The fields a search is matched against. `needle` is already trimmed and lower-cased. */
const listingMatchesSearch = (prop: Property, needle: string): boolean =>
  prop.title.toLowerCase().includes(needle) ||
  prop.locality.toLowerCase().includes(needle) ||
  prop.city.toLowerCase().includes(needle) ||
  prop.description.toLowerCase().includes(needle) ||
  prop.amenities.some((a) => a.toLowerCase().includes(needle));

const flatmateMatchesSearch = (mate: Flatmate, needle: string): boolean =>
  mate.name.toLowerCase().includes(needle) ||
  mate.occupation.toLowerCase().includes(needle) ||
  mate.targetLocalities.some((l) => l.toLowerCase().includes(needle)) ||
  mate.bio.toLowerCase().includes(needle);

/** "Sector 54 (Golf Course Rd), Gurugram" matches a listing or profile in "Sector 54". */
function matchesLocality(candidate: string, selected: string): boolean {
  const wanted = selected
    .split(',')[0]
    .replace(/\s*\(.*?\)/g, '')
    .trim();
  if (!wanted || !candidate.trim()) return false;
  // Whole words, and only the selected name inside the listing's: "Sector 5" is not
  // "Sector 54", and a listing in plain "DLF" is not offered for "DLF Phase 2".
  const words = (text: string) =>
    ` ${text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()} `;
  return words(candidate).includes(words(wanted));
}

/** Results shown before the assistant and the Connect banner: one full desktop row. */
const FIRST_ROW = 3;

const canMatchMedia = () => typeof window.matchMedia === 'function';

/** True while the results grid is two columns wide (see PROPERTY_GRID and FLATMATE_GRID). */
function useTwoColumnGrid(isFlatmatesGrid: boolean): boolean {
  const query = `(min-width: ${isFlatmatesGrid ? 640 : 768}px) and (max-width: 1023.98px)`;
  // Read once up front so a tablet's first paint already has the full rows.
  const [matches, setMatches] = useState(() => canMatchMedia() && window.matchMedia(query).matches);
  useEffect(() => {
    if (!canMatchMedia()) return;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

const PROPERTY_GRID = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6';
// Three columns at lg (not four) so a flatmate's name fits on its line.
const FLATMATE_GRID = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6';

const SKELETON_CARD =
  'bg-surface rounded-2xl overflow-hidden border border-charcoal-900/10 shadow-soft';
const BONE = 'rounded bg-ivory-200';

/** Mirrors PropertyCard: 4:3 photo, badge row, three text lines, price row with a pill. */
const PropertyCardSkeleton: React.FC = () => (
  <div className={SKELETON_CARD}>
    <div className="aspect-[4/3] w-full bg-ivory-200" />
    <div className="p-5">
      <div className="mb-3 flex gap-1">
        <div className="h-[22px] w-24 rounded-full bg-ivory-200" />
        <div className="h-[22px] w-36 rounded-full bg-ivory-200" />
      </div>
      <div className={`${BONE} h-3 w-1/2`} />
      <div className={`${BONE} h-5 w-3/4 mt-2.5`} />
      <div className={`${BONE} h-3 w-full mt-3`} />
      <div className={`${BONE} h-3 w-2/3 mt-2`} />
      <div className="mt-6 pt-4 border-t border-charcoal-900/10 flex items-end justify-between">
        <div className={`${BONE} h-8 w-28`} />
        <div className="h-11 w-24 rounded-full bg-ivory-200" />
      </div>
    </div>
  </div>
);

/** Mirrors FlatmateCard: tinted header (avatar, name, pill), body lines, chips, budget row. */
const FlatmateCardSkeleton: React.FC = () => (
  <div className={SKELETON_CARD}>
    <div className="p-5 pb-4 bg-ivory-100/70 border-b border-charcoal-900/10">
      <div className="flex items-start gap-3">
        <div className="w-14 h-14 rounded-2xl bg-ivory-200 shrink-0" />
        <div className="flex-1 pt-1">
          <div className={`${BONE} h-5 w-2/3`} />
          <div className={`${BONE} h-3 w-1/2 mt-2`} />
        </div>
      </div>
      <div className="mt-3 h-[22px] w-24 rounded-full bg-ivory-200" />
    </div>
    <div className="p-5">
      <div className={`${BONE} h-3 w-2/3`} />
      <div className={`${BONE} h-3 w-full mt-3`} />
      <div className={`${BONE} h-3 w-3/4 mt-2`} />
      <div className="mt-3.5 flex gap-1.5">
        <div className="h-[26px] w-24 rounded-full bg-ivory-200" />
        <div className="h-[26px] w-20 rounded-full bg-ivory-200" />
      </div>
      <div className="mt-6 pt-4 border-t border-charcoal-900/10 flex items-center justify-between">
        <div className={`${BONE} h-8 w-28`} />
        <div className="h-11 w-28 rounded-full bg-ivory-200" />
      </div>
    </div>
  </div>
);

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
  const [flatmateRoomStatus, setFlatmateRoomStatus] = useState<'all' | 'has_room' | 'needs_room'>(
    'all',
  );

  // Spaces around a search are not part of it: "Saket " finds Saket, as the headings that
  // quote the search already assume.
  const searchNeedle = filters.searchQuery.trim().toLowerCase();

  // Filter properties logic (memoized to eliminate redundant renders)
  const filteredProperties = useMemo(() => {
    return properties.filter((prop) => {
      if (!isOnListingsTab(prop, activeTab)) return false;

      if (
        activeTab === 'family_stays' &&
        selectedMealFilter !== 'all' &&
        prop.mealsOffered !== selectedMealFilter
      ) {
        return false;
      }

      if (searchNeedle && !listingMatchesSearch(prop, searchNeedle)) return false;

      if (filters.locality && filters.locality !== ALL_LOCALITIES) {
        if (!matchesLocality(prop.locality, filters.locality)) {
          return false;
        }
      }

      if (
        activeTab !== 'family_stays' &&
        activeTab !== 'entire_flats' &&
        filters.roomType &&
        filters.roomType !== 'all'
      ) {
        if (prop.roomType !== filters.roomType) return false;
      }

      if (
        filters.furnishing &&
        filters.furnishing !== 'all' &&
        prop.furnishing !== filters.furnishing
      ) {
        return false;
      }

      if (
        filters.providerType &&
        filters.providerType !== 'all' &&
        prop.providerType !== filters.providerType
      ) {
        return false;
      }

      // The slider's top stop is "no limit", so it never hides pricier listings.
      if (filters.maxBudget < BUDGET_NO_CAP && prop.rent > filters.maxBudget) {
        return false;
      }

      return true;
    });
  }, [properties, activeTab, selectedMealFilter, filters, searchNeedle]);

  // Filter flatmates logic (memoized to eliminate redundant renders)
  const filteredFlatmates = useMemo(() => {
    return flatmates.filter((mate) => {
      if (searchNeedle && !flatmateMatchesSearch(mate, searchNeedle)) return false;

      if (selectedFoodHabit !== 'all' && mate.foodHabit !== selectedFoodHabit) {
        return false;
      }

      if (flatmateRoomStatus === 'has_room' && !mate.hasRoom) return false;
      if (flatmateRoomStatus === 'needs_room' && mate.hasRoom) return false;

      // Locality applies to profiles too, so "No flatmates in {locality}" is true when shown.
      if (filters.locality && filters.locality !== ALL_LOCALITIES) {
        if (!mate.targetLocalities.some((l) => matchesLocality(l, filters.locality))) return false;
      }

      if (filters.maxBudget < BUDGET_NO_CAP && mate.budgetMax > filters.maxBudget) {
        return false;
      }

      return true;
    });
  }, [flatmates, filters, selectedFoodHabit, flatmateRoomStatus, searchNeedle]);

  // Category counts (memoized in a single pass)
  const { familyStayCount, entireFlatCount, activeListingCount } = useMemo(() => {
    let family = 0;
    let entire = 0;
    let active = 0;
    for (const p of properties) {
      if (isOnListingsTab(p, 'family_stays')) family++;
      if (isOnListingsTab(p, 'entire_flats')) entire++;
      if (isOnListingsTab(p, 'places')) active++;
    }
    return { familyStayCount: family, entireFlatCount: entire, activeListingCount: active };
  }, [properties]);

  const compareCount = comparedPropertyIds?.length || 0;

  // A load that is still running or that failed must never read as "0 results":
  // counts are shown only once the matching resource has actually loaded.
  const isFlatmatesTab = activeTab === 'flatmates';
  // Two columns hold two full rows; three cards there would leave the third alone on a row.
  const twoColumns = useTwoColumnGrid(isFlatmatesTab);
  const firstRow = twoColumns ? 4 : FIRST_ROW;
  // Each card reveals on its own when it enters view, offset by its column. A shared Stagger
  // would leave cards that mount later (tab switch, cleared filter) stuck in the hidden state.
  const cardDelay = (index: number) => (index % (twoColumns ? 2 : 3)) * CARD_STAGGER;
  const flatmateCountKnown = !isLoadingData && !dataLoadFailures.flatmates;
  const propertyCountKnown = !isLoadingData && !dataLoadFailures.properties;
  const activeTabLoadFailed = isFlatmatesTab
    ? dataLoadFailures.flatmates
    : dataLoadFailures.properties;
  const activeTabHasResults = isFlatmatesTab
    ? filteredFlatmates.length > 0
    : filteredProperties.length > 0;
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

  const showResults = !isLoadingData && !showLoadErrorState;
  // A count is shown only once its resource has loaded: a failed load never reads as "(0)".
  const tabs = [
    {
      id: 'flatmates' as const,
      label: 'Flatmates',
      count: flatmateCountKnown ? flatmates.length : null,
      icon: Users,
    },
    {
      id: 'family_stays' as const,
      label: 'Family Stays',
      count: propertyCountKnown ? familyStayCount : null,
      icon: UtensilsCrossed,
    },
    {
      id: 'entire_flats' as const,
      label: 'Entire Flats',
      count: propertyCountKnown ? entireFlatCount : null,
      icon: Building2,
    },
  ];
  const resetTabFilters = () => {
    setSelectedMealFilter('all');
    setSelectedFoodHabit('all');
    setFlatmateRoomStatus('all');
  };
  const hasLocality = Boolean(filters.locality) && filters.locality !== ALL_LOCALITIES;
  const fieldId = useId();
  const searchText = filters.searchQuery.trim();
  const isFamilyTab = activeTab === 'family_stays';
  const listingNoun = isFamilyTab
    ? 'family stays'
    : activeTab === 'entire_flats'
      ? 'flats'
      : 'listings';
  // The empty states blame the search only when the search by itself finds nothing on this
  // tab. If something does match the text and another filter hides it, the filter wording is
  // the true one.
  const searchFindsNothing =
    Boolean(searchNeedle) &&
    (isFlatmatesTab
      ? !flatmates.some((mate) => flatmateMatchesSearch(mate, searchNeedle))
      : !properties.some(
          (prop) => isOnListingsTab(prop, activeTab) && listingMatchesSearch(prop, searchNeedle),
        ));
  // The same test for the area: "nothing in this area yet" is said only when the area holds
  // nothing on this tab, not when a budget or another filter is what hides its listings.
  const localityFindsNothing =
    hasLocality &&
    (isFlatmatesTab
      ? !flatmates.some((mate) =>
          mate.targetLocalities.some((l) => matchesLocality(l, filters.locality)),
        )
      : !properties.some(
          (prop) =>
            isOnListingsTab(prop, activeTab) && matchesLocality(prop.locality, filters.locality),
        ));
  // What this tab holds before any filter. Zero means nothing is listed, which no filter
  // wording should be blamed for.
  const tabTotal = isFlatmatesTab
    ? flatmates.length
    : isFamilyTab
      ? familyStayCount
      : activeTab === 'entire_flats'
        ? entireFlatCount
        : activeListingCount;

  // One quiet line under the toolbar, from the same arrays the grid renders. Empty while
  // loading or after a failed load, so an unknown count never reads as a number.
  const resultLine = (() => {
    if (isLoadingData || activeTabLoadFailed) return '';
    const shown = isFlatmatesTab ? filteredFlatmates.length : filteredProperties.length;
    const total = tabTotal;
    if (total === 0) return '';
    const [one, many] = isFlatmatesTab
      ? ['flatmate', 'flatmates']
      : isFamilyTab
        ? ['family stay', 'family stays']
        : activeTab === 'entire_flats'
          ? ['entire flat', 'entire flats']
          : ['listing', 'listings'];
    if (shown === total) return `${total} ${total === 1 ? one : many}`;
    return `${shown} of ${total} ${total === 1 ? one : many} ${shown === 1 ? 'matches' : 'match'} your filters`;
  })();

  return (
    <section
      id="discovery-section"
      // Jumped to from the bar, the hero and the story: the section meets the bar's bottom edge
      // (h-16), so no strip of the section above shows under it.
      className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-28 lg:py-32 scroll-mt-16"
    >
      {/* Compact header: title, then tabs in one row, so listings start on the first screen */}
      <Stagger className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 lg:gap-8 mb-4 sm:mb-6">
        <StaggerItem className="min-w-0">
          <p className="eyebrow mb-2 sm:mb-3">
            {activeTab === 'flatmates' && 'Flatmates & shared rooms'}
            {activeTab === 'family_stays' && 'Family stays'}
            {activeTab === 'entire_flats' && 'Entire flats'}
            {activeTab === 'places' && 'All listings'}
          </p>
          <h2 className="font-serif text-title font-semibold text-ink">
            {activeTab === 'flatmates' && 'Find compatible flatmates.'}
            {activeTab === 'family_stays' && 'Family stays with home meals.'}
            {activeTab === 'entire_flats' && 'Independent flats & apartments.'}
            {activeTab === 'places' && 'Every listing, in one place.'}
          </h2>
          <p className="hidden sm:block mt-2 text-base text-charcoal-500 max-w-xl">
            {activeTab === 'flatmates' &&
              'Connect directly with students and professionals seeking shared rooms or looking to team up.'}
            {activeTab === 'family_stays' &&
              'Private and shared rooms in resident family homes with verified hosts and home-cooked meal options. Only families living on premise are eligible.'}
            {activeTab === 'entire_flats' &&
              'Independent 1BHK, 2BHK, and studio flats with itemized costs and zero broker markup.'}
            {activeTab === 'places' &&
              'Private rooms, shared rooms, family stays and entire flats together. Use Room Type to narrow them.'}
          </p>
        </StaggerItem>
        <StaggerItem className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-surface border border-charcoal-900/10 shadow-soft lg:shrink-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            // The all-listings view belongs to none of the three categories, so none is pressed.
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={isSelected}
                className={`relative z-10 min-h-[44px] px-2 sm:px-4 py-1.5 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-x-1.5 text-caption sm:text-footnote font-semibold whitespace-nowrap transition-colors duration-200 ${
                  isSelected
                    ? 'text-ivory-50'
                    : 'text-charcoal-800 hover:text-ink hover:bg-charcoal-900/5'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="discoveryTabHighlight"
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
                    }
                    className="absolute inset-0 rounded-xl bg-forest-800 -z-10"
                  />
                )}
                <Icon aria-hidden="true" className="hidden sm:block w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>{' '}
                {tab.count !== null && (
                  <span className="font-medium tabular-nums opacity-80">({tab.count})</span>
                )}
              </button>
            );
          })}
        </StaggerItem>
      </Stagger>
      {/* One toolbar for every tab: search always visible, fields behind "Filters" below md.
          Not wrapped in a reveal: a transformed ancestor would trap the fixed bottom sheet. */}
      <PropertyFilters
        showPropertyFields={!isFlatmatesTab}
        showRoomType={activeTab === 'places'}
        resultSummary={resultLine}
        searchPlaceholder={
          isFlatmatesTab ? 'Search name, work or area' : 'Search area, street or amenity'
        }
        searchLabel={isFlatmatesTab ? 'Search flatmate profiles by name, work or area' : undefined}
        extraActiveCount={
          isFlatmatesTab
            ? (selectedFoodHabit !== 'all' ? 1 : 0) + (flatmateRoomStatus !== 'all' ? 1 : 0)
            : activeTab === 'family_stays' && selectedMealFilter !== 'all'
              ? 1
              : 0
        }
        onResetExtra={resetTabFilters}
      >
        {activeTab === 'family_stays' && (
          <div>
            <label htmlFor={`${fieldId}-meals`} className={FILTER_LABEL_CLASS}>
              Meal options
            </label>
            <select
              id={`${fieldId}-meals`}
              value={selectedMealFilter}
              onChange={(e) => setSelectedMealFilter(e.target.value as MealsOffered | 'all')}
              className={filterFieldClass(selectedMealFilter !== 'all')}
            >
              <option value="all">All Family Stays</option>
              <option value="included">Meals Included in Rent</option>
              <option value="optional_extra">Meals Extra (Optional)</option>
              <option value="none">Self-Catering Only</option>
            </select>
          </div>
        )}
        {isFlatmatesTab && (
          <div>
            <label htmlFor={`${fieldId}-food`} className={FILTER_LABEL_CLASS}>
              Food habit
            </label>
            <select
              id={`${fieldId}-food`}
              value={selectedFoodHabit}
              onChange={(e) => setSelectedFoodHabit(e.target.value as FoodHabit | 'all')}
              className={filterFieldClass(selectedFoodHabit !== 'all')}
            >
              <option value="all">Any Food Habits</option>
              <option value="Vegetarian">Strict Vegetarian</option>
              <option value="Non-Vegetarian">Non-Vegetarian</option>
              <option value="Eggetarian">Eggetarian</option>
              <option value="Vegan">Vegan</option>
            </select>
          </div>
        )}
        {isFlatmatesTab && (
          <div>
            <label htmlFor={`${fieldId}-room`} className={FILTER_LABEL_CLASS}>
              Room availability
            </label>
            <select
              id={`${fieldId}-room`}
              value={flatmateRoomStatus}
              onChange={(e) =>
                setFlatmateRoomStatus(e.target.value as 'all' | 'has_room' | 'needs_room')
              }
              className={filterFieldClass(flatmateRoomStatus !== 'all')}
            >
              <option value="all">All Profiles</option>
              <option value="has_room">Has a Vacant Room to Share</option>
              <option value="needs_room">Seeking a Room / Team Up</option>
            </select>
          </div>
        )}
      </PropertyFilters>

      {/* Partial-Load Notice — the active tab still has results, another part of the marketplace did not load */}
      {showLoadErrorNotice && (
        <div
          role="alert"
          className="mb-6 bg-danger/5 border border-danger/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-ink"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle aria-hidden="true" className="w-4 h-4 text-danger shrink-0 mt-0.5" />
            <div>
              <strong className="block font-semibold">Some results could not be loaded</strong>
              <span className="text-charcoal-800">{dataLoadError}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRetryDataLoad}
            className="min-h-[44px] px-5 bg-ink text-ivory-50 rounded-full text-footnote font-semibold self-start sm:self-center shrink-0 press-scale flex items-center gap-1.5"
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
        className="rounded-2xl"
      >
        {isLoadingData ? (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            aria-label={isFlatmatesTab ? 'Loading flatmate profiles' : 'Loading listings'}
          >
            {/* Same grid and card anatomy as the loaded tab, so nothing moves when data arrives */}
            <div
              aria-hidden="true"
              className={`${isFlatmatesTab ? FLATMATE_GRID : PROPERTY_GRID} motion-safe:animate-pulse`}
            >
              {Array.from({ length: firstRow }, (_, slot) =>
                isFlatmatesTab ? (
                  <FlatmateCardSkeleton key={slot} />
                ) : (
                  <PropertyCardSkeleton key={slot} />
                ),
              )}
            </div>
            <p className="mt-4 text-center text-caption text-charcoal-500">
              {isFlatmatesTab ? 'Loading flatmate profiles...' : 'Loading listings...'}
            </p>
          </div>
        ) : showLoadErrorState ? (
          /* Load-Failure State — shown instead of the empty state so an unreachable API never reads as "no results" */
          <div
            role="alert"
            className="bg-surface rounded-3xl p-8 sm:p-12 text-center border border-danger/20 max-w-lg mx-auto shadow-soft"
          >
            <div className="w-14 h-14 rounded-2xl bg-danger/5 text-danger flex items-center justify-center mx-auto mb-4">
              <AlertCircle aria-hidden="true" className="w-7 h-7" />
            </div>
            <h3 className="font-serif text-2xl font-semibold text-ink mb-2 break-words">
              {isFlatmatesTab ? "We couldn't load flatmate profiles" : "We couldn't load listings"}
            </h3>
            <p className="text-sm text-charcoal-500 mb-6 leading-relaxed max-w-md mx-auto">
              {dataLoadError ?? 'Check your connection or try again in a moment.'}
            </p>
            <button
              type="button"
              onClick={handleRetryDataLoad}
              className="min-h-[44px] bg-forest-800 hover:bg-forest-900 text-ivory-50 px-6 py-2.5 rounded-full text-footnote font-semibold press-scale inline-flex items-center gap-1.5"
            >
              <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : activeTab === 'flatmates' ? (
          filteredFlatmates.length > 0 ? (
            <div className={FLATMATE_GRID}>
              {filteredFlatmates.slice(0, firstRow).map((flatmate, index) => (
                <Reveal key={flatmate.id} className="h-full" delay={cardDelay(index)}>
                  <FlatmateCard flatmate={flatmate} onSelect={setSelectedFlatmate} />
                </Reveal>
              ))}
            </div>
          ) : (
            <div className="bg-surface rounded-3xl p-8 sm:p-12 text-center border border-charcoal-900/10 max-w-lg mx-auto shadow-soft">
              <div className="w-14 h-14 rounded-2xl bg-forest-50 text-forest-800 flex items-center justify-center mx-auto mb-4">
                <Users className="w-7 h-7" />
              </div>
              <h3 className="font-serif text-2xl font-semibold text-ink mb-2 break-words">
                {flatmates.length === 0
                  ? 'No flatmate profiles found'
                  : searchFindsNothing
                    ? `No flatmates match "${searchText}"`
                    : localityFindsNothing
                      ? `No flatmates in ${filters.locality} yet`
                      : 'No matching flatmates found'}
              </h3>
              <p className="text-sm text-charcoal-500 mb-6 leading-relaxed max-w-md mx-auto">
                {flatmates.length === 0
                  ? 'Create your profile to be discovered by compatible flatmates, or compare lifestyle habits with Aashvo Connect.'
                  : searchFindsNothing
                    ? 'Try a different name, work or area, or reset your filters.'
                    : localityFindsNothing
                      ? 'No flatmate profiles active in this exact area yet. Try expanding your search or launch Aashvo Connect.'
                      : "We couldn't find flatmate profiles matching your active filters. Try expanding your food preferences or resetting filters."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => openConnectModal()}
                  className="min-h-[44px] bg-forest-800 hover:bg-forest-900 text-ivory-50 px-5 py-2.5 rounded-full text-footnote font-semibold press-scale flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Launch Aashvo Connect</span>
                </button>
                {/* Profiles exist, so a filter (search, budget, locality or habits) is hiding them */}
                {flatmates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      resetTabFilters();
                      resetFilters();
                    }}
                    className="min-h-[44px] bg-ivory-200 hover:bg-ivory-300 text-charcoal-800 px-4 py-2.5 rounded-full text-footnote font-semibold press-scale flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Filters</span>
                  </button>
                )}
              </div>
            </div>
          )
        ) : filteredProperties.length > 0 ? (
          <div className={PROPERTY_GRID}>
            {filteredProperties.slice(0, firstRow).map((property, index) => (
              <Reveal key={property.id} className="h-full" delay={cardDelay(index)}>
                <PropertyCard property={property} onSelect={setSelectedProperty} />
              </Reveal>
            ))}
          </div>
        ) : (
          <div className="bg-surface rounded-3xl p-8 sm:p-12 text-center border border-charcoal-900/10 max-w-lg mx-auto shadow-soft">
            <div className="w-14 h-14 rounded-2xl bg-forest-50 text-forest-800 flex items-center justify-center mx-auto mb-4">
              <Home className="w-7 h-7" />
            </div>
            <h3 className="font-serif text-2xl font-semibold text-ink mb-2 break-words">
              {tabTotal === 0
                ? `No ${listingNoun} available yet`
                : searchFindsNothing
                  ? `No ${listingNoun} match "${searchText}"`
                  : localityFindsNothing
                    ? `No ${listingNoun} in this area yet`
                    : `No matching ${listingNoun} found`}
            </h3>
            <p className="text-sm text-charcoal-500 mb-6 leading-relaxed max-w-md mx-auto">
              {tabTotal === 0 || (localityFindsNothing && !searchFindsNothing)
                ? 'Be the first to list your property with 100% zero brokerage and reach verified students and professionals.'
                : searchFindsNothing
                  ? 'Try a different area, street or amenity, or reset your filters.'
                  : `We couldn't find any active ${listingNoun} matching your budget and filters. Try adjusting your filters or list a new property.`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setIsListPropertyOpen(true)}
                className="min-h-[44px] bg-forest-800 hover:bg-forest-900 text-ivory-50 px-5 py-2.5 rounded-full text-footnote font-semibold press-scale flex items-center gap-1.5"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>List Your Property (₹0 Fee)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedMealFilter('all');
                  resetFilters();
                }}
                className="min-h-[44px] bg-ivory-200 hover:bg-ivory-300 text-charcoal-800 px-4 py-2.5 rounded-full text-footnote font-semibold press-scale flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset All Filters</span>
              </button>
            </div>
          </div>
        )}

        {/* Below the first row of results: the assistant and, for flatmates, Aashvo Connect */}
        <div className={`my-8 grid gap-6 ${isFlatmatesTab ? 'lg:grid-cols-2' : ''}`}>
          <Reveal className="h-full">
            <AskAashvoAiPanel
              properties={properties}
              activeTab={activeTab}
              maxRent={
                filters.maxBudget > 0 && filters.maxBudget < BUDGET_NO_CAP
                  ? filters.maxBudget
                  : undefined
              }
              // The meal filter is only offered on Family Stays, and the grid ignores it
              // elsewhere, so a value left over from there must not steer answers either.
              mealsOffered={isFamilyTab ? selectedMealFilter : 'all'}
              // Room Type is only offered (and resettable) on the places tab, so a value
              // left over from there must not steer answers on the other tabs.
              roomType={
                activeTab === 'places' &&
                (filters.roomType === 'private_room' ||
                  filters.roomType === 'shared_room' ||
                  filters.roomType === 'entire_flat')
                  ? (filters.roomType as RoomType)
                  : 'all'
              }
              onSelectProperty={setSelectedProperty}
            />
          </Reveal>
          {isFlatmatesTab && (
            <Reveal className="h-full" delay={CARD_STAGGER}>
              <div className="on-dark relative isolate h-full overflow-hidden rounded-3xl bg-forest-900 bg-scene-light text-ivory-50 p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-lift">
                {/* Decorative orbit rings, lit by the scene's radial light */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-20 -top-20 -z-10 h-72 w-72 rounded-full border border-ivory-50/10"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-6 -top-6 -z-10 h-44 w-44 rounded-full border border-sand-300/20"
                />
                <div>
                  <p className="eyebrow">Aashvo Connect</p>
                  <h3 className="mt-3 font-serif text-2xl sm:text-[1.75rem] sm:leading-tight font-semibold text-ivory-50 max-w-md">
                    Swipe-Based Flatmate Discovery & Mutual Matching
                  </h3>
                  <p className="mt-2 text-sm text-ivory-200 leading-relaxed">
                    Compare 7-dimension compatibility (budget, location, lifestyle, food, sleep,
                    move-in date, shared interests) and match before chatting. Direct profile
                    inquiries remain available below.
                  </p>
                </div>
                <Magnetic className="self-start">
                  <button
                    type="button"
                    onClick={() => openConnectModal()}
                    className="min-h-[48px] px-6 rounded-full bg-sand-300 text-forest-950 text-sm font-semibold hover:bg-sand-200 transition-colors duration-200 press-scale inline-flex items-center gap-2 shadow-soft"
                  >
                    <Sparkles aria-hidden="true" className="w-4 h-4" />
                    <span>Launch Aashvo Connect</span>
                  </button>
                </Magnetic>
              </div>
            </Reveal>
          )}
        </div>
        {showResults && isFlatmatesTab && filteredFlatmates.length > firstRow && (
          <div className={FLATMATE_GRID}>
            {filteredFlatmates.slice(firstRow).map((flatmate, index) => (
              <Reveal key={flatmate.id} className="h-full" delay={cardDelay(index)}>
                <FlatmateCard flatmate={flatmate} onSelect={setSelectedFlatmate} />
              </Reveal>
            ))}
          </div>
        )}
        {showResults && !isFlatmatesTab && filteredProperties.length > firstRow && (
          <div className={PROPERTY_GRID}>
            {filteredProperties.slice(firstRow).map((property, index) => (
              <Reveal key={property.id} className="h-full" delay={cardDelay(index)}>
                <PropertyCard property={property} onSelect={setSelectedProperty} />
              </Reveal>
            ))}
          </div>
        )}
      </div>
      {/* Compare bar: fixed above the mobile dock, so selecting a listing never moves the grid */}
      {compareCount > 0 && (
        <Reveal
          className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-6 z-30 mx-auto max-w-xl"
          y={16}
          duration={0.4}
        >
          <div
            role="group"
            aria-label="Listing comparison"
            className="on-dark glass-dark border border-ivory-50/10 text-ivory-50 rounded-2xl p-2 pl-4 shadow-lift flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-sm font-semibold min-w-0">
              <Scale aria-hidden="true" className="w-4 h-4 shrink-0" />
              <span>
                {compareCount} listing{compareCount > 1 ? 's' : ''} selected
                <span className="hidden sm:inline"> for side-by-side comparison</span>
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsCompareModalOpen?.(true)}
                className="min-h-[44px] px-4 rounded-full bg-ivory-50 text-forest-900 hover:bg-ivory-200 text-footnote font-semibold press-scale"
              >
                Compare Now
              </button>
              <button
                type="button"
                onClick={() => clearCompareProperties?.()}
                aria-label="Clear compared listings"
                className="w-11 h-11 rounded-full hover:bg-forest-800 text-ivory-50 flex items-center justify-center press-scale"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>
          </div>
        </Reveal>
      )}
    </section>
  );
};
