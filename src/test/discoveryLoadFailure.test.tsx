import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { DiscoverySection } from '../components/discovery/DiscoverySection';
import { AppProvider } from '../context/AppContext';
import { apiClient, ApiError } from '../services/apiClient';

type Outcome = 'ok' | 'fail';

const backendFlatmate = {
  id: 'fm-load-1',
  user: { fullName: 'Meera Nair' },
  age: 24,
  occupation: 'Product Designer',
  gender: 'female',
  hasRoom: false,
  targetLocalities: ['Indiranagar'],
  city: 'Bengaluru',
  budgetMax: 18000,
  foodHabit: 'Vegetarian',
  sleepRoutine: 'Early Bird',
  cleanliness: 'Spotless',
  bio: 'Quiet, tidy and loves plants.',
  interests: ['Yoga'],
};

const backendProperty = {
  id: 'prop-load-1',
  title: 'Sunlit 2BHK near Indiranagar Metro',
  description: 'Bright two-bedroom flat with a balcony.',
  locality: 'Indiranagar',
  city: 'Bengaluru',
  roomType: 'entire_flat',
  rentAmount: 32000,
  depositAmount: 64000,
  status: 'active',
  amenities: ['Lift'],
};

function unreachable(): ApiError {
  return new ApiError({
    statusCode: 503,
    error: { code: 'BACKEND_CONNECTIVITY_ERROR', message: 'Unable to connect to Aashvo services.' },
  });
}

/**
 * Stubs the two public marketplace endpoints. `outcomes` is mutable so a test can
 * make the API recover between the first load and a Retry.
 */
function mockMarketplaceApi(outcomes: { properties: Outcome; flatmates: Outcome }) {
  const requested: string[] = [];
  const implementation = async (path: string) => {
    requested.push(path);
    const resource = path.startsWith('/flatmates')
      ? 'flatmates'
      : path.startsWith('/properties')
        ? 'properties'
        : null;
    if (!resource || outcomes[resource] === 'fail') {
      throw unreachable();
    }
    return {
      data: [resource === 'flatmates' ? backendFlatmate : backendProperty],
      pagination: { total: 1 },
    };
  };
  vi.spyOn(apiClient, 'get').mockImplementation(implementation as typeof apiClient.get);
  const countFor = (prefix: string) => requested.filter((path) => path.startsWith(prefix)).length;
  return { outcomes, countFor };
}

function renderDiscovery() {
  return render(
    <AppProvider>
      <DiscoverySection />
    </AppProvider>,
  );
}

/** The stub from src/test/setup.ts, which never matches. Put back after every test. */
const setupMatchMedia = window.matchMedia;

/**
 * Answers width media queries as a viewport `width` pixels wide would. Every other query
 * (reduced motion, for one) stays unmatched, as with the setup stub.
 */
const matchMediaAtWidth = (width: number) =>
  ((query: string) => {
    const min = /\(min-width:\s*([\d.]+)px\)/.exec(query);
    const max = /\(max-width:\s*([\d.]+)px\)/.exec(query);
    const matches =
      Boolean(min || max) && (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
    return {
      matches,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    };
  }) as typeof window.matchMedia;

/** Renders discovery while the marketplace load is still running; it never finishes. */
function renderDiscoveryWhileLoading() {
  vi.spyOn(apiClient, 'get').mockReturnValue(new Promise(() => {}));
  return renderDiscovery();
}

const loadingRegion = (name: string) => screen.getByRole('status', { name });

/** How many placeholder cards a loading region holds. They are hidden from screen readers. */
const placeholderCount = (status: HTMLElement) =>
  Array.from(status.children).find((el) => el.getAttribute('aria-hidden') === 'true')?.children
    .length;

describe('Discovery Section — marketplace load failure, loading and retry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.matchMedia = setupMatchMedia;
  });

  it('shows an error state instead of the empty state when the API is unreachable, and Retry reloads', async () => {
    const api = mockMarketplaceApi({ properties: 'fail', flatmates: 'fail' });
    renderDiscovery();

    // Flatmates is the default tab: the failure must be reported, not shown as an empty marketplace.
    const errorState = await screen.findByRole('alert');
    expect(
      within(errorState).getByRole('heading', { name: /couldn't load flatmate profiles/i }),
    ).toBeDefined();
    expect(within(errorState).getByText(/isn't responding right now/i)).toBeDefined();
    expect(screen.queryByText(/no flatmate profiles found/i)).toBeNull();

    // Tab labels must not claim "(0)" results for data that never loaded.
    expect(screen.getByRole('button', { name: /^flatmates$/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /^family stays$/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /^entire flats$/i })).toBeDefined();
    expect(screen.queryByText(/\(0\)/)).toBeNull();

    // The property tabs report the failure too, rather than an empty state such as "No flats available yet".
    fireEvent.click(screen.getByRole('button', { name: /^entire flats$/i }));
    expect(screen.getByRole('heading', { name: /couldn't load listings/i })).toBeDefined();
    expect(screen.queryByText(/no (listings|flats) (in this area|available) yet/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^flatmates$/i }));

    expect(api.countFor('/flatmates')).toBe(1);
    expect(api.countFor('/properties')).toBe(1);

    // The API recovers; Retry must trigger a fresh load of both resources.
    api.outcomes.properties = 'ok';
    api.outcomes.flatmates = 'ok';
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: /retry/i }));

    expect(await screen.findByText(/meera nair/i)).toBeDefined();
    expect(api.countFor('/flatmates')).toBe(2);
    expect(api.countFor('/properties')).toBe(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /^flatmates \(1\)$/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /^entire flats \(1\)$/i })).toBeDefined();
  });

  it('keeps the error state when Retry fails again', async () => {
    const api = mockMarketplaceApi({ properties: 'fail', flatmates: 'fail' });
    renderDiscovery();

    const errorState = await screen.findByRole('alert');
    fireEvent.click(within(errorState).getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(api.countFor('/flatmates')).toBe(2);
      expect(
        screen.getByRole('heading', { name: /couldn't load flatmate profiles/i }),
      ).toBeDefined();
    });
    expect(screen.queryByText(/no flatmate profiles found/i)).toBeNull();
  });

  it('keeps keyboard focus in the results region when Retry is activated, instead of dropping it to the page body', async () => {
    const api = mockMarketplaceApi({ properties: 'fail', flatmates: 'fail' });
    renderDiscovery();

    const retry = within(await screen.findByRole('alert')).getByRole('button', { name: /retry/i });
    const results = screen.getByRole('region', { name: /^flatmate profiles$/i });
    // The region is not focusable until it has to hold focus, so mouse clicks inside it behave normally.
    expect(results.hasAttribute('tabindex')).toBe(false);
    retry.focus();
    expect(document.activeElement).toBe(retry);

    api.outcomes.properties = 'ok';
    api.outcomes.flatmates = 'ok';
    fireEvent.click(retry);

    // The Retry button unmounts as soon as the reload starts, so focus must already be parked on the
    // results region (which stays mounted through loading, error and results).
    expect(retry.isConnected).toBe(false);
    expect(document.activeElement).toBe(results);
    expect(
      within(results).getByRole('status', { name: /loading flatmate profiles/i }),
    ).toBeDefined();

    expect(await screen.findByText(/meera nair/i)).toBeDefined();
    expect(document.activeElement).toBe(results);
    expect(within(results).getByText(/meera nair/i)).toBeDefined();

    // Once focus moves on, the region goes back to being a plain, non-focusable container.
    results.blur();
    expect(document.activeElement).toBe(document.body);
    expect(results.hasAttribute('tabindex')).toBe(false);
  });

  it('shows a loading state (not the empty state) while the marketplace is loading', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const implementation = async (path: string) => {
      await gate;
      return {
        data: [path.startsWith('/flatmates') ? backendFlatmate : backendProperty],
        pagination: { total: 1 },
      };
    };
    vi.spyOn(apiClient, 'get').mockImplementation(implementation as typeof apiClient.get);
    renderDiscovery();

    // While the requests are in flight: a labelled busy region, no empty state, no error, no "(0)" counts.
    const loading = screen.getByRole('status', { name: /loading flatmate profiles/i });
    expect(loading.getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByText(/no flatmate profiles found/i)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/\(0\)/)).toBeNull();

    release();

    expect(await screen.findByText(/meera nair/i)).toBeDefined();
    expect(screen.queryByRole('status', { name: /loading/i })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('labels the loading state "Loading listings" on a listings tab, with one row of three placeholders', () => {
    renderDiscoveryWhileLoading();
    fireEvent.click(screen.getByRole('button', { name: /^entire flats$/i }));

    expect(placeholderCount(loadingRegion('Loading listings'))).toBe(3);
  });

  it('holds four placeholders, two full rows, while the listings grid is two columns wide', () => {
    window.matchMedia = matchMediaAtWidth(800);
    renderDiscoveryWhileLoading();
    fireEvent.click(screen.getByRole('button', { name: /^entire flats$/i }));

    expect(placeholderCount(loadingRegion('Loading listings'))).toBe(4);
  });

  it('sizes the placeholders to the open tab: at 700px profiles are two columns wide, listings still one', () => {
    window.matchMedia = matchMediaAtWidth(700);
    renderDiscoveryWhileLoading();
    expect(placeholderCount(loadingRegion('Loading flatmate profiles'))).toBe(4);

    fireEvent.click(screen.getByRole('button', { name: /^family stays$/i }));

    expect(placeholderCount(loadingRegion('Loading listings'))).toBe(3);
  });

  it('keeps listings usable when only the flatmate load fails (partial success)', async () => {
    mockMarketplaceApi({ properties: 'ok', flatmates: 'fail' });
    renderDiscovery();

    // Flatmates tab: its own load failed, so it shows the error state with Retry.
    const errorState = await screen.findByRole('alert');
    expect(
      within(errorState).getByRole('heading', { name: /couldn't load flatmate profiles/i }),
    ).toBeDefined();
    expect(within(errorState).getByText(/didn't return flatmate profiles/i)).toBeDefined();
    expect(within(errorState).getByRole('button', { name: /retry/i })).toBeDefined();

    // Property tab: listings loaded and stay browsable, with a notice that part of the marketplace is missing.
    fireEvent.click(screen.getByRole('button', { name: /^entire flats \(1\)$/i }));
    expect(screen.getByText(/sunlit 2bhk near indiranagar metro/i)).toBeDefined();
    expect(screen.queryByRole('heading', { name: /couldn't load listings/i })).toBeNull();
    const notice = screen.getByRole('alert');
    expect(within(notice).getByText(/some results could not be loaded/i)).toBeDefined();
    expect(within(notice).getByRole('button', { name: /retry/i })).toBeDefined();
  });

  it('keeps flatmates usable when only the listings load fails (partial success)', async () => {
    mockMarketplaceApi({ properties: 'fail', flatmates: 'ok' });
    renderDiscovery();

    expect(await screen.findByText(/meera nair/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /^flatmates \(1\)$/i })).toBeDefined();
    expect(
      within(screen.getByRole('alert')).getByText(/didn't return property listings/i),
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /^entire flats$/i }));
    expect(screen.getByRole('heading', { name: /couldn't load listings/i })).toBeDefined();
    expect(screen.queryByText(/no (listings|flats) (in this area|available) yet/i)).toBeNull();
  });

  it('still shows the genuine empty state, with no error, when the API answers with zero results', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: [], pagination: { total: 0 } } as any);
    renderDiscovery();

    expect(await screen.findByText(/no flatmate profiles found/i)).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /^flatmates \(0\)$/i })).toBeDefined();
  });

  it('describes Aashvo Connect with the 7 compatibility dimensions the product actually scores', async () => {
    mockMarketplaceApi({ properties: 'ok', flatmates: 'ok' });
    renderDiscovery();
    await screen.findByText(/meera nair/i);

    expect(
      screen.getByText(
        /7-dimension compatibility \(budget, location, lifestyle, food, sleep, move-in date, shared interests\)/i,
      ),
    ).toBeDefined();
    expect(screen.queryByText(/5-dimension/i)).toBeNull();
  });
});
