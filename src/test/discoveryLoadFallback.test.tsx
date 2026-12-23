import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { DiscoverySection } from '../components/discovery/DiscoverySection';
import { AppProvider } from '../context/AppContext';
import { apiClient, ApiError } from '../services/apiClient';
import { fetchFlatmatesFromSupabase, fetchPropertiesFromSupabase } from '../services/marketplaceService';
import { SEED_FLATMATES, SEED_PROPERTIES } from '../data/seedData';

// This file exercises the branch the default test environment never reaches: a live Supabase
// project is configured, so a failed REST call falls back to Supabase before a resource is
// reported as failed. Only the Supabase client and the two fallback readers are replaced.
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

const fallbackProperty = { ...SEED_PROPERTIES[0], roomType: 'entire_flat' as const, status: 'active' as const };
const fallbackFlatmate = SEED_FLATMATES[0];
const flatmateName = new RegExp(fallbackFlatmate.name, 'i');
const propertyTitle = new RegExp(fallbackProperty.title, 'i');

function makeRestApiUnreachable() {
  return vi.spyOn(apiClient, 'get').mockRejectedValue(
    new ApiError({
      statusCode: 503,
      error: { code: 'BACKEND_CONNECTIVITY_ERROR', message: 'Unable to connect to Aashvo services.' },
    }),
  );
}

function renderDiscovery() {
  return render(
    <AppProvider>
      <DiscoverySection />
    </AppProvider>,
  );
}

describe('Discovery Section — REST failure with the Supabase fallback configured', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports no error when the REST API is unreachable but both Supabase fallbacks answer', async () => {
    makeRestApiUnreachable();
    vi.mocked(fetchPropertiesFromSupabase).mockResolvedValue({ success: true, properties: [fallbackProperty] });
    vi.mocked(fetchFlatmatesFromSupabase).mockResolvedValue({ success: true, flatmates: [fallbackFlatmate] });
    renderDiscovery();

    expect(await screen.findByText(flatmateName)).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /^flatmates \(1\)$/i })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /^entire flats \(1\)$/i }));
    expect(screen.getByText(propertyTitle)).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows the error state only when the REST API AND the Supabase fallback both fail, and Retry runs both again', async () => {
    const restApi = makeRestApiUnreachable();
    vi.mocked(fetchPropertiesFromSupabase).mockResolvedValue({ success: false, error: 'permission denied' });
    vi.mocked(fetchFlatmatesFromSupabase).mockRejectedValue(new Error('network down'));
    renderDiscovery();

    const errorState = await screen.findByRole('alert');
    expect(within(errorState).getByRole('heading', { name: /couldn't load flatmate profiles/i })).toBeDefined();
    expect(within(errorState).getByText(/isn't responding right now/i)).toBeDefined();
    expect(screen.queryByText(/no flatmate profiles found/i)).toBeNull();
    expect(screen.queryByText(/\(0\)/)).toBeNull();
    expect(fetchPropertiesFromSupabase).toHaveBeenCalledTimes(1);
    expect(fetchFlatmatesFromSupabase).toHaveBeenCalledTimes(1);
    const restCallsBeforeRetry = restApi.mock.calls.length;

    // The fallback recovers while the REST API stays down: Retry must clear the error.
    vi.mocked(fetchPropertiesFromSupabase).mockResolvedValue({ success: true, properties: [fallbackProperty] });
    vi.mocked(fetchFlatmatesFromSupabase).mockResolvedValue({ success: true, flatmates: [fallbackFlatmate] });
    fireEvent.click(within(errorState).getByRole('button', { name: /retry/i }));

    expect(await screen.findByText(flatmateName)).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(restApi.mock.calls.length).toBeGreaterThan(restCallsBeforeRetry);
    expect(fetchPropertiesFromSupabase).toHaveBeenCalledTimes(2);
    expect(fetchFlatmatesFromSupabase).toHaveBeenCalledTimes(2);
  });

  it('flags only the resource whose fallback also failed (partial success through the fallback)', async () => {
    makeRestApiUnreachable();
    vi.mocked(fetchPropertiesFromSupabase).mockResolvedValue({ success: true, properties: [fallbackProperty] });
    vi.mocked(fetchFlatmatesFromSupabase).mockResolvedValue({
      success: false,
      flatmates: [],
      error: 'Public flatmate discovery is unavailable.',
    });
    renderDiscovery();

    const errorState = await screen.findByRole('alert');
    expect(within(errorState).getByRole('heading', { name: /couldn't load flatmate profiles/i })).toBeDefined();
    expect(within(errorState).getByText(/didn't return flatmate profiles/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /^flatmates$/i })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /^entire flats \(1\)$/i }));
    expect(screen.getByText(propertyTitle)).toBeDefined();
    expect(screen.queryByRole('heading', { name: /couldn't load listings/i })).toBeNull();
    expect(within(screen.getByRole('alert')).getByText(/some results could not be loaded/i)).toBeDefined();
  });
});
