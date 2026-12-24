import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App } from '../App';
import { SEED_FLATMATES, SEED_PROPERTIES } from '../data/seedData';
import { whenHistoryIdle } from '../routing/historySync';
import { apiClient, ApiError } from '../services/apiClient';
import {
  fetchFlatmatesFromSupabase,
  fetchPropertiesFromSupabase,
} from '../services/marketplaceService';
import type { Property } from '../types';

// Same route to chosen data as heroFirstScreen.test.tsx: the list endpoints are down and
// the two Supabase readers answer with the rows below.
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
  return { ...actual, fetchPropertiesFromSupabase: vi.fn(), fetchFlatmatesFromSupabase: vi.fn() };
});

// The whole app renders in every test here: on a busy machine the first paint of a dialog
// can take longer than the library's default second.
configure({ asyncUtilTimeout: 5000 });

const LISTING: Property = {
  ...SEED_PROPERTIES[0],
  id: 'a1000000-0000-4000-8000-000000000001',
  title: 'Corner flat by the park',
  status: 'active',
  roomType: 'entire_flat',
  category: 'flats_rooms',
  familyLivesOnProperty: false,
};
const LISTING_PATH = `/listings/${LISTING.id}`;
const UNPUBLISHED_ID = 'a1000000-0000-4000-8000-0000000000aa';

const apiError = (statusCode: number, code: string) =>
  new ApiError({ statusCode, error: { code, message: code } } as ConstructorParameters<
    typeof ApiError
  >[0]);

beforeEach(() => {
  sessionStorage.clear();
  // The server is unreachable, except that it knows one id to be unpublished.
  vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
    if (path === `/properties/${UNPUBLISHED_ID}`) throw apiError(404, 'PROPERTY_NOT_FOUND');
    throw apiError(503, 'BACKEND_CONNECTIVITY_ERROR');
  });
  vi.mocked(fetchPropertiesFromSupabase).mockResolvedValue({
    success: true,
    properties: [LISTING],
  });
  vi.mocked(fetchFlatmatesFromSupabase).mockResolvedValue({
    success: true,
    flatmates: SEED_FLATMATES.slice(0, 2),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const address = () => window.location.pathname + window.location.search;

/** Loads the app the way a browser does: the address is there before anything renders. */
function loadAppAt(url: string) {
  window.history.replaceState(null, '', url);
  return render(<App />);
}

const listingDialog = () => screen.findByRole('dialog', { name: new RegExp(LISTING.title, 'i') });

async function openFirstListingFromResults() {
  const open = await screen.findByRole(
    'button',
    { name: `View details for ${LISTING.title}` },
    { timeout: 4000 },
  );
  fireEvent.click(open);
  await listingDialog();
  await waitFor(() => expect(address()).toBe(LISTING_PATH));
}

beforeAll(async () => {
  // The dialogs' code is loaded once up front, so no test waits on a chunk.
  await import('../components/property/PropertyDetailModal');
  await import('../components/flatmate/FlatmateDetailModal');
});

describe('a listing has its own address', () => {
  it('shows the listing when its address is loaded directly, without adding history', async () => {
    const entries = window.history.length;
    loadAppAt(LISTING_PATH);

    await listingDialog();

    expect(address()).toBe(LISTING_PATH);
    expect(window.history.length).toBe(entries);
    await waitFor(() => expect(document.title).toBe(`${LISTING.title} | Aashvo`));
  });

  it('says so plainly when there is no listing at the address, and offers the results', async () => {
    const entries = window.history.length;
    loadAppAt(`/listings/${UNPUBLISHED_ID}`);

    const dialog = await screen.findByRole('dialog', { name: "We couldn't find this listing" });
    expect(dialog.textContent).toContain('may no longer be available');
    await waitFor(() => expect(document.title).toBe("We couldn't find this listing | Aashvo"));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Browse Listings' }));

    // A dead address is replaced, not kept as somewhere Back returns to.
    await waitFor(() => expect(address()).toBe('/?tab=all'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.history.length).toBe(entries);
  });

  it('gets its address when opened from the results, and Back closes it', async () => {
    loadAppAt('/?tab=all');
    await whenHistoryIdle();
    const entries = window.history.length;

    await openFirstListingFromResults();
    expect(window.history.length).toBe(entries + 1);

    window.history.back();

    await waitFor(() => expect(address()).toBe('/?tab=all'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Forward shows it again, from what was already loaded.
    window.history.forward();
    await listingDialog();
    expect(address()).toBe(LISTING_PATH);
    expect(window.history.length).toBe(entries + 1);
  });

  it('steps back over its own entry when closed with its button', async () => {
    loadAppAt('/?tab=all');
    await whenHistoryIdle();
    const entries = window.history.length;
    await openFirstListingFromResults();

    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));

    await waitFor(() => expect(address()).toBe('/?tab=all'));
    await whenHistoryIdle();
    expect(screen.queryByRole('dialog')).toBeNull();
    // The entry is still there for Forward; nothing new was added for the close.
    expect(window.history.length).toBe(entries + 1);
  });
  it('makes home a new entry when a directly loaded listing is closed, so Back returns to it', async () => {
    const entries = window.history.length;
    loadAppAt(LISTING_PATH);
    await listingDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));

    await waitFor(() => expect(address()).toBe('/'));
    await whenHistoryIdle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.history.length).toBe(entries + 1);

    window.history.back();

    await listingDialog();
    expect(address()).toBe(LISTING_PATH);
    expect(window.history.length).toBe(entries + 1);
  });

  it('shows a flatmate profile from its own address and keeps it out of search results', async () => {
    const flatmate = SEED_FLATMATES[0];
    loadAppAt(`/flatmates/${flatmate.id}`);

    // The loading dialog comes first and is then replaced by the profile.
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain(flatmate.name));
    expect(address()).toBe(`/flatmates/${flatmate.id}`);
    // The tab title names nobody.
    await waitFor(() => expect(document.title).toBe('Flatmate profile | Aashvo'));
  });
});

describe('the search is part of the address', () => {
  it('starts with the view the address names and writes changes back to it', async () => {
    const entries = window.history.length;
    loadAppAt('/?tab=entire-flats&locality=saket-delhi&budget=25000&utm_source=share');

    // The hero's two fields; the results bar further down repeats them.
    const [locality] = (await screen.findAllByRole('combobox', {
      name: 'Locality / City',
    })) as HTMLSelectElement[];
    const [budget] = screen.getAllByRole('combobox', { name: 'Max Budget' }) as HTMLSelectElement[];
    expect(locality.value).toBe('Saket, Delhi');
    expect(budget.value).toBe('25000');
    expect(
      screen.getByRole('button', { name: /Browse Entire Flats/ }).getAttribute('aria-pressed'),
    ).toBe('true');

    fireEvent.change(locality, { target: { value: 'Hauz Khas, Delhi' } });
    fireEvent.change(budget, { target: { value: '35000' } });
    await waitFor(() => expect(address()).toContain('budget=35000'));
    fireEvent.change(budget, { target: { value: '60000' } });

    // The same entry is rewritten: a filter change is not a step in history. Parameters
    // that belong to other code stay where they are.
    await waitFor(() =>
      expect(address()).toBe('/?tab=entire-flats&locality=hauz-khas-delhi&utm_source=share'),
    );
    expect(window.history.length).toBe(entries);
  });

  it('keeps the address bare for the default view', async () => {
    loadAppAt('/');
    await screen.findAllByRole('combobox', { name: 'Locality / City' });
    await whenHistoryIdle();
    expect(address()).toBe('/');
  });
});
