import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { AppProvider, useApp } from '../context/AppContext';
import { PropertyFilters } from '../components/property/PropertyFilters';
import { apiClient } from '../services/apiClient';

// No backend here: the provider runs without Supabase, and its marketplace load never
// settles, so nothing but the toolbar under test can change the screen.
vi.mock('../services/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/supabase')>();
  return { ...actual, isLiveBackendConfigured: false, supabase: null };
});

/** Shows the search text the results are filtered by; it trails the field by a short debounce. */
const AppliedSearchProbe = () => (
  <output data-testid="applied-search">{useApp().filters.searchQuery}</output>
);

const filtersTree = (props: ComponentProps<typeof PropertyFilters>) => (
  <AppProvider>
    <PropertyFilters {...props} />
    <AppliedSearchProbe />
  </AppProvider>
);

const renderFilters = (props: ComponentProps<typeof PropertyFilters> = {}) =>
  render(filtersTree(props));

/** The line that announces how many results are showing. */
const liveRegion = (container: HTMLElement) =>
  container.querySelector('[aria-live="polite"]') as HTMLElement;

/** The bar under the toolbar: the announced summary, then the filter count and Reset. */
const resultsBar = (container: HTMLElement) => liveRegion(container).parentElement as HTMLElement;

const localitySelect = () => screen.getByLabelText('Locality / City') as HTMLSelectElement;
const providerSelect = () => screen.getByLabelText('Provider Type') as HTMLSelectElement;
const RESET = { name: 'Reset Filters' };

describe('PropertyFilters results bar', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(apiClient, 'get').mockReturnValue(new Promise(() => {}));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('announces the result summary in one polite live region that stays mounted while it is empty', () => {
    const { container, rerender } = renderFilters();
    expect(container.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    const region = liveRegion(container);
    expect(region.textContent).toBe('');

    // The same node gets the text, which is what makes a screen reader announce the change.
    rerender(filtersTree({ resultSummary: '2 of 9 listings match your filters' }));
    expect(liveRegion(container)).toBe(region);
    expect(region.textContent).toBe('2 of 9 listings match your filters');

    rerender(filtersTree({ resultSummary: '' }));
    expect(region.isConnected).toBe(true);
    expect(liveRegion(container)).toBe(region);
    expect(region.textContent).toBe('');
  });

  it('shows no Reset button and no filter count while nothing is filtered or searched', () => {
    const { container } = renderFilters({ resultSummary: '9 listings' });

    // Nowhere on screen, so not in the results bar either.
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull();
    expect(screen.queryByText(/filters? active/i)).toBeNull();
    expect(resultsBar(container).textContent).toBe('9 listings');
  });

  it('counts one active filter in the singular and two in the plural, with one Reset beside the count', () => {
    const { container } = renderFilters();
    const bar = resultsBar(container);

    fireEvent.change(localitySelect(), { target: { value: localitySelect().options[1].value } });
    expect(within(bar).getByText('1 filter active')).toBeDefined();
    expect(within(bar).getAllByRole('button', RESET)).toHaveLength(1);

    fireEvent.change(providerSelect(), { target: { value: 'owner' } });
    expect(within(bar).getByText('2 filters active')).toBeDefined();
    expect(within(bar).queryByText('1 filter active')).toBeNull();
    expect(within(bar).getAllByRole('button', RESET)).toHaveLength(1);
  });

  it('offers Reset for a search alone, without claiming that a filter is active', () => {
    const { container } = renderFilters();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'balcony' } });

    expect(within(resultsBar(container)).getByRole('button', RESET)).toBeDefined();
    expect(screen.queryByText(/filters? active/i)).toBeNull();
  });

  it('clears the filters and the search field when Reset in the results bar is clicked', () => {
    vi.useFakeTimers();
    const onResetExtra = vi.fn();
    const { container } = renderFilters({ onResetExtra });
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    const appliedSearch = () => screen.getByTestId('applied-search').textContent;
    const letTheDebounceRun = () =>
      act(() => {
        vi.advanceTimersByTime(1000);
      });

    fireEvent.change(localitySelect(), { target: { value: localitySelect().options[1].value } });
    fireEvent.change(providerSelect(), { target: { value: 'owner' } });
    fireEvent.change(search, { target: { value: 'balcony' } });
    // The typed text is applied after a short debounce, as it has been by the time a person
    // has read the narrowed results and reaches for Reset.
    letTheDebounceRun();
    expect(appliedSearch()).toBe('balcony');

    fireEvent.click(within(resultsBar(container)).getByRole('button', RESET));

    expect(search.value).toBe('');
    expect(localitySelect().value).toBe('All Localities');
    expect(providerSelect().value).toBe('all');
    // Tab-specific filters live in the parent, which clears them through this callback.
    expect(onResetExtra).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/filters? active/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull();
    // The cleared search is what the results use, and no late debounce brings the text back.
    letTheDebounceRun();
    expect(appliedSearch()).toBe('');
    expect(search.value).toBe('');
  });

  it('clears text typed moments before Reset, which the debounce has not applied yet', () => {
    vi.useFakeTimers();
    const { container } = renderFilters();
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    const appliedSearch = () => screen.getByTestId('applied-search').textContent;

    // Typed, and Reset pressed straight away: the results are not narrowed by the text yet.
    fireEvent.change(search, { target: { value: 'balcony' } });
    expect(appliedSearch()).toBe('');

    fireEvent.click(within(resultsBar(container)).getByRole('button', RESET));

    expect(search.value).toBe('');
    // Nothing is left for the debounce to apply once it runs.
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(search.value).toBe('');
    expect(appliedSearch()).toBe('');
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull();
  });

  it('hands keyboard focus to the result line, not to a filter, when Reset in the results bar removes itself', () => {
    const { container } = renderFilters();
    fireEvent.change(providerSelect(), { target: { value: 'owner' } });
    const reset = within(resultsBar(container)).getByRole('button', RESET);
    reset.focus();
    expect(document.activeElement).toBe(reset);

    fireEvent.click(reset);

    // Reset is gone with the last active filter. Focus is not dropped to the page body, and
    // it is not on a filter either: there the next arrow key or letter would change that
    // filter straight after the reset.
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull();
    const line = liveRegion(container);
    expect(document.activeElement).toBe(line);
    expect(document.activeElement).not.toBe(document.body);
    // Focusable by script only: the line is not a stop in the tab order.
    expect(line.getAttribute('tabindex')).toBe('-1');
    expect(localitySelect().value).toBe('All Localities');
  });

  it('keeps a character typed just as the debounce applies the earlier text', () => {
    vi.useFakeTimers();
    renderFilters();
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    const appliedSearch = () => screen.getByTestId('applied-search').textContent;

    fireEvent.change(search, { target: { value: 's' } });
    // The debounce fires and, before the page has re-rendered with the applied text, the
    // next key arrives. The applied "s" coming back must not replace the "sa" in the field.
    act(() => {
      vi.advanceTimersByTime(200);
      fireEvent.change(search, { target: { value: 'sa' } });
    });
    expect(search.value).toBe('sa');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(search.value).toBe('sa');
    expect(appliedSearch()).toBe('sa');
  });

  it('still follows a search text set from outside the field', () => {
    vi.useFakeTimers();
    const SetSearchFromOutside = () => {
      const { setFilters } = useApp();
      return (
        <button
          type="button"
          onClick={() => setFilters((prev) => ({ ...prev, searchQuery: 'Hauz Khas' }))}
        >
          Probe: search from outside
        </button>
      );
    };
    render(
      <AppProvider>
        <PropertyFilters />
        <SetSearchFromOutside />
        <AppliedSearchProbe />
      </AppProvider>,
    );
    const search = screen.getByRole('searchbox') as HTMLInputElement;
    fireEvent.change(search, { target: { value: 'saket' } });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('applied-search').textContent).toBe('saket');

    fireEvent.click(screen.getByRole('button', { name: 'Probe: search from outside' }));

    expect(search.value).toBe('Hauz Khas');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(search.value).toBe('Hauz Khas');
    expect(screen.getByTestId('applied-search').textContent).toBe('Hauz Khas');
  });

  it('hands keyboard focus to "Show results" when Reset inside the phone sheet removes itself', () => {
    renderFilters();
    fireEvent.change(providerSelect(), { target: { value: 'owner' } });
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    const sheet = screen.getByRole('dialog', { name: 'Filters' });
    const reset = within(sheet).getByRole('button', RESET);
    reset.focus();

    fireEvent.click(reset);

    expect(within(sheet).queryByRole('button', { name: /reset/i })).toBeNull();
    // Still inside the open sheet, on the control that closes it.
    const showResults = within(sheet).getByRole('button', { name: 'Show results' });
    expect(document.activeElement).toBe(showResults);
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeDefined();
    // The Enter key that pressed Reset may still be held down: its repeats are ignored here,
    // while a fresh key press works as usual. (fireEvent returns false when the default
    // action was prevented.)
    expect(fireEvent.keyDown(showResults, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(showResults, { key: 'Enter' })).toBe(true);
  });

  it('offers "Show results" only in the open phone sheet, whose Reset replaces the one in the bar', () => {
    const { container } = renderFilters();
    const bar = resultsBar(container);
    fireEvent.change(providerSelect(), { target: { value: 'owner' } });
    expect(screen.queryByRole('button', { name: 'Show results' })).toBeNull();
    expect(within(bar).getAllByRole('button', RESET)).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));

    const sheet = screen.getByRole('dialog', { name: 'Filters' });
    expect(within(sheet).getByRole('button', { name: 'Show results' })).toBeDefined();
    expect(within(bar).queryByRole('button', { name: /reset/i })).toBeNull();
    // Exactly one Reset is on screen, and it is the sheet's own.
    expect(screen.getAllByRole('button', RESET)).toHaveLength(1);
    expect(within(sheet).getByRole('button', RESET)).toBeDefined();

    fireEvent.click(within(sheet).getByRole('button', { name: 'Show results' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show results' })).toBeNull();
    expect(within(bar).getAllByRole('button', RESET)).toHaveLength(1);
    expect(providerSelect().value).toBe('owner');
  });
});
