import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Hero } from '../components/hero/Hero';
import { AppProvider, useApp } from '../context/AppContext';
import { apiClient, ApiError } from '../services/apiClient';
import {
  fetchFlatmatesFromSupabase,
  fetchPropertiesFromSupabase,
} from '../services/marketplaceService';
import { SEED_FLATMATES, SEED_PROPERTIES } from '../data/seedData';
import type { Flatmate, Property } from '../types';

// Same route to chosen data as discoveryResultLine.test.tsx: the REST API is down and the two
// Supabase readers answer with the rows each test picks.
vi.mock('../services/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/supabase')>();
  return {
    ...actual,
    isLiveBackendConfigured: true,
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        signOut: async () => ({ error: null }),
      },
    },
  };
});

vi.mock('../services/marketplaceService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/marketplaceService')>();
  return {
    ...actual,
    fetchPropertiesFromSupabase: vi.fn(),
    fetchFlatmatesFromSupabase: vi.fn(),
  };
});

const listing = (id: string, fields: Partial<Property> = {}): Property => ({
  ...SEED_PROPERTIES[0],
  id,
  status: 'active',
  roomType: 'private_room',
  category: 'flats_rooms',
  familyLivesOnProperty: false,
  ...fields,
});

// Every number a tab could show is different: 4 flatmates, 2 family stays, 3 entire flats,
// 6 active listings and 8 listings in all. The two inactive rows would make 3 and 4.
const flatmates: Flatmate[] = ['a', 'b', 'c', 'd'].map((key) => ({
  ...SEED_FLATMATES[0],
  id: `hero-fm-${key}`,
}));
const listings: Property[] = [
  listing('hero-family-by-category', { category: 'family_stays' }),
  listing('hero-family-by-flag', { familyLivesOnProperty: true }),
  listing('hero-flat-1', { roomType: 'entire_flat' }),
  listing('hero-flat-2', { roomType: 'entire_flat' }),
  listing('hero-flat-3', { roomType: 'entire_flat' }),
  listing('hero-room', {}),
  listing('hero-family-paused', { category: 'family_stays', status: 'paused' }),
  listing('hero-flat-rented', { roomType: 'entire_flat', status: 'rented' }),
];

/** Reads the shared state the hero has no control for, and stands in for "All listings". */
const AppProbe = () => {
  const { activeTab, setActiveTab, isLoadingData, retryDataLoad, setFilters } = useApp();
  return (
    <>
      <output data-testid="active-tab">{activeTab}</output>
      <output data-testid="loading">{String(isLoadingData)}</output>
      <button type="button" onClick={() => setActiveTab('places')}>
        Probe: all listings
      </button>
      <button type="button" onClick={() => retryDataLoad()}>
        Probe: reload
      </button>
      <button type="button" onClick={() => setFilters((prev) => ({ ...prev, maxBudget: 22000 }))}>
        Probe: cap at 22,000
      </button>
    </>
  );
};

const renderHero = () =>
  render(
    <AppProvider>
      <Hero />
      <AppProbe />
    </AppProvider>,
  );

/** Resolves once the marketplace data has arrived, so counts are read from a settled page. */
const marketplaceLoaded = () =>
  waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('false'));

const pillGroup = () => screen.getByRole('group', { name: 'Living category' });
const pill = (name: RegExp) => within(pillGroup()).getByRole('button', { name });
const pressedStates = () =>
  within(pillGroup())
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-pressed'));
const searchButton = () => screen.getByRole('button', { name: /^Search/ });

describe('Hero first screen: search count, pills, owner promise and illustration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(apiClient, 'get').mockRejectedValue(
      new ApiError({
        statusCode: 503,
        error: {
          code: 'BACKEND_CONNECTIVITY_ERROR',
          message: 'Unable to connect to Aashvo services.',
        },
      }),
    );
    vi.mocked(fetchPropertiesFromSupabase).mockResolvedValue({
      success: true,
      properties: listings,
    });
    vi.mocked(fetchFlatmatesFromSupabase).mockResolvedValue({ success: true, flatmates });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the number of flatmates on Search while Flatmates is the pressed pill', async () => {
    renderHero();
    await marketplaceLoaded();

    expect(pressedStates()).toEqual(['true', 'false', 'false']);
    expect(searchButton().textContent).toBe('Search (4)');
  });

  it('shows only the number of family stays after the Family Stays pill is pressed', async () => {
    renderHero();
    await marketplaceLoaded();

    fireEvent.click(pill(/family stays/i));

    expect(pressedStates()).toEqual(['false', 'true', 'false']);
    expect(searchButton().textContent).toBe('Search (2)');
  });

  it('shows only the number of entire flats after the Entire Flats pill is pressed', async () => {
    renderHero();
    await marketplaceLoaded();

    fireEvent.click(pill(/entire flats/i));

    expect(pressedStates()).toEqual(['false', 'false', 'true']);
    expect(searchButton().textContent).toBe('Search (3)');
  });

  it('reads just "Search", with no brackets, when there is nothing to count', async () => {
    vi.mocked(fetchPropertiesFromSupabase).mockResolvedValue({ success: true, properties: [] });
    vi.mocked(fetchFlatmatesFromSupabase).mockResolvedValue({ success: true, flatmates: [] });
    renderHero();
    await marketplaceLoaded();

    expect(searchButton().textContent).toBe('Search');
    fireEvent.click(pill(/family stays/i));
    expect(searchButton().textContent).toBe('Search');
    fireEvent.click(pill(/entire flats/i));
    expect(searchButton().textContent).toBe('Search');
  });

  it('withholds the number while a reload runs and after the listings fail to reload', async () => {
    renderHero();
    await marketplaceLoaded();
    fireEvent.click(pill(/family stays/i));
    expect(searchButton().textContent).toBe('Search (2)');

    // A reload that has not answered yet: the page still holds the old listings, but their
    // number is not known, and the discovery tabs withhold theirs in the same way.
    let answer: (result: { success: false; error: string }) => void = () => {};
    vi.mocked(fetchPropertiesFromSupabase).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Probe: reload' }));
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('true'));
    expect(searchButton().textContent).toBe('Search');

    // The reload fails. The old listings stay on screen, so their count is not vouched for.
    await act(async () => {
      answer({ success: false, error: 'Listings are unavailable.' });
    });
    await marketplaceLoaded();
    expect(searchButton().textContent).toBe('Search');
    fireEvent.click(pill(/entire flats/i));
    expect(searchButton().textContent).toBe('Search');

    // Flatmates did load, so their pill still shows its number.
    fireEvent.click(pill(/find flatmates/i));
    expect(searchButton().textContent).toBe('Search (4)');
  });

  it('lists a budget cap that is none of its presets, and shows it as the one applied', async () => {
    renderHero();
    await marketplaceLoaded();
    const budget = screen.getByLabelText('Max Budget') as HTMLSelectElement;
    const optionTexts = () => Array.from(budget.options).map((option) => option.textContent);
    const presets = ['₹15,000 / mo', '₹25,000 / mo', '₹35,000 / mo', 'No limit'];
    expect(optionTexts()).toEqual(presets);
    expect(budget.selectedOptions[0].textContent).toBe('No limit');

    // The discovery slider moves in steps of 1,000, so it can set a cap between two presets.
    fireEvent.click(screen.getByRole('button', { name: 'Probe: cap at 22,000' }));
    expect(budget.value).toBe('22000');
    expect(budget.selectedOptions[0].textContent).toBe('₹22,000 / mo');
    expect(optionTexts()).toEqual([
      '₹15,000 / mo',
      '₹22,000 / mo',
      '₹25,000 / mo',
      '₹35,000 / mo',
      'No limit',
    ]);

    // Choosing a preset again leaves only the presets.
    fireEvent.change(budget, { target: { value: '25000' } });
    expect(budget.selectedOptions[0].textContent).toBe('₹25,000 / mo');
    expect(optionTexts()).toEqual(presets);
  });

  it('presses no pill in the all-listings view', async () => {
    renderHero();
    await marketplaceLoaded();
    expect(pressedStates()).toEqual(['true', 'false', 'false']);

    fireEvent.click(screen.getByRole('button', { name: 'Probe: all listings' }));

    expect(screen.getByTestId('active-tab').textContent).toBe('places');
    expect(pressedStates()).toEqual(['false', 'false', 'false']);
    // Every active listing, whatever its kind; the paused and the rented one are not counted.
    expect(searchButton().textContent).toBe('Search (6)');
  });

  it('withholds the flatmate number after flatmates fail to reload, and keeps the listing numbers', async () => {
    renderHero();
    await marketplaceLoaded();
    expect(searchButton().textContent).toBe('Search (4)');

    vi.mocked(fetchFlatmatesFromSupabase).mockResolvedValue({
      success: false,
      flatmates: [],
      error: 'Flatmates are unavailable.',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Probe: reload' }));
    await waitFor(() => expect(screen.getByTestId('loading').textContent).toBe('true'));
    await marketplaceLoaded();

    // The profiles still on screen are the old ones: their number is not vouched for.
    expect(searchButton().textContent).toBe('Search');
    // Listings did reload, so their pills still show a number.
    fireEvent.click(pill(/family stays/i));
    expect(searchButton().textContent).toBe('Search (2)');
  });

  it('keeps the owner promise in the eyebrow row, above the headline', async () => {
    renderHero();
    await marketplaceLoaded();

    const eyebrow = screen.getByText('Made for moving, anywhere in India');
    const promise = screen.getByText('100% zero brokerage for owners');
    const headline = screen.getByRole('heading', { level: 1 });
    const row = eyebrow.parentElement as HTMLElement;

    expect(promise.parentElement).toBe(row);
    expect(row.contains(headline)).toBe(false);
    expect(row.compareDocumentPosition(headline) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('gives the illustration the hero-scene class the stylesheet places it by', async () => {
    renderHero();
    await marketplaceLoaded();

    expect(screen.getByTestId('hero-art').classList.contains('hero-scene')).toBe(true);
  });
});
