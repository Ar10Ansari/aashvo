import { POPULAR_LOCALITIES } from '../data/seedData';
import type { DiscoveryTab, PropertyFilterState } from '../types';

/**
 * The addresses the app answers to. Every one of them renders the home page; a listing or a
 * flatmate profile opens over it. Anything else (an emailed `/auth/...` link, say) is home.
 */
export type AppRoute =
  { kind: 'home' } | { kind: 'listing'; id: string } | { kind: 'flatmate'; id: string };

export type DetailRoute = Exclude<AppRoute, { kind: 'home' }>;

/** Ids are UUIDs on the live API and short slugs such as `prop-1` in seed data. */
const DETAIL_PATH = /^\/(listings|flatmates)\/([A-Za-z0-9_-]{1,64})\/?$/;

export const HOME_ROUTE: AppRoute = { kind: 'home' };

export function parseRoute(pathname: string): AppRoute {
  const match = DETAIL_PATH.exec(pathname);
  if (!match) return HOME_ROUTE;
  return { kind: match[1] === 'listings' ? 'listing' : 'flatmate', id: match[2] };
}

export function routePath(route: AppRoute): string {
  if (route.kind === 'listing') return `/listings/${route.id}`;
  if (route.kind === 'flatmate') return `/flatmates/${route.id}`;
  return '/';
}

export function sameRoute(a: AppRoute, b: AppRoute): boolean {
  if (a.kind === 'home' || b.kind === 'home') return a.kind === b.kind;
  return a.kind === b.kind && a.id === b.id;
}

/** The part of the discovery view that a shared link carries. */
export type UrlFilters = Pick<
  PropertyFilterState,
  'searchQuery' | 'locality' | 'maxBudget' | 'roomType' | 'providerType' | 'furnishing'
>;

export interface DiscoveryUrlState {
  tab: DiscoveryTab;
  filters: UrlFilters;
}

export const ALL_LOCALITIES = 'All Localities';
/** The top of the budget range, which means "no limit" and is never written to the address. */
export const BUDGET_NO_CAP = 60000;
const BUDGET_MIN = 10000;
const BUDGET_STEP = 1000;

export const DISCOVERY_URL_DEFAULTS: DiscoveryUrlState = {
  tab: 'flatmates',
  filters: {
    searchQuery: '',
    locality: ALL_LOCALITIES,
    maxBudget: BUDGET_NO_CAP,
    roomType: 'all',
    providerType: 'all',
    furnishing: 'all',
  },
};

const TAB_SLUGS: Record<DiscoveryTab, string> = {
  flatmates: 'flatmates',
  family_stays: 'family-stays',
  entire_flats: 'entire-flats',
  places: 'all',
};

const ROOM_TYPES = ['private_room', 'shared_room', 'entire_flat'];
const PROVIDER_TYPES = ['owner', 'tenant_flatmate', 'verified_manager'];
const FURNISHINGS = ['fully_furnished', 'semi_furnished', 'unfurnished'];

/** "Sector 54 (Golf Course Rd), Gurugram" -> "sector-54-golf-course-rd-gurugram". */
export const toSlug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const LOCALITY_BY_SLUG = new Map(
  POPULAR_LOCALITIES.filter((name) => name !== ALL_LOCALITIES).map((name) => [toSlug(name), name]),
);

/** The value of `key` when it is one of `allowed` (written with hyphens), else `fallback`. */
export function readChoice<T extends string>(
  params: URLSearchParams,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const raw = params.get(key);
  if (raw === null) return fallback;
  return allowed.find((value) => toSlug(value) === raw.toLowerCase()) ?? fallback;
}

/** Sets `key` to the hyphenated `value`, or removes it when the value is the default. */
export function writeChoice(
  params: URLSearchParams,
  key: string,
  value: string,
  fallback: string,
): void {
  if (value === fallback) params.delete(key);
  else params.set(key, toSlug(value));
}

/** Reads the discovery view from a query string. Unknown or malformed values are ignored. */
export function parseDiscoveryQuery(search: string): DiscoveryUrlState {
  const params = new URLSearchParams(search);
  const defaults = DISCOVERY_URL_DEFAULTS;

  const tabSlug = params.get('tab')?.toLowerCase();
  const tab =
    (Object.keys(TAB_SLUGS) as DiscoveryTab[]).find((key) => TAB_SLUGS[key] === tabSlug) ??
    defaults.tab;

  const budget = Number(params.get('budget'));
  const validBudget =
    Number.isInteger(budget) &&
    budget >= BUDGET_MIN &&
    budget < BUDGET_NO_CAP &&
    budget % BUDGET_STEP === 0;

  return {
    tab,
    filters: {
      searchQuery: (params.get('q') ?? '').slice(0, 120),
      locality:
        LOCALITY_BY_SLUG.get((params.get('locality') ?? '').toLowerCase()) ??
        defaults.filters.locality,
      maxBudget: validBudget ? budget : defaults.filters.maxBudget,
      roomType: readChoice(params, 'room', ROOM_TYPES, defaults.filters.roomType),
      providerType: readChoice(params, 'provider', PROVIDER_TYPES, defaults.filters.providerType),
      furnishing: readChoice(params, 'furnishing', FURNISHINGS, defaults.filters.furnishing),
    },
  };
}

/**
 * Writes the discovery view into a query string, leaving every parameter the app does not
 * own (a sign-in answer, a reset token) exactly where it was. Defaults are left out.
 */
export function buildDiscoveryQuery(state: DiscoveryUrlState, currentSearch = ''): string {
  const params = new URLSearchParams(currentSearch);
  const { tab, filters } = state;
  const defaults = DISCOVERY_URL_DEFAULTS.filters;

  if (tab === DISCOVERY_URL_DEFAULTS.tab) params.delete('tab');
  else params.set('tab', TAB_SLUGS[tab]);

  const localitySlug = toSlug(filters.locality);
  if (filters.locality !== defaults.locality && LOCALITY_BY_SLUG.has(localitySlug)) {
    params.set('locality', localitySlug);
  } else {
    params.delete('locality');
  }

  if (filters.maxBudget < BUDGET_NO_CAP) params.set('budget', String(filters.maxBudget));
  else params.delete('budget');

  const search = filters.searchQuery.trim();
  if (search) params.set('q', search);
  else params.delete('q');

  writeChoice(params, 'room', filters.roomType, defaults.roomType);
  writeChoice(params, 'provider', filters.providerType, defaults.providerType);
  writeChoice(params, 'furnishing', filters.furnishing, defaults.furnishing);

  const query = params.toString();
  return query ? `?${query}` : '';
}
