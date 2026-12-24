import React, { useState, useEffect, useId, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { POPULAR_LOCALITIES } from '../../data/seedData';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { formatINR } from '../../utils/formatters';
import { useDialog } from '../../hooks/useDialog';
import { ALL_LOCALITIES, BUDGET_NO_CAP } from '../../utils/appRoutes';

// The slider's top stop ("no ceiling") and the "all areas" value have one source: the
// address of a filtered view is written from the same values.
export { ALL_LOCALITIES, BUDGET_NO_CAP };

/** Shared look for every select in the discovery filters. */
const FILTER_FIELD_BASE =
  'w-full min-h-[44px] rounded-xl px-3.5 text-base sm:text-sm font-medium text-ink border cursor-pointer transition-colors duration-200 ease-apple';
export const FILTER_FIELD_CLASS = `${FILTER_FIELD_BASE} bg-canvas border-charcoal-900/10`;
/** A select whose value is not its default: forest border and a faint forest tint. */
const FILTER_FIELD_SELECTED_CLASS = `${FILTER_FIELD_BASE} bg-forest-50 border-forest-700`;
/** Pass `true` while the control narrows the results, so the choice stays visible. */
export const filterFieldClass = (selected: boolean): string =>
  selected ? FILTER_FIELD_SELECTED_CLASS : FILTER_FIELD_CLASS;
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
  /** How many results are showing, announced politely in the bar under the panel. */
  resultSummary?: string;
}

export const PropertyFilters: React.FC<PropertyFiltersProps> = ({
  showPropertyFields = true,
  showRoomType = false,
  searchPlaceholder = 'Search area, street or amenity',
  searchLabel = 'Search listings by keywords, amenities, or street',
  children,
  extraActiveCount = 0,
  onResetExtra,
  resultSummary = '',
}) => {
  const { filters, setFilters, resetFilters } = useApp();
  const [localSearch, setLocalSearch] = useState(filters.searchQuery);
  const uid = useId();

  // The text this field last applied itself. When that same text comes back through the
  // shared filters it is not an outside change, and copying it into the field would wipe
  // out a character typed in the meantime.
  const appliedByFieldRef = useRef(filters.searchQuery);

  // Synchronize local input if filters are reset or updated externally
  useEffect(() => {
    if (filters.searchQuery === appliedByFieldRef.current) return;
    appliedByFieldRef.current = filters.searchQuery;
    setLocalSearch(filters.searchQuery);
  }, [filters.searchQuery]);

  // Debounce search update to avoid re-rendering entire app tree on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      appliedByFieldRef.current = localSearch;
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
  const localitySelected = Boolean(filters.locality) && filters.locality !== ALL_LOCALITIES;
  const activeCount =
    extraActiveCount +
    (localitySelected ? 1 : 0) +
    (budgetCapped ? 1 : 0) +
    (showRoomType && filters.roomType !== 'all' ? 1 : 0) +
    (showPropertyFields && filters.providerType !== 'all' ? 1 : 0) +
    (showPropertyFields && filters.furnishing !== 'all' ? 1 : 0);

  // Where focus goes when Reset is used. Reset unmounts with the last active filter, and a
  // focused control that unmounts drops focus to the page. In the phone sheet it is handed to
  // "Show results". Otherwise it goes to the result line, which does nothing on a key press:
  // on a filter, the next arrow key or letter would change that filter straight after a reset.
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const showResultsRef = useRef<HTMLButtonElement>(null);
  const handleReset = () => {
    (sheetOpen ? showResultsRef.current : summaryRef.current)?.focus({ preventScroll: true });
    // Typed text that the debounce has not applied yet is cleared too, or it would be applied
    // just after the reset.
    setLocalSearch('');
    onResetExtra?.();
    resetFilters();
  };

  const resetButton = (
    <button
      type="button"
      onClick={handleReset}
      className="min-h-[44px] px-3 rounded-xl text-sm font-semibold text-charcoal-800 hover:bg-ivory-200 inline-flex items-center gap-1.5 press-scale"
    >
      <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
      <span>Reset Filters</span>
    </button>
  );
  const canReset = activeCount > 0 || localSearch.length > 0;

  return (
    <>
      {/* A raised white panel. No transform, filter or overflow clip here: any of them would
          become the containing block of the fixed bottom sheet below. */}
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
          {/* From md the fields share rows and grow to fill them, so a field that wraps onto a
            row of its own (the budget slider on tablets) spans that row instead of sitting in
            one narrow column beside empty space. */}
          <div className="grid grid-cols-1 gap-4 items-end md:flex md:flex-wrap md:[&>*]:flex-[1_1_180px]">
            <div>
              <label htmlFor={`${uid}-locality`} className={FILTER_LABEL_CLASS}>
                Locality / City
              </label>
              <select
                id={`${uid}-locality`}
                value={filters.locality}
                onChange={(e) => setFilters((prev) => ({ ...prev, locality: e.target.value }))}
                className={filterFieldClass(localitySelected)}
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
                  className={filterFieldClass(filters.roomType !== 'all')}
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
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, providerType: e.target.value }))
                  }
                  className={filterFieldClass(filters.providerType !== 'all')}
                >
                  <option value="all">All providers</option>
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
                  className={filterFieldClass(filters.furnishing !== 'all')}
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
                {/* The padding and border are always there, so capping the budget changes only
                  the colours and never moves the toolbar row or the results under it. */}
                <span
                  className={`shrink-0 whitespace-nowrap px-2 border font-serif text-sm font-semibold tabular-nums rounded-full transition-colors duration-200 ease-apple ${
                    budgetCapped
                      ? 'border-forest-700 bg-forest-50 text-forest-800'
                      : 'border-transparent text-ink'
                  }`}
                >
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
          {/* The sheet's own actions. Inline (from md) the Reset control lives in the results
            bar below, so the panel never grows when a filter is switched on. */}
          {sheetOpen && (
            <div className="mt-4 flex items-center justify-between gap-3 md:justify-end">
              {canReset && resetButton}
              <button
                ref={showResultsRef}
                type="button"
                onClick={() => setSheetOpen(false)}
                // Reset hands focus here while its Enter key may still be held down: a
                // repeated key press must not close the sheet.
                onKeyDown={(e) => {
                  if (e.repeat) e.preventDefault();
                }}
                className="md:hidden ml-auto min-h-[44px] px-6 rounded-full bg-forest-800 text-ivory-50 text-sm font-semibold press-scale"
              >
                Show results
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Results bar. Always mounted, so screen readers hear the count change, and one fixed
          line tall, so switching a filter on or off never moves the results under it. From md
          the filter count and Reset sit at its right end; the negative margin lets the 44px
          button overlap the gaps above and below instead of adding height. */}
      <div className="mb-4 px-1 min-h-[1.25rem] flex items-center justify-between gap-4">
        <p
          ref={summaryRef}
          tabIndex={-1}
          aria-live="polite"
          aria-atomic="true"
          className="text-footnote text-charcoal-500 tabular-nums rounded-sm"
        >
          {resultSummary}
        </p>
        {canReset && !sheetOpen && (
          <div className="hidden md:flex items-center gap-2 -my-3 shrink-0">
            {activeCount > 0 && (
              <span className="text-footnote text-charcoal-500 tabular-nums">
                {`${activeCount} ${activeCount === 1 ? 'filter' : 'filters'} active`}
              </span>
            )}
            {resetButton}
          </div>
        )}
      </div>
    </>
  );
};
