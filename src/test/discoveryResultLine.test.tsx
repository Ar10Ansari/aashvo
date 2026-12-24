import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DiscoverySection } from '../components/discovery/DiscoverySection';
import { AppProvider, useApp } from '../context/AppContext';
import * as aiService from '../services/aiService';
import { apiClient, ApiError } from '../services/apiClient';
import type { Property } from '../types';
import {
  fetchFlatmatesFromSupabase,
  fetchPropertiesFromSupabase,
} from '../services/marketplaceService';
import { SEED_FLATMATES, SEED_PROPERTIES } from '../data/seedData';
import { filterFieldClass } from '../components/property/PropertyFilters';

// Same route to real-looking data as discoveryLoadFallback.test.tsx: the REST API is down
// and the two Supabase readers answer with the rows each test chooses.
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

const flatmates = SEED_FLATMATES.slice(0, 3);
const entireFlat = {
  ...SEED_PROPERTIES[0],
  roomType: 'entire_flat' as const,
  status: 'active' as const,
};

const renderDiscovery = () =>
  render(
    <AppProvider>
      <DiscoverySection />
    </AppProvider>,
  );

/** The one line under the toolbar that reports how many results are showing. */
const resultLine = (container: HTMLElement) =>
  container.querySelector('p[aria-live="polite"]') as HTMLParagraphElement;

/**
 * A listing whose searchable fields (title, locality, city, description, amenities) are all
 * set here, so a search in these tests can only match what the test itself names.
 */
const listing = (
  fields: Pick<Property, 'id' | 'title' | 'locality' | 'city' | 'roomType' | 'rent'> &
    Partial<Property>,
): Property => ({
  ...SEED_PROPERTIES[0],
  category: 'flats_rooms',
  familyLivesOnProperty: false,
  status: 'active',
  description: 'A calm home with good light.',
  amenities: ['WiFi'],
  ...fields,
});

const saketFlat = listing({
  id: 'flat-saket',
  title: 'Garden Flat by the Metro',
  locality: 'Saket',
  city: 'Delhi',
  roomType: 'entire_flat',
  rent: 42000,
});
const hauzKhasFlat = listing({
  id: 'flat-hauz-khas',
  title: 'Lakeside Two Bedroom Flat',
  locality: 'Hauz Khas',
  city: 'Delhi',
  roomType: 'entire_flat',
  rent: 55000,
});
const koramangalaRoom = listing({
  id: 'room-koramangala',
  title: 'Quiet Private Room',
  locality: 'Koramangala',
  city: 'Bengaluru',
  roomType: 'private_room',
  rent: 18000,
});
const indiranagarSharedRoom = listing({
  id: 'shared-indiranagar',
  title: 'Twin Sharing Room',
  locality: 'Indiranagar',
  city: 'Bengaluru',
  roomType: 'shared_room',
  rent: 12000,
});
const familyStay = listing({
  id: 'stay-sector-43',
  title: 'Room in a Family Home',
  locality: 'Sector 43',
  city: 'Gurugram',
  roomType: 'private_room',
  rent: 21000,
  category: 'family_stays',
  familyLivesOnProperty: true,
  mealsOffered: 'included',
});
/** Two entire flats, a private room and a shared room: nothing here is a family stay. */
const flatsAndRooms = [saketFlat, hauzKhasFlat, koramangalaRoom, indiranagarSharedRoom];
const marketplace = [...flatsAndRooms, familyStay];

const loadListings = (properties: Property[]) =>
  vi.mocked(fetchPropertiesFromSupabase).mockResolvedValue({ success: true, properties });

/** Renders discovery and, once the marketplace above has loaded, opens Entire Flats. */
const openEntireFlats = async () => {
  const view = renderDiscovery();
  fireEvent.click(await screen.findByRole('button', { name: /^entire flats \(2\)$/i }));
  return view;
};

/** The empty-state card under the heading with exactly this text. */
const emptyState = async (heading: string) =>
  (await screen.findByRole('heading', { name: heading })).parentElement as HTMLElement;

/** Titles of the listing cards on screen, in order. */
const shownListings = () =>
  screen.queryAllByRole('button', { name: /^View details for / }).map((card) => card.textContent);

/** aria-pressed of the three category tabs, in their on-screen order. */
const pressedTabs = () =>
  ['Flatmates', 'Family Stays', 'Entire Flats'].map((label) =>
    screen
      .getByRole('button', { name: new RegExp(`^${label} \\(\\d+\\)$`) })
      .getAttribute('aria-pressed'),
  );

/** Reaches the all-listings view as the navbar's Explore menu does: through setActiveTab. */
const ShowEveryListing = () => {
  const { setActiveTab } = useApp();
  return (
    <button type="button" onClick={() => setActiveTab('places')}>
      Probe: show every listing
    </button>
  );
};

describe('Discovery result line, filter states and empty states', () => {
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
      properties: [entireFlat],
    });
    vi.mocked(fetchFlatmatesFromSupabase).mockResolvedValue({ success: true, flatmates });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is an always-mounted polite live region that says nothing while results are loading', () => {
    vi.mocked(fetchFlatmatesFromSupabase).mockReturnValue(new Promise(() => {}));
    vi.mocked(fetchPropertiesFromSupabase).mockReturnValue(new Promise(() => {}));
    const { container } = renderDiscovery();

    const line = resultLine(container);
    expect(line).not.toBeNull();
    expect(line.getAttribute('aria-atomic')).toBe('true');
    expect(line.textContent).toBe('');
  });

  it('counts the loaded profiles, then reports how many match as the search narrows', async () => {
    const { container } = renderDiscovery();
    await screen.findByText(new RegExp(flatmates[0].name, 'i'));
    const line = resultLine(container);
    expect(line.textContent).toBe('3 flatmates');

    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: flatmates[1].name } });
    await waitFor(() => expect(line.textContent).toBe('1 of 3 flatmates matches your filters'));

    fireEvent.change(search, { target: { value: '' } });
    await waitFor(() => expect(line.textContent).toBe('3 flatmates'));
  });

  it('uses the singular for a single result and names the tab that is showing', async () => {
    const { container } = renderDiscovery();
    await screen.findByText(new RegExp(flatmates[0].name, 'i'));

    fireEvent.click(screen.getByRole('button', { name: /^entire flats \(1\)$/i }));

    await waitFor(() => expect(resultLine(container).textContent).toBe('1 entire flat'));
  });

  it('shows an empty state that quotes the search, with no cards and a zero count', async () => {
    const { container } = renderDiscovery();
    await screen.findByText(new RegExp(flatmates[0].name, 'i'));

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzqqxx' } });

    await waitFor(() =>
      expect(resultLine(container).textContent).toBe('0 of 3 flatmates match your filters'),
    );
    const heading = screen.getByRole('heading', { name: /no flatmates match .zzqqxx./i });
    expect(container.querySelectorAll('article')).toHaveLength(0);
    // Meal options belong to family stays only: the flatmates empty state must not mention them.
    expect(heading.parentElement?.textContent).not.toMatch(/meal/i);
  });

  it('marks a narrowed filter as selected, counts it beside Reset, and Reset clears both', async () => {
    const { container } = renderDiscovery();
    await screen.findByText(new RegExp(flatmates[0].name, 'i'));
    const locality = container.querySelector('select[id$="-locality"]') as HTMLSelectElement;
    expect(locality.className).toBe(filterFieldClass(false));
    expect(screen.queryByText(/filters? active/i)).toBeNull();

    fireEvent.change(locality, { target: { value: locality.options[1].value } });

    await waitFor(() => expect(locality.className).toBe(filterFieldClass(true)));
    expect(screen.getByText('1 filter active')).toBeDefined();

    const toolbar = locality.closest('form, section, div[class*="rounded"]') as HTMLElement;
    fireEvent.click(
      within(toolbar.parentElement as HTMLElement).getByRole('button', { name: /reset/i }),
    );

    await waitFor(() => expect(locality.className).toBe(filterFieldClass(false)));
    expect(screen.queryByText(/filters? active/i)).toBeNull();
    expect(resultLine(container).textContent).toBe('3 flatmates');
  });

  it('gives selected and idle filters visibly different classes', () => {
    expect(filterFieldClass(true)).not.toBe(filterFieldClass(false));
    expect(filterFieldClass(true)).toMatch(/border-forest/);
    expect(filterFieldClass(false)).not.toMatch(/border-forest/);
  });

  describe('empty-state wording names what is really hiding the results', () => {
    beforeEach(() => {
      loadListings(marketplace);
    });

    it('blames the search on Entire Flats when no flat matches the text', async () => {
      const { container } = await openEntireFlats();

      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzqqxx' } });

      const empty = await emptyState('No flats match "zzqqxx"');
      expect(within(empty).getByText(/^Try a different area/)).toBeDefined();
      expect(resultLine(container).textContent).toBe('0 of 2 entire flats match your filters');
    });

    it('matches a search with spaces around it exactly as it matches the trimmed text', async () => {
      const { container } = await openEntireFlats();
      const search = screen.getByRole('searchbox');
      const narrowed = '1 of 2 entire flats matches your filters';

      fireEvent.change(search, { target: { value: '  Saket  ' } });
      await waitFor(() => expect(resultLine(container).textContent).toBe(narrowed));
      const withSpaces = shownListings();

      // Back to everything first, so the second wait cannot pass on the first search's result.
      fireEvent.change(search, { target: { value: '' } });
      await waitFor(() => expect(resultLine(container).textContent).toBe('2 entire flats'));
      fireEvent.change(search, { target: { value: 'Saket' } });
      await waitFor(() => expect(resultLine(container).textContent).toBe(narrowed));

      expect(withSpaces).toEqual([saketFlat.title]);
      expect(shownListings()).toEqual(withSpaces);
    });

    it('blames the filters, not the search, when a budget cap hides the flat the search finds', async () => {
      const { container } = await openEntireFlats();
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Saket' } });
      await waitFor(() => expect(shownListings()).toEqual([saketFlat.title]));

      fireEvent.change(screen.getByLabelText('Budget ceiling'), { target: { value: '30000' } });

      const empty = await emptyState('No matching flats found');
      expect(screen.queryByRole('heading', { name: /no flats match/i })).toBeNull();
      expect(within(empty).queryByText(/^Try a different area/)).toBeNull();
      expect(within(empty).getByText(/matching your budget and filters/)).toBeDefined();
      expect(resultLine(container).textContent).toBe('0 of 2 entire flats match your filters');
    });

    it('blames the filters, not the area, when a budget cap hides the flat the locality holds', async () => {
      const { container } = await openEntireFlats();
      fireEvent.change(screen.getByLabelText('Locality / City'), {
        target: { value: 'Saket, Delhi' },
      });
      await waitFor(() => expect(shownListings()).toEqual([saketFlat.title]));

      fireEvent.change(screen.getByLabelText('Budget ceiling'), { target: { value: '30000' } });

      const empty = await emptyState('No matching flats found');
      expect(empty.textContent).not.toMatch(/in this area yet/i);
      expect(empty.textContent).not.toMatch(/be the first to list/i);
      expect(resultLine(container).textContent).toBe('0 of 2 entire flats match your filters');
    });

    it('says the area has no flats yet when its only listing belongs to another tab', async () => {
      const { container } = await openEntireFlats();

      // Koramangala holds a private room, which is not on the Entire Flats tab.
      fireEvent.change(screen.getByLabelText('Locality / City'), {
        target: { value: 'Koramangala, Bengaluru' },
      });

      const empty = await emptyState('No flats in this area yet');
      expect(within(empty).getByText(/^Be the first to list/)).toBeDefined();
      expect(resultLine(container).textContent).toBe('0 of 2 entire flats match your filters');
    });

    it('says no family stays are listed yet, with no count, when no listing is a family stay', async () => {
      loadListings(flatsAndRooms);
      const { container } = renderDiscovery();
      const familyStays = await screen.findByRole('button', { name: /^family stays \(0\)$/i });
      expect(resultLine(container).textContent).toBe('3 flatmates');

      fireEvent.click(familyStays);

      const empty = await emptyState('No family stays available yet');
      expect(within(empty).getByText(/^Be the first to list/)).toBeDefined();
      expect(resultLine(container).textContent).toBe('');
    });

    it('blames the filters, not the area, when another filter hides the flatmates a locality has', async () => {
      vi.mocked(fetchFlatmatesFromSupabase).mockResolvedValue({
        success: true,
        flatmates: [
          { ...flatmates[0], targetLocalities: ['DLF Phase 4'], foodHabit: 'Non-Vegetarian' },
          { ...flatmates[1], targetLocalities: ['Saket'], foodHabit: 'Vegetarian' },
        ],
      });
      const { container } = renderDiscovery();
      await screen.findByRole('button', { name: /^flatmates \(2\)$/i });
      fireEvent.change(screen.getByLabelText('Locality / City'), {
        target: { value: 'Saket, Delhi' },
      });
      await waitFor(() =>
        expect(resultLine(container).textContent).toBe('1 of 2 flatmates matches your filters'),
      );

      fireEvent.change(screen.getByLabelText('Food habit'), { target: { value: 'Vegan' } });

      await emptyState('No matching flatmates found');
      expect(screen.queryByRole('heading', { name: /no flatmates in/i })).toBeNull();
      expect(resultLine(container).textContent).toBe('0 of 2 flatmates match your filters');
    });

    it('shows the all-listings view with its own heading and a Room Type filter, and presses no tab', async () => {
      const { container } = render(
        <AppProvider>
          <ShowEveryListing />
          <DiscoverySection />
        </AppProvider>,
      );
      await screen.findByRole('button', { name: /^entire flats \(2\)$/i });
      expect(pressedTabs()).toEqual(['true', 'false', 'false']);
      expect(screen.queryByRole('combobox', { name: 'Room Type' })).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Probe: show every listing' }));

      expect(
        screen.getByRole('heading', { level: 2, name: 'Every listing, in one place.' }),
      ).toBeDefined();
      expect(screen.getByText('All listings')).toBeDefined();
      expect(screen.getByRole('combobox', { name: 'Room Type' })).toBeDefined();
      expect(pressedTabs()).toEqual(['false', 'false', 'false']);
      expect(resultLine(container).textContent).toBe('5 listings');
    });

    it('blames the filters, in the same words as every other tab, when a meal option hides the family stays', async () => {
      const { container } = renderDiscovery();
      fireEvent.click(await screen.findByRole('button', { name: /^family stays \(1\)$/i }));
      await waitFor(() => expect(shownListings()).toEqual([familyStay.title]));

      // The only family stay includes meals, so asking for none leaves nothing.
      fireEvent.change(screen.getByLabelText('Meal options'), { target: { value: 'none' } });

      const empty = await emptyState('No matching family stays found');
      expect(within(empty).getByText(/matching your budget and filters/)).toBeDefined();
      expect(empty.textContent).not.toMatch(/in this area yet/i);
      expect(resultLine(container).textContent).toBe('0 of 1 family stay match your filters');

      // The meal option belongs to Family Stays alone: the other tabs show everything they have.
      fireEvent.click(screen.getByRole('button', { name: /^entire flats \(2\)$/i }));
      await waitFor(() => expect(shownListings()).toEqual([saketFlat.title, hauzKhasFlat.title]));
      expect(resultLine(container).textContent).toBe('2 entire flats');
    });

    it('blames the search on Entire Flats when the text matches only a listing of another kind', async () => {
      const { container } = await openEntireFlats();

      // Koramangala has a private room, which is not an entire flat.
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Koramangala' } });

      await emptyState('No flats match "Koramangala"');
      expect(resultLine(container).textContent).toBe('0 of 2 entire flats match your filters');
    });

    it('leaves a listing that is not active out of the all-listings count', async () => {
      const paused = listing({
        id: 'result-line-paused',
        title: 'Paused room in Saket',
        locality: 'Saket, Delhi',
        city: 'Delhi',
        roomType: 'private_room',
        rent: 20000,
        status: 'paused',
      });
      loadListings([...marketplace, paused]);
      const { container } = render(
        <AppProvider>
          <ShowEveryListing />
          <DiscoverySection />
        </AppProvider>,
      );
      await screen.findByRole('button', { name: /^entire flats \(2\)$/i });

      fireEvent.click(screen.getByRole('button', { name: 'Probe: show every listing' }));

      expect(resultLine(container).textContent).toBe('5 listings');
    });
  });

  describe('what the assistant is told about the filters', () => {
    /** Asks the assistant one question and returns the filters it was sent. */
    const askTheAssistant = async () => {
      const search = vi.spyOn(aiService, 'searchAashvoAi').mockResolvedValue({
        answer: 'Nothing to add.',
        grounded: false,
        confidenceScore: 0,
        citations: [],
        matchedPropertyIds: [],
        model: 'test',
        fallbackUsed: true,
        injectionBlocked: false,
        latencyMs: 1,
        retrievalMs: 1,
        generationMs: 0,
        estimatedCostUsd: 0,
        traceId: 'tr_discovery_test',
      });
      fireEvent.change(screen.getByLabelText(/Ask Aashvo AI property or policy question/i), {
        target: { value: 'Which place suits a student?' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Ask AI/i }));
      await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
      const [request] = search.mock.calls[0];
      search.mockRestore();
      return request;
    };

    beforeEach(() => {
      loadListings(marketplace);
    });

    it('passes the meal option on Family Stays, and leaves it out once another tab is open', async () => {
      renderDiscovery();
      fireEvent.click(await screen.findByRole('button', { name: /^family stays \(1\)$/i }));
      fireEvent.change(screen.getByLabelText('Meal options'), { target: { value: 'included' } });

      const onFamilyStays = await askTheAssistant();
      expect(onFamilyStays.category).toBe('family_stays');
      expect(onFamilyStays.mealsOffered).toBe('included');

      // The meal option has no control on Entire Flats, so it must not narrow the answer there.
      fireEvent.click(screen.getByRole('button', { name: /^entire flats \(2\)$/i }));
      expect(screen.queryByLabelText('Meal options')).toBeNull();

      const onEntireFlats = await askTheAssistant();
      expect(onEntireFlats.roomType).toBe('entire_flat');
      expect(onEntireFlats.category).toBeUndefined();
      expect(onEntireFlats.mealsOffered).toBeUndefined();
    });
  });
});
