import type { Property } from '../types';

/**
 * The head of the document for one page. index.html holds the home page's values; a listing
 * or a profile opened by its own address replaces them while it is open, and closing it puts
 * the home values back. Crawlers that run no JavaScript still see the home head.
 */
export interface PageMeta {
  title: string;
  description: string;
  /** Path of the page, starting with "/". The canonical and social URLs are built from it. */
  path: string;
  /** False keeps the page out of search results (a person's profile, a missing listing). */
  indexable: boolean;
}

const TEXT_TAGS = {
  description: [
    'meta[name="description"]',
    'meta[property="og:description"]',
    'meta[name="twitter:description"]',
  ],
  title: ['meta[property="og:title"]', 'meta[name="twitter:title"]'],
  url: ['link[rel="canonical"]', 'meta[property="og:url"]', 'meta[name="twitter:url"]'],
  robots: ['meta[name="robots"]'],
} as const;

const NO_INDEX = 'noindex, follow';

const valueAttribute = (el: Element) => (el instanceof HTMLLinkElement ? 'href' : 'content');

interface HomeHead {
  title: string;
  values: Map<Element, string | null>;
  /** The site's public origin, as index.html states it: preview hosts must not claim it. */
  origin: string;
}

let home: HomeHead | null = null;

function rememberHome(): HomeHead {
  if (home) return home;
  const values = new Map<Element, string | null>();
  for (const selector of Object.values(TEXT_TAGS).flat()) {
    const el = document.head.querySelector(selector);
    if (el) values.set(el, el.getAttribute(valueAttribute(el)));
  }
  let origin = window.location.origin;
  const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  try {
    if (canonical?.href) origin = new URL(canonical.href).origin;
  } catch {
    // A malformed canonical in index.html: fall back to the page's own origin.
  }
  home = { title: document.title, values, origin };
  return home;
}

function setAll(selectors: readonly string[], value: string): void {
  for (const selector of selectors) {
    const el = document.head.querySelector(selector);
    el?.setAttribute(valueAttribute(el), value);
  }
}

/** Shows `meta` in the document head, or puts the home page's head back when given null. */
export function setPageMeta(meta: PageMeta | null): void {
  if (typeof document === 'undefined') return;
  const base = rememberHome();
  if (!meta) {
    document.title = base.title;
    base.values.forEach((value, el) => {
      if (value === null) el.removeAttribute(valueAttribute(el));
      else el.setAttribute(valueAttribute(el), value);
    });
    return;
  }
  document.title = meta.title;
  setAll(TEXT_TAGS.title, meta.title);
  setAll(TEXT_TAGS.description, meta.description);
  setAll(TEXT_TAGS.url, `${base.origin}${meta.path}`);
  const homeRobots = [...base.values].find(([el]) => el.matches(TEXT_TAGS.robots[0]))?.[1];
  setAll(TEXT_TAGS.robots, meta.indexable ? (homeRobots ?? 'index, follow') : NO_INDEX);
}

/** For tests: forget the remembered home head, so the next call reads the document afresh. */
export function resetPageMetaMemory(): void {
  home = null;
}

const ROOM_LABELS: Record<string, string> = {
  private_room: 'Private room',
  shared_room: 'Shared room',
  entire_flat: 'Entire flat',
};

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;

/**
 * Titles and area names are typed by the lister. A run of ten or more digits is treated
 * as a phone number and left out: a page title is copied into search results and previews.
 */
const withoutPhoneNumbers = (text: string) =>
  text
    .replace(/(?:\+?\d[\s().-]{0,3}){10,}/g, ' ')
    .replace(/\S+@\S+\.\S+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

const clipped = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/**
 * Title and description for a listing's own page, from the facts its public card already
 * shows: title, area, kind and rent. Never the address, the owner's name or free text.
 */
export function listingPageMeta(property: Property): PageMeta {
  const kind =
    property.category === 'family_stays'
      ? 'Family stay'
      : (ROOM_LABELS[property.roomType] ?? 'Home');
  const area = property.locality.includes(property.city)
    ? property.locality
    : `${property.locality}, ${property.city}`;
  const place = clipped(withoutPhoneNumbers(area), 60);
  const name = clipped(withoutPhoneNumbers(property.title), 70) || kind;
  return {
    title: `${name} | Aashvo`,
    description: `${kind} in ${place}, ${rupees(property.rent)} a month. See the details and enquire on Aashvo.`,
    path: `/listings/${property.id}`,
    indexable: property.status === 'active',
  };
}

/** A profile is a person: its page names nobody and stays out of search results. */
export function flatmatePageMeta(id: string): PageMeta {
  return {
    title: 'Flatmate profile | Aashvo',
    description: 'A flatmate profile on Aashvo, the rental and flatmate marketplace for India.',
    path: `/flatmates/${id}`,
    indexable: false,
  };
}

/** A detail page that is still loading, missing or failed to load. */
export function unavailablePageMeta(path: string, title: string): PageMeta {
  return {
    title: `${title} | Aashvo`,
    description: 'Aashvo is a rental and flatmate marketplace for India.',
    path,
    indexable: false,
  };
}
