import { describe, expect, it } from 'vitest';
import { POPULAR_LOCALITIES } from '../data/seedData';
import {
  DISCOVERY_URL_DEFAULTS,
  buildDiscoveryQuery,
  parseDiscoveryQuery,
  parseRoute,
  routePath,
  sameRoute,
  toSlug,
  type DiscoveryUrlState,
} from '../utils/appRoutes';

const withFilters = (
  filters: Partial<DiscoveryUrlState['filters']>,
  tab: DiscoveryUrlState['tab'] = 'flatmates',
): DiscoveryUrlState => ({ tab, filters: { ...DISCOVERY_URL_DEFAULTS.filters, ...filters } });

describe('app routes: which page an address means', () => {
  it.each([
    ['/listings/prop-1', { kind: 'listing', id: 'prop-1' }],
    [
      '/listings/3f2b8c1e-9a4d-4c7e-b1f0-2d6a5e8c9b10',
      { kind: 'listing', id: '3f2b8c1e-9a4d-4c7e-b1f0-2d6a5e8c9b10' },
    ],
    ['/listings/prop-1/', { kind: 'listing', id: 'prop-1' }],
    ['/flatmates/fm-2', { kind: 'flatmate', id: 'fm-2' }],
  ])('reads %s as a detail page', (pathname, route) => {
    expect(parseRoute(pathname)).toEqual(route);
  });

  it.each([
    '/',
    '',
    '/listings',
    '/listings/',
    '/listings/prop-1/photos',
    '/listings/has space',
    '/listings/a%2Fb',
    '/listings/' + 'x'.repeat(65),
    '/flatmate/fm-1',
    '/auth/reset-password',
    '/auth/verify-email',
    '/faq/',
  ])('treats %s as the home page', (pathname) => {
    expect(parseRoute(pathname)).toEqual({ kind: 'home' });
  });

  it('writes the path a route is read back from', () => {
    for (const route of [
      { kind: 'home' },
      { kind: 'listing', id: 'prop-7' },
      { kind: 'flatmate', id: 'fm-3' },
    ] as const) {
      expect(parseRoute(routePath(route))).toEqual(route);
    }
  });

  it('tells two routes apart by kind and by id', () => {
    expect(sameRoute({ kind: 'home' }, { kind: 'home' })).toBe(true);
    expect(sameRoute({ kind: 'listing', id: 'a' }, { kind: 'listing', id: 'a' })).toBe(true);
    expect(sameRoute({ kind: 'listing', id: 'a' }, { kind: 'listing', id: 'b' })).toBe(false);
    expect(sameRoute({ kind: 'listing', id: 'a' }, { kind: 'flatmate', id: 'a' })).toBe(false);
    expect(sameRoute({ kind: 'home' }, { kind: 'listing', id: 'a' })).toBe(false);
  });
});

describe('app routes: the discovery view in the query string', () => {
  it('reads an empty query as the default view and writes the default view as no query', () => {
    expect(parseDiscoveryQuery('')).toEqual(DISCOVERY_URL_DEFAULTS);
    expect(buildDiscoveryQuery(DISCOVERY_URL_DEFAULTS)).toBe('');
  });

  it('gives every locality its own readable slug', () => {
    const named = POPULAR_LOCALITIES.filter((name) => name !== 'All Localities');
    const slugs = named.map(toSlug);
    expect(new Set(slugs).size).toBe(named.length);
    expect(toSlug('Sector 54 (Golf Course Rd), Gurugram')).toBe(
      'sector-54-golf-course-rd-gurugram',
    );
    for (const locality of named) {
      const query = buildDiscoveryQuery(withFilters({ locality }));
      expect(query).toBe(`?locality=${toSlug(locality)}`);
      expect(parseDiscoveryQuery(query).filters.locality).toBe(locality);
    }
  });

  it('writes a readable address for a filtered view', () => {
    const state = withFilters(
      { locality: 'Hauz Khas, Delhi', maxBudget: 25000, searchQuery: '  near metro ' },
      'family_stays',
    );
    expect(buildDiscoveryQuery(state)).toBe(
      '?tab=family-stays&locality=hauz-khas-delhi&budget=25000&q=near+metro',
    );
  });

  it.each([
    withFilters({}, 'family_stays'),
    withFilters({}, 'entire_flats'),
    withFilters({ roomType: 'shared_room' }, 'places'),
    withFilters({ maxBudget: 10000 }),
    withFilters({ maxBudget: 59000 }),
    withFilters({ providerType: 'tenant_flatmate', furnishing: 'semi_furnished' }),
    withFilters({ searchQuery: 'Saket & "quoted" ₹' }),
    withFilters(
      {
        searchQuery: 'metro',
        locality: 'Koramangala, Bengaluru',
        maxBudget: 22000,
        roomType: 'entire_flat',
        providerType: 'owner',
        furnishing: 'unfurnished',
      },
      'entire_flats',
    ),
  ])('reads back exactly the view it wrote (%#)', (state) => {
    expect(parseDiscoveryQuery(buildDiscoveryQuery(state))).toEqual(state);
  });

  it.each([
    '?tab=penthouses',
    '?locality=atlantis',
    '?budget=abc',
    '?budget=9000',
    '?budget=60000',
    '?budget=25500',
    '?budget=-25000',
    '?room=castle',
    '?provider=broker',
    '?furnishing=gold',
    '?locality=All%20Localities',
  ])('ignores the unknown value in %s', (query) => {
    expect(parseDiscoveryQuery(query)).toEqual(DISCOVERY_URL_DEFAULTS);
  });

  it('accepts values in any letter case', () => {
    const state = parseDiscoveryQuery('?tab=Family-Stays&locality=SAKET-DELHI&room=Private-Room');
    expect(state.tab).toBe('family_stays');
    expect(state.filters.locality).toBe('Saket, Delhi');
    expect(state.filters.roomType).toBe('private_room');
  });

  it('caps the length of a search read from an address', () => {
    expect(parseDiscoveryQuery(`?q=${'a'.repeat(500)}`).filters.searchQuery).toHaveLength(120);
  });

  it('leaves parameters it does not own where they were', () => {
    const current = '?code=abc&state=xyz&token=t0k&split=s1&tab=all&q=old';
    const query = buildDiscoveryQuery(withFilters({ maxBudget: 35000 }), current);
    const params = new URLSearchParams(query);

    expect(params.get('code')).toBe('abc');
    expect(params.get('state')).toBe('xyz');
    expect(params.get('token')).toBe('t0k');
    expect(params.get('split')).toBe('s1');
    // Its own parameters follow the view: the stale tab and search are gone.
    expect(params.has('tab')).toBe(false);
    expect(params.has('q')).toBe(false);
    expect(params.get('budget')).toBe('35000');
  });

  it('does not write a locality the list does not hold', () => {
    expect(buildDiscoveryQuery(withFilters({ locality: 'Somewhere Else, Jaipur' }))).toBe('');
  });
});
