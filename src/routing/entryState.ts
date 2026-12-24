import {
  parseDiscoveryQuery,
  parseRoute,
  type AppRoute,
  type DiscoveryUrlState,
} from '../utils/appRoutes';

/**
 * What the app writes into `history.state` for each entry it manages, under the key
 * `aashvo`. Only small values: never a listing, a profile or anything personal.
 */
export interface EntryState {
  /** Position of the entry among the app's own entries in this tab; grows with each push. */
  index: number;
  /**
   * How many overlays (dialogs) this entry stands for. A listing's or a profile's own
   * address counts one for the detail itself; every dialog pushed above adds one.
   */
  overlays: number;
  /** How many entries directly below were pushed by the app, so going back stays in it. */
  ownedBelow: number;
  /**
   * On a detail entry: the home address (path and query) it was opened over. A reload on a
   * listing reads the discovery view from here, since the listing's own address has no query.
   */
  home?: string;
  /** On a home entry: where the page was scrolled when a detail or dialog was pushed over it. */
  scrollY?: number;
}

const STATE_KEY = 'aashvo';

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** The app's part of a `history.state` value, or null when the entry is not one of ours. */
export function readEntryState(state: unknown): EntryState | null {
  if (typeof state !== 'object' || state === null) return null;
  const own = (state as Record<string, unknown>)[STATE_KEY];
  if (typeof own !== 'object' || own === null) return null;
  const { index, overlays, ownedBelow, home, scrollY } = own as Record<string, unknown>;
  if (!isCount(index) || !isCount(overlays) || !isCount(ownedBelow)) return null;
  return {
    index,
    overlays,
    ownedBelow,
    ...(typeof home === 'string' && /^\/(?!\/)/.test(home) ? { home } : {}),
    ...(typeof scrollY === 'number' && Number.isFinite(scrollY) ? { scrollY } : {}),
  };
}

/** `state` with the app's part replaced; whatever other code keeps there is left alone. */
export function withEntryState(state: unknown, entry: EntryState): Record<string, unknown> {
  const rest = typeof state === 'object' && state !== null ? (state as object) : {};
  return { ...rest, [STATE_KEY]: entry };
}

/** The page the address bar names as the app starts. */
export function bootRoute(): AppRoute {
  if (typeof window === 'undefined') return { kind: 'home' };
  return parseRoute(window.location.pathname);
}

/**
 * The discovery view the app starts with: read from the query on a home address, and from
 * the remembered home address when the page is (re)loaded on a listing or a profile.
 */
export function bootDiscovery(): DiscoveryUrlState {
  if (typeof window === 'undefined') return parseDiscoveryQuery('');
  if (bootRoute().kind === 'home') return parseDiscoveryQuery(window.location.search);
  const home = readEntryState(window.history.state)?.home ?? '';
  const queryStart = home.indexOf('?');
  return parseDiscoveryQuery(queryStart === -1 ? '' : home.slice(queryStart));
}
