import type { DiscoveryTab, Property } from '../types';

/**
 * Whether an active listing belongs on a listings tab, before any filter narrows it. The
 * hero's search count and the discovery grid both use this, so they never disagree.
 *
 * - Family Stays: listed as one, or the family lives on the property.
 * - Entire Flats: the whole flat is on offer.
 * - Any other tab (the all-listings view): every active listing.
 */
export const isOnListingsTab = (prop: Property, tab: DiscoveryTab): boolean => {
  if (prop.status !== 'active') return false;
  if (tab === 'family_stays') {
    return prop.category === 'family_stays' || Boolean(prop.familyLivesOnProperty);
  }
  return tab !== 'entire_flats' || prop.roomType === 'entire_flat';
};
