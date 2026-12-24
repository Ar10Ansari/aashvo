import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import type { Flatmate, Property } from '../../types';
import { WaysToLive } from './WaysToLive';
import { LocalityMarquee } from './LocalityMarquee';
import { CHAPTERS } from './chapters';

const setActiveTab = vi.fn();
const app = {
  properties: [] as Property[],
  flatmates: [] as Flatmate[],
  isLoadingData: false,
  dataLoadFailures: { properties: false, flatmates: false },
  setActiveTab,
};

vi.mock('../../context/AppContext', () => ({ useApp: () => app }));

const flatmate = (id: string, name: string, localities: string[]) =>
  ({
    id,
    name,
    occupation: 'Designer',
    avatar: '',
    hasRoom: true,
    targetLocalities: localities,
    budgetMax: 24000,
    foodHabit: 'Vegetarian',
    sleepRoutine: 'Early Bird',
    cleanliness: 'Spotless',
  }) as Flatmate;

const listing = (id: string, title: string, locality: string, extra: Partial<Property>) =>
  ({
    id,
    title,
    locality,
    city: 'Pune',
    roomType: 'private_room',
    rent: 18000,
    brokerageFee: 0,
    bedrooms: 1,
    images: [],
    status: 'active',
    ...extra,
  }) as Property;

beforeEach(() => {
  setActiveTab.mockClear();
  app.isLoadingData = false;
  app.dataLoadFailures = { properties: false, flatmates: false };
  app.flatmates = [flatmate('f1', 'Aarav Malhotra', ['Baner', 'Aundh'])];
  app.properties = [
    listing('p1', 'Room with a host family', 'Kothrud', {
      category: 'family_stays',
      mealsOffered: 'included',
    }),
    listing('p2', 'Sunlit 2BHK', 'Viman Nagar', { roomType: 'entire_flat' }),
    listing('p3', 'Paused flat', 'Hidden Colony', { roomType: 'entire_flat', status: 'paused' }),
  ];
});

/**
 * jsdom reports every media query as unmatched (the phone layout); this sizes the window.
 * Only min-width and min-height queries can match; a height of 0 is a window too short to pin.
 */
function widen(width: number, height = 0) {
  const original = window.matchMedia;
  const reaches = (query: string, side: 'width' | 'height', size: number) => {
    const min = new RegExp(`min-${side}:\\s*(\\d+)px`).exec(query);
    return min !== null && Number(min[1]) <= size;
  };
  window.matchMedia = ((query: string) => ({
    ...original(query),
    matches: reaches(query, 'width', width) || reaches(query, 'height', height),
  })) as typeof window.matchMedia;
  return () => {
    window.matchMedia = original;
  };
}

const SCENE_TITLE = 'Three ways to feel at home.';

const scene = () => screen.getByRole('region', { name: 'Ways to live' });

/** Text of every heading at one level inside the scene, in document order. */
const headingsAt = (level: number) =>
  within(scene())
    .getAllByRole('heading', { level })
    .map((heading) => heading.textContent);

describe('WaysToLive', () => {
  it('lists three tappable chapters with live counts on phones', () => {
    render(<WaysToLive />);
    const region = screen.getByRole('region', { name: 'Ways to live' });
    expect(region.getAttribute('data-pinned')).toBe('false');
    expect(within(region).getAllByRole('button')).toHaveLength(3);
    const row = (id: string) => within(region).getByTestId(`ways-cta-${id}`).textContent;
    expect(row('flatmates')).toContain('1 flatmate profile live');
    expect(row('family_stays')).toContain('1 family stay live');
    // The paused flat is not counted.
    expect(row('entire_flats')).toContain('1 entire flat live');
  });

  it('opens the matching discovery tab from a chapter', () => {
    render(<WaysToLive />);
    fireEvent.click(screen.getByTestId('ways-cta-family_stays'));
    expect(setActiveTab).toHaveBeenCalledWith('family_stays');
    fireEvent.click(screen.getByTestId('ways-cta-entire_flats'));
    expect(setActiveTab).toHaveBeenLastCalledWith('entire_flats');
  });

  it('is marked as a dark surface, which the navbar reads to switch to its dark glass', () => {
    render(<WaysToLive />);
    expect(scene().getAttribute('data-nav-tone')).toBe('dark');
  });
});

describe.each([
  { layout: 'phone rows', width: 0, height: 0 },
  { layout: 'cards from 640px wide', width: 640, height: 640 },
  { layout: 'cards on a wide window too short to pin', width: 1024, height: 639 },
])('WaysToLive stacked layout: $layout', ({ width, height }) => {
  beforeEach(() => widen(width, height));

  it('stays in normal flow under exactly one level-2 heading', () => {
    render(<WaysToLive />);
    expect(scene().getAttribute('data-pinned')).toBe('false');
    expect(headingsAt(2)).toEqual([SCENE_TITLE]);
  });
});

describe('WaysToLive from 1024px wide and 640px tall (pinned scene)', () => {
  beforeEach(() => widen(1024, 640));

  it('pins the scene under exactly one level-2 heading, with chapter titles at level 3', () => {
    render(<WaysToLive />);
    expect(scene().getAttribute('data-pinned')).toBe('true');
    expect(headingsAt(2)).toEqual([SCENE_TITLE]);
    expect(headingsAt(3)).toEqual(CHAPTERS.map((chapter) => chapter.title));
  });

  it('keeps the dark-surface mark the navbar reads while pinned', () => {
    render(<WaysToLive />);
    expect(scene().getAttribute('data-nav-tone')).toBe('dark');
  });
});

describe('WaysToLive from 640px (stacked chapters with real cards)', () => {
  let restore: () => void;
  beforeEach(() => {
    restore = widen(640);
    return () => restore();
  });

  it('shows cards built from loaded data only', () => {
    render(<WaysToLive />);
    expect(screen.getByText('Aarav Malhotra')).toBeTruthy();
    expect(screen.getByText('Has Room')).toBeTruthy();
    expect(screen.getByText('Room with a host family')).toBeTruthy();
    expect(screen.getByText('Meals included')).toBeTruthy();
    expect(screen.getByText('Sunlit 2BHK')).toBeTruthy();
    expect(screen.getAllByText('Zero brokerage')).toHaveLength(1);
    expect(screen.queryByText('Paused flat')).toBeNull();
  });

  it('explains an empty chapter instead of leaving a gap', () => {
    app.flatmates = [];
    app.properties = [];
    render(<WaysToLive />);
    expect(screen.getByText(/No flatmate profiles are live right now/)).toBeTruthy();
    expect(screen.getByText(/No family stays are live right now/)).toBeTruthy();
    expect(screen.getByText(/No entire flats are live right now/)).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it('does not claim a chapter is empty when its listings failed to load', () => {
    app.flatmates = [];
    app.dataLoadFailures = { properties: false, flatmates: true };
    render(<WaysToLive />);
    expect(screen.queryByText(/No flatmate profiles are live right now/)).toBeNull();
    expect(screen.getByText(/could not load these listings/)).toBeTruthy();
  });

  it('keeps the "All Localities" placeholder out of the locality band', () => {
    app.flatmates = [
      flatmate('f1', 'Aarav Malhotra', ['All Localities', 'Baner', 'Aundh', 'Wakad']),
    ];
    render(<LocalityMarquee />);
    expect(screen.queryByText('All Localities')).toBeNull();
    expect(screen.getByText('Baner')).toBeTruthy();
  });

  it('shows placeholders while the marketplace loads', () => {
    app.flatmates = [];
    app.properties = [];
    app.isLoadingData = true;
    render(<WaysToLive />);
    expect(screen.getAllByRole('status')).toHaveLength(3);
    expect(screen.queryByText(/live right now/)).toBeNull();
  });
});

describe('LocalityMarquee', () => {
  it('lists locality names from loaded listings and profiles', () => {
    render(<LocalityMarquee />);
    const strip = screen.getByRole('group', { name: 'Localities' });
    for (const name of ['Kothrud', 'Viman Nagar', 'Baner', 'Aundh']) {
      expect(within(strip).getByText(name)).toBeTruthy();
    }
    // Paused listings do not contribute a name.
    expect(within(strip).queryByText('Hidden Colony')).toBeNull();
    expect(screen.getByText('Where people are living and looking')).toBeTruthy();
  });

  it('falls back to the popular localities until data arrives', () => {
    app.flatmates = [];
    app.properties = [];
    render(<LocalityMarquee />);
    const strip = screen.getByRole('group', { name: 'Localities' });
    expect(within(strip).getByText('Koramangala')).toBeTruthy();
    expect(within(strip).queryByText('All Localities')).toBeNull();
    expect(screen.getByText('Popular localities')).toBeTruthy();
  });
});
