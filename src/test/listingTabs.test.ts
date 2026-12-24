import { describe, expect, it } from 'vitest';
import { isOnListingsTab } from '../utils/listingTabs';
import { SEED_PROPERTIES } from '../data/seedData';
import type { DiscoveryTab, ListingStatus, Property } from '../types';

const TABS: DiscoveryTab[] = ['flatmates', 'family_stays', 'entire_flats', 'places'];
const INACTIVE: ListingStatus[] = ['pending_review', 'paused', 'rented', 'rejected'];

/** A listing with every field the rule reads set on purpose, so no row leans on seed values. */
const listing = (fields: Partial<Property> = {}): Property => ({
  ...SEED_PROPERTIES[0],
  status: 'active',
  roomType: 'private_room',
  category: 'flats_rooms',
  familyLivesOnProperty: false,
  ...fields,
});

interface Row {
  name: string;
  fields: Partial<Property>;
  family: boolean;
  entire: boolean;
}

// One row per kind of active listing: is it a family stay, is it an entire flat.
const ACTIVE_ROWS: Row[] = [
  { name: 'a private room', fields: {}, family: false, entire: false },
  {
    name: 'a shared room listed under flatmates',
    fields: { roomType: 'shared_room', category: 'flatmates' },
    family: false,
    entire: false,
  },
  {
    name: 'a room with no category and no family flag',
    fields: { category: undefined, familyLivesOnProperty: undefined },
    family: false,
    entire: false,
  },
  {
    name: 'a room listed as a family stay',
    fields: { category: 'family_stays' },
    family: true,
    entire: false,
  },
  {
    name: 'a room where the family lives on the property',
    fields: { familyLivesOnProperty: true },
    family: true,
    entire: false,
  },
  {
    name: 'a room with no category where the family lives on the property',
    fields: { category: undefined, familyLivesOnProperty: true },
    family: true,
    entire: false,
  },
  { name: 'an entire flat', fields: { roomType: 'entire_flat' }, family: false, entire: true },
  {
    name: 'an entire flat listed as a family stay',
    fields: { roomType: 'entire_flat', category: 'family_stays' },
    family: true,
    entire: true,
  },
];

const onTab = (row: Row, tab: DiscoveryTab): boolean =>
  tab === 'family_stays' ? row.family : tab === 'entire_flats' ? row.entire : true;

const CASES = ACTIVE_ROWS.flatMap((row) =>
  TABS.map((tab) => ({
    name: row.name,
    fields: row.fields,
    tab,
    expected: onTab(row, tab),
    verdict: onTab(row, tab) ? 'on' : 'not on',
  })),
);

describe('isOnListingsTab', () => {
  describe('active listings', () => {
    it.each(CASES)('$name is $verdict the $tab tab', ({ fields, tab, expected }) => {
      expect(isOnListingsTab(listing(fields), tab)).toBe(expected);
    });
  });

  // The listing here would be on every tab if it were active, so only its status keeps it off.
  describe.each(INACTIVE)('a %s listing', (status) => {
    it.each(TABS)('is not on the %s tab', (tab) => {
      const everyTab = listing({
        roomType: 'entire_flat',
        category: 'family_stays',
        familyLivesOnProperty: true,
      });
      expect(isOnListingsTab(everyTab, tab)).toBe(true);

      expect(isOnListingsTab({ ...everyTab, status }, tab)).toBe(false);
    });
  });
});
