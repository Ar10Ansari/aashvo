import type { DetailRoute } from '../utils/appRoutes';
import type { RouteLookup } from './useRouteLookup';

export interface RouteStatusCopy {
  title: string;
  body: string;
  /** Label of the button that leaves for the matching results. */
  browse: string;
}

/** The words shown while a page opened by its address loads, is missing or fails. */
export function routeStatusCopy(
  kind: DetailRoute['kind'],
  status: RouteLookup['status'],
): RouteStatusCopy {
  const thing = kind === 'listing' ? 'listing' : 'profile';
  const browse = kind === 'listing' ? 'Browse Listings' : 'Browse Flatmates';
  if (status === 'loading') {
    return { title: `Loading ${thing}…`, body: `Please wait while this ${thing} loads`, browse };
  }
  if (status === 'error') {
    return {
      title: `We couldn't load this ${thing}`,
      body: 'Check your connection or try again in a moment.',
      browse,
    };
  }
  return {
    title: `We couldn't find this ${thing}`,
    body: `The link may be incomplete, or the ${thing} may no longer be available.`,
    browse,
  };
}
