import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_FLATMATES, SEED_PROPERTIES } from '../data/seedData';
import type { Property } from '../types';
import {
  flatmatePageMeta,
  listingPageMeta,
  resetPageMetaMemory,
  setPageMeta,
  unavailablePageMeta,
} from '../utils/pageMeta';

const HOME_TITLE = 'Aashvo: Flatmates, Family Stays & Rental Flats in India';
const HOME_DESCRIPTION = 'Aashvo is a rental and flatmate marketplace for India.';
const HOME_ROBOTS = 'index, follow, max-image-preview:large';

/** The tags index.html ships, with the public origin the site is known by. */
const writeHomeHead = () => {
  document.title = HOME_TITLE;
  document.head.innerHTML = `
    <meta name="description" content="${HOME_DESCRIPTION}" />
    <link rel="canonical" href="https://aashvo.example/" />
    <meta name="robots" content="${HOME_ROBOTS}" />
    <meta property="og:url" content="https://aashvo.example/" />
    <meta property="og:title" content="${HOME_TITLE}" />
    <meta property="og:description" content="${HOME_DESCRIPTION}" />
    <meta property="og:image" content="https://aashvo.example/cover.jpg" />
    <meta name="twitter:url" content="https://aashvo.example/" />
    <meta name="twitter:title" content="${HOME_TITLE}" />
    <meta name="twitter:description" content="${HOME_DESCRIPTION}" />`;
};

const tag = (selector: string) => {
  const el = document.head.querySelector(selector);
  return el?.getAttribute(el.tagName === 'LINK' ? 'href' : 'content');
};

const head = () => ({
  title: document.title,
  description: tag('meta[name="description"]'),
  canonical: tag('link[rel="canonical"]'),
  robots: tag('meta[name="robots"]'),
  ogUrl: tag('meta[property="og:url"]'),
  ogTitle: tag('meta[property="og:title"]'),
  ogDescription: tag('meta[property="og:description"]'),
  ogImage: tag('meta[property="og:image"]'),
  twitterUrl: tag('meta[name="twitter:url"]'),
  twitterTitle: tag('meta[name="twitter:title"]'),
  twitterDescription: tag('meta[name="twitter:description"]'),
});

const listing = (fields: Partial<Property> = {}): Property => ({
  ...SEED_PROPERTIES[0],
  id: 'prop-meta',
  title: 'Sunny room near the metro',
  locality: 'Saket, Delhi',
  city: 'Delhi',
  roomType: 'private_room',
  category: 'flats_rooms',
  rent: 22000,
  status: 'active',
  ...fields,
});

beforeEach(() => {
  writeHomeHead();
  resetPageMetaMemory();
});

afterEach(() => {
  document.head.innerHTML = '';
  resetPageMetaMemory();
});

describe('page metadata for a page opened by its own address', () => {
  it('shows a listing in every title, description and address tag, on the public origin', () => {
    setPageMeta(listingPageMeta(listing()));

    const title = 'Sunny room near the metro | Aashvo';
    const description =
      'Private room in Saket, Delhi, ₹22,000 a month. See the details and enquire on Aashvo.';
    const url = 'https://aashvo.example/listings/prop-meta';
    expect(head()).toEqual({
      title,
      description,
      canonical: url,
      robots: HOME_ROBOTS,
      ogUrl: url,
      ogTitle: title,
      ogDescription: description,
      // The cover image is the site's own: a listing's photos are not published this way.
      ogImage: 'https://aashvo.example/cover.jpg',
      twitterUrl: url,
      twitterTitle: title,
      twitterDescription: description,
    });
  });

  it('puts the home head back exactly as index.html had it', () => {
    const before = head();
    setPageMeta(listingPageMeta(listing()));
    setPageMeta(flatmatePageMeta('fm-1'));

    setPageMeta(null);

    expect(head()).toEqual(before);
  });

  it('names the kind of home and adds the city when the area does not include it', () => {
    const describe = (fields: Partial<Property>) => listingPageMeta(listing(fields)).description;

    expect(describe({ roomType: 'entire_flat' })).toMatch(/^Entire flat in Saket, Delhi, /);
    expect(describe({ roomType: 'shared_room' })).toMatch(/^Shared room in /);
    expect(describe({ category: 'family_stays' })).toMatch(/^Family stay in /);
    expect(describe({ locality: 'Indiranagar', city: 'Bengaluru' })).toMatch(
      /^Private room in Indiranagar, Bengaluru, /,
    );
    expect(describe({ rent: 125000 })).toContain('₹1,25,000 a month');
  });

  it('never publishes the address, the owner, the description or a phone number', () => {
    const meta = listingPageMeta(
      listing({
        title: 'Room in Saket call 98765 43210 now',
        addressShort: 'B-42 Secret Lane',
        pincode: '110017',
        providerName: 'Private Owner',
        providerContact: '+91 91234 56789',
        description: 'Ring 9123456789 after six.',
      }),
    );
    const published = `${meta.title} ${meta.description} ${meta.path}`;

    expect(meta.title).toBe('Room in Saket call now | Aashvo');
    for (const secret of [
      'Secret Lane',
      '110017',
      'Private Owner',
      '91234',
      '9123456789',
      '98765',
    ]) {
      expect(published).not.toContain(secret);
    }
  });

  it('cuts a very long title short and falls back to the kind of home for an empty one', () => {
    const long = listingPageMeta(listing({ title: 'Bright '.repeat(40) }));
    expect(long.title.length).toBeLessThanOrEqual('…'.length + 70 + ' | Aashvo'.length);
    expect(long.title.endsWith('… | Aashvo')).toBe(true);

    expect(listingPageMeta(listing({ title: '9876543210' })).title).toBe('Private room | Aashvo');
  });

  it('keeps a listing that is not live out of search results', () => {
    setPageMeta(listingPageMeta(listing({ status: 'paused' })));
    expect(head().robots).toBe('noindex, follow');
  });

  it('says nothing about the person on a flatmate page and keeps it out of search results', () => {
    const flatmate = SEED_FLATMATES[0];
    setPageMeta(flatmatePageMeta(flatmate.id));

    const shown = head();
    expect(shown.title).toBe('Flatmate profile | Aashvo');
    expect(shown.robots).toBe('noindex, follow');
    expect(shown.canonical).toBe(`https://aashvo.example/flatmates/${flatmate.id}`);
    const text = Object.values(shown).join(' ');
    for (const personal of [flatmate.name, flatmate.occupation, String(flatmate.age)]) {
      expect(text).not.toContain(personal);
    }
  });

  it('keeps a page that is loading, missing or failed out of search results', () => {
    setPageMeta(unavailablePageMeta('/listings/nope', "We couldn't find this listing"));

    expect(head().title).toBe("We couldn't find this listing | Aashvo");
    expect(head().robots).toBe('noindex, follow');
    expect(head().canonical).toBe('https://aashvo.example/listings/nope');
  });
});
