import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchFlatmateByIdFromBackend,
  fetchPropertyByIdFromBackend,
  type DetailLookup,
} from '../services/marketplaceService';
import type { Flatmate, Property } from '../types';
import { routePath, type AppRoute, type DetailRoute } from '../utils/appRoutes';
import { bootRoute } from './entryState';

/** A listing or profile that was asked for by its address and is not on screen (yet). */
export interface RouteLookup {
  route: DetailRoute;
  status: 'loading' | 'not_found' | 'error';
}

/** Warm-up for each detail dialog's code, set by the app shell that owns the dialogs. */
export const detailPreloaders: Partial<Record<DetailRoute['kind'], () => Promise<unknown>>> = {};

interface Sources {
  properties: Property[];
  flatmates: Flatmate[];
  isLoadingData: boolean;
  userId: string | null;
  selectedProperty: Property | null;
  selectedFlatmate: Flatmate | null;
  setSelectedProperty: (property: Property | null) => void;
  setSelectedFlatmate: (flatmate: Flatmate | null) => void;
}

/**
 * Opens a listing or a flatmate profile from its address: on a direct load, on Back and
 * Forward, and for a saved item that is not in the loaded page of results.
 */
export function useRouteLookup(sources: Sources) {
  const [lookup, setLookup] = useState<RouteLookup | null>(() => {
    const route = bootRoute();
    return route.kind === 'home' ? null : { route, status: 'loading' };
  });
  const latest = useRef(sources);
  latest.current = sources;
  const lookupRef = useRef(lookup);
  lookupRef.current = lookup;
  /** The request whose answer is still wanted; anything else that returns is dropped. */
  const wanted = useRef<object | null>(null);
  /** What this visit has already opened, so Back and Forward need no second request. */
  const opened = useRef(new Map<string, Property | Flatmate>());
  /** Addresses the server said hold nothing. */
  const dead = useRef(new Set<string>());
  const dataLoaded = useRef<() => void>();
  const whenDataLoaded = useRef<Promise<void>>();
  if (!whenDataLoaded.current) {
    whenDataLoaded.current = new Promise((resolve) => (dataLoaded.current = resolve));
  }

  const { selectedProperty, selectedFlatmate, isLoadingData, userId } = sources;
  useEffect(() => {
    if (!isLoadingData) dataLoaded.current?.();
  }, [isLoadingData]);
  useEffect(() => {
    if (selectedProperty) opened.current.set(`/listings/${selectedProperty.id}`, selectedProperty);
  }, [selectedProperty]);
  useEffect(() => {
    if (selectedFlatmate) opened.current.set(`/flatmates/${selectedFlatmate.id}`, selectedFlatmate);
  }, [selectedFlatmate]);

  const show = useCallback((route: DetailRoute, item: Property | Flatmate) => {
    const { setSelectedProperty, setSelectedFlatmate } = latest.current;
    setLookup(null);
    setSelectedProperty(route.kind === 'listing' ? (item as Property) : null);
    setSelectedFlatmate(route.kind === 'flatmate' ? (item as Flatmate) : null);
  }, []);

  const resolve = useCallback(
    async (route: DetailRoute) => {
      const request = {};
      wanted.current = request;
      setLookup({ route, status: 'loading' });
      const preload = detailPreloaders[route.kind]?.().catch(() => undefined);
      const answer: DetailLookup<Property | Flatmate> =
        route.kind === 'listing'
          ? await fetchPropertyByIdFromBackend(route.id)
          : await fetchFlatmateByIdFromBackend(route.id);
      let item = answer.status === 'found' ? answer.item : null;
      if (!item && !(answer.status === 'not_found' && answer.checked)) {
        // The server could not be asked (demo data, or it is unreachable): what the page
        // has already loaded is the next best source. A server "no" is final.
        await whenDataLoaded.current;
        const { properties, flatmates } = latest.current;
        item =
          (route.kind === 'listing'
            ? properties.find((p) => p.id === route.id && p.status === 'active')
            : flatmates.find((f) => f.id === route.id)) ?? null;
      }
      await preload;
      if (wanted.current !== request) return;
      wanted.current = null;
      if (item) {
        show(route, item);
        return;
      }
      if (answer.status === 'not_found') dead.current.add(routePath(route));
      setLookup({ route, status: answer.status === 'error' ? 'error' : 'not_found' });
    },
    [show],
  );

  /** Shows the page a history entry or a link names. */
  const showRoute = useCallback(
    (route: AppRoute) => {
      wanted.current = null;
      const { setSelectedProperty, setSelectedFlatmate } = latest.current;
      if (route.kind === 'home') {
        setLookup(null);
        setSelectedProperty(null);
        setSelectedFlatmate(null);
        return;
      }
      // The loaded results are fresher than what was opened earlier in the visit.
      const { properties, flatmates } = latest.current;
      const known =
        (route.kind === 'listing'
          ? properties.find((p) => p.id === route.id && p.status === 'active')
          : flatmates.find((f) => f.id === route.id)) ?? opened.current.get(routePath(route));
      if (known) {
        show(route, known);
        return;
      }
      setSelectedProperty(null);
      setSelectedFlatmate(null);
      void resolve(route);
    },
    [resolve, show],
  );

  // The address the page was loaded on.
  useEffect(() => {
    const boot = lookupRef.current;
    if (boot) void resolve(boot.route);
  }, [resolve]);

  // Another account sees other things (an owner sees their own paused listing): forget
  // what the last one opened, and ask again for a page that came back empty.
  const firstUser = useRef(true);
  useEffect(() => {
    if (firstUser.current) {
      firstUser.current = false;
      return;
    }
    opened.current.clear();
    dead.current.clear();
    const current = lookupRef.current;
    // Also when one is still loading: its answer was made for the previous account.
    if (current) void resolve(current.route);
  }, [userId, resolve]);

  const closeRouteLookup = useCallback(() => {
    wanted.current = null;
    setLookup(null);
  }, []);
  const retryRouteLookup = useCallback(() => {
    const current = lookupRef.current;
    if (current) void resolve(current.route);
  }, [resolve]);
  const isDeadRoutePath = useCallback((path: string) => dead.current.has(path), []);

  return { routeLookup: lookup, showRoute, closeRouteLookup, retryRouteLookup, isDeadRoutePath };
}
