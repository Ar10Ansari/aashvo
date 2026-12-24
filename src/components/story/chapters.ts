import type { DiscoveryTab } from '../../types';

export type ChapterId = 'flatmates' | 'family_stays' | 'entire_flats';

export interface Chapter {
  id: ChapterId;
  /** Discovery tab the chapter's button opens. */
  tab: DiscoveryTab;
  /** Short name used on the compact phone rows and the rail. */
  label: string;
  eyebrow: string;
  title: string;
  lines: [string, string];
  cta: string;
  /** Noun for the live count, e.g. "12 flatmate profiles". */
  noun: [singular: string, plural: string];
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'flatmates',
    tab: 'flatmates',
    label: 'Flatmates',
    eyebrow: 'Chapter one',
    title: 'Share a home with people who fit.',
    lines: [
      'Meet students and professionals with a room to share, or looking to team up.',
      'Food habits, sleep routine and budget are on every profile before you say hello.',
    ],
    cta: 'Meet flatmates',
    noun: ['flatmate profile', 'flatmate profiles'],
  },
  {
    id: 'family_stays',
    tab: 'family_stays',
    label: 'Family stays',
    eyebrow: 'Chapter two',
    title: 'Live with a family, eat like home.',
    lines: [
      'Private and shared rooms in homes where the host family lives on the premises.',
      'Every stay says up front whether home-cooked meals are included, extra or not offered.',
    ],
    cta: 'See family stays',
    noun: ['family stay', 'family stays'],
  },
  {
    id: 'entire_flats',
    tab: 'entire_flats',
    label: 'Entire flats',
    eyebrow: 'Chapter three',
    title: 'A whole flat, every cost on the table.',
    lines: [
      'Independent studios, 1BHKs and 2BHKs you rent in full.',
      'Rent, deposit, maintenance and any brokerage are itemised before you visit.',
    ],
    cta: 'Browse whole flats',
    noun: ['entire flat', 'entire flats'],
  },
];
