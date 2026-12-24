import React, { useState, useEffect, useId, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { POPULAR_LOCALITIES } from '../../data/seedData';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { formatINR } from '../../utils/formatters';
import { useDialog } from '../../hooks/useDialog';

/** The slider's top stop means "no ceiling": listings above it are still shown. */
export const BUDGET_NO_CAP = 60000;
export const ALL_LOCALITIES = 'All Localities';

/** Shared look for every select in the discovery filters. */
export const FILTER_FIELD_CLASS =
  'w-full min-h-[44px] bg-canvas rounded-xl px-3.5 text-base sm:text-sm font-medium text-ink border border-charcoal-900/10 cursor-pointer';
export const FILTER_LABEL_CLASS =
  'block text-caption font-semibold uppercase tracking-[0.1em] text-charcoal-500 mb-1.5';

/** From `md` the fields sit inside the toolbar panel, under a hairline. */
const INLINE_FIELDS = 'md:mt-4 md:pt-4 md:border-t md:border-charcoal-900/10';

interface PropertyFiltersProps {
  /** Property-only fields (provider, furnishing) are hidden for flatmate profiles. */
  showPropertyFields?: boolean;
  /** Room type only narrows the mixed "places" view, so it is offered only there. */
  showRoomType?: boolean;
  searchPlaceholder?: string;
  /** Accessible name of the search field. */
  searchLabel?: string;
  /** Tab-specific controls, rendered with the shared fields. */
  children?: React.ReactNode;
  /** How many tab-specific filters are active, for the button badge. */
  extraActiveCount?: number;
  /** Clears tab-specific filters together with the shared ones. */
  onResetExtra?: () => void;
}

export const PropertyFilters: React.FC<PropertyFiltersProps> = ({
  showPropertyFields = true,
  showRoomType = false,
  searchPlaceholder = 'Search area, street or amenity',
  searchLabel = 'Search listings by keywords, amenities, or street',
  children,
  extraActiveCount = 0,
  onResetExtra,
}) => {
  const { filters, setFilters, resetFilters } = useApp();
  const [localSearch, setLocalSearch] = useState(filters.searchQuery);
  const uid = useId();

  // Synchronize local input if filters are reset or updated externally
  useEffect(() => {
    setLocalSearch(filters.searchQuery);
  }, [filters.searchQuery]);

  // Debounce search update to avoid re-rendering entire app tree on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) =>
        prev.searchQuery === localSearch ? prev : { ...prev, searchQuery: localSearch },
      );
    }, 200);
    return () => clearTimeout(timer);
  }, [localSearch, setFilters]);

  // Below `md` the fields live in a bottom sheet behind the Filters button, so results stay on screen.
  const [sheetOpen, setSheetOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  useDialog(panelRef, { open: sheetOpen, onClose: () => setSheetOpen(false) });
  useEffect(() => {
    if (!sheetOpen || typeof window.matchMedia !== 'function') return;
    const desktop = window.matchMedia('(min-width: 768px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setSheetOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [sheetOpen]);

  const budgetCapped = filters.maxBudget < BUDGET_NO_CAP;
  const activeCount =
    extraActiveCount +
    (filters.locality && filters.locality !== ALL_LOCALITIES ? 1 : 0) +
    (budgetCapped ? 1 : 0) +
    (showRoomType && filters.roomType !== 'all' ? 1 : 0) +
    (showPropertyFields && filters.providerType !== 'all' ? 1 : 0) +
    (showPropertyFields && filters.furnishing !== 'all' ? 1 : 0);

  const handleReset = () => {
    onResetExtra?.();
    resetFilters();
  };

  return (
    // A raised white panel. No transform, filter or overflow clip here: any of them would
    // become the containing block of the fixed bottom sheet below.
    <div className="mb-4 md:mb-6 rounded-2xl md:rounded-3xl border border-charcoal-900/10 bg-surface p-2 md:p-5 shadow-card">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <label htmlFor={`${uid}-search`} className="sr-only">
            {searchLabel}
          </label>
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-charcoal-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            id={`${uid}-search`}
            type="search"
            enterKeyHint="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full min-h-[44px] md:min-h-[48px] pl-11 pr-4 bg-canvas rounded-xl border border-charcoal-900/10 text-base sm:text-sm text-ink transition-colors duration-200 hover:border-forest-700/30"
          />
        </div>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-haspopup="dialog"
          className="md:hidden min-h-[44px] px-4 rounded-xl bg-canvas border border-charcoal-900/10 text-sm font-semibold text-ink inline-flex items-center gap-2 press-scale shrink-0"
        >
          <SlidersHorizontal aria-hidden="true" className="w-4 h-4" />
          <span>Filters</span>
          {activeCount > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-forest-800 text-ivory-50 text-caption tabular-nums flex items-center justify-center">
              {activeCount}
              <span className="sr-only"> active</span>
            </span>
          )}
        </button>
      </div>
      {sheetOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSheetOpen(false)}
          className="fixed inset-0 z-50 bg-scrim md:hidden"
        />
      )}

      {/* One set of fields: inline from `md`, a bottom sheet below it. */}
      <div
        ref={panelRef}
        role={sheetOpen ? 'dialog' : undefined}
        aria-modal={sheetOpen ? true : undefined}
        aria-labelledby={sheetOpen ? `${uid}-sheet-title` : undefined}
        className={
          sheetOpen
            ? `fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-surface p-5 pb-safe shadow-apple md:static md:z-auto md:max-h-none md:overflow-visible md:rounded-none md:bg-transparent md:p-0 md:shadow-none ${INLINE_FIELDS}`
            : `hidden md:block ${INLINE_FIELDS}`
        }
      >
        {sheetOpen && (
          <div
            aria-hidden="true"
            className="mx-auto mb-3 h-1 w-10 rounded-full bg-charcoal-900/15 md:hidden"
          />
        )}
        {sheetOpen && (
          <div className="flex items-center justify-between mb-4 md:hidden">
            <h3 id={`${uid}-sheet-title`} className="font-serif text-xl font-semibold text-ink">
              Filters
            </h3>
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              aria-label="Close filters"
              className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-charcoal-800 hover:bg-ivory-200"
            >
              <X aria-hidden="true" className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4 items-end">
          <div>
            <label htmlFor={`${uid}-locality`} className={FILTER_LABEL_CLASS}>
              Locality / City
            </label>
            <select
              id={`${uid}-locality`}
              value={filters.locality}
              onChange={(e) => setFilters((prev) => ({ ...prev, locality: e.target.value }))}
              className={FILTER_FIELD_CLASS}
            >
              {POPULAR_LOCALITIES.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          {showRoomType && (
            <div>
              <label htmlFor={`${uid}-room`} className={FILTER_LABEL_CLASS}>
                Room Type
              </label>
              <select
                id={`${uid}-room`}
                value={filters.roomType}
                onChange={(e) => setFilters((prev) => ({ ...prev, roomType: e.target.value }))}
                className={FILTER_FIELD_CLASS}
              >
                <option value="all">All Room Types</option>
                <option value="private_room">Private Room</option>
                <option value="shared_room">Shared Room</option>
                <option value="entire_flat">Entire Flat</option>
              </select>
            </div>
          )}
          {showPropertyFields && (
            <div>
              <label htmlFor={`${uid}-provider`} className={FILTER_LABEL_CLASS}>
                Provider Type
              </label>
              <select
                id={`${uid}-provider`}
                value={filters.providerType}
                onChange={(e) => setFilters((prev) => ({ ...prev, providerType: e.target.value }))}
                className={FILTER_FIELD_CLASS}
              >
                <option value="all">All Verified Providers</option>
                <option value="owner">Direct Owner Only (₹0 Brokerage)</option>
                <option value="tenant_flatmate">Current Flatmates</option>
                <option value="verified_manager">Verified Property Managers</option>
              </select>
            </div>
          )}

          {showPropertyFields && (
            <div>
              <label htmlFor={`${uid}-furnishing`} className={FILTER_LABEL_CLASS}>
                Furnishing
              </label>
              <select
                id={`${uid}-furnishing`}
                value={filters.furnishing}
                onChange={(e) => setFilters((prev) => ({ ...prev, furnishing: e.target.value }))}
                className={FILTER_FIELD_CLASS}
              >
                <option value="all">Any Furnishing</option>
                <option value="fully_furnished">Fully Furnished</option>
                <option value="semi_furnished">Semi Furnished</option>
                <option value="unfurnished">Unfurnished</option>
              </select>
            </div>
          )}

          {children}
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label
                htmlFor={`${uid}-budget`}
                className="text-caption font-semibold uppercase tracking-[0.1em] text-charcoal-500"
              >
                Budget ceiling
              </label>
              <span className="font-serif text-sm font-semibold text-ink tabular-nums">
                {budgetCapped ? `${formatINR(filters.maxBudget)} / mo` : 'No limit'}
              </span>
            </div>
            <input
              id={`${uid}-budget`}
              type="range"
              min="10000"
              max={BUDGET_NO_CAP}
              step="1000"
              value={Math.min(filters.maxBudget, BUDGET_NO_CAP)}
              aria-valuetext={
                budgetCapped ? `Up to ${formatINR(filters.maxBudget)} a month` : 'No limit'
              }
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, maxBudget: Number(e.target.value) }))
              }
              // 44px touch target. Block display and the negative margins keep the track and
              // the rows around it exactly where the 24px-high slider had them.
              className="block w-full accent-forest-700 cursor-pointer h-11 -mt-2.5 -mb-[5px]"
            />
            <div className="flex justify-between text-caption text-charcoal-500 tabular-nums">
              <span>₹10,000</span>
              <span>No limit</span>
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 md:justify-end">
          {(activeCount > 0 || localSearch.length > 0) && (
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[44px] px-3 rounded-xl text-sm font-semibold text-charcoal-800 hover:bg-ivory-200 inline-flex items-center gap-1.5 press-scale"
            >
              <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
          {sheetOpen && (
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="md:hidden ml-auto min-h-[44px] px-6 rounded-full bg-forest-800 text-ivory-50 text-sm font-semibold press-scale"
            >
              Show results
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
