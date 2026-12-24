import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { POPULAR_LOCALITIES } from '../../data/seedData';
import { Marquee, Reveal } from '../motion';

const MAX_NAMES = 16;

/** "DLF Phase 4, Gurugram" -> "DLF Phase 4": the strip reads better with short names. */
const shortName = (name: string) => name.split(',')[0].trim();

/** Unique, non-empty names in first-seen order. */
function unique(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const name = shortName(raw ?? '');
    const key = name.toLowerCase();
    // "All Localities" is the stored placeholder for "no area chosen", not a place.
    if (!name || key === 'all localities' || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/** Locality names from loaded listings and profiles; the popular list until data arrives. */
function useLocalityNames(): { names: string[]; live: boolean } {
  const { properties, flatmates } = useApp();
  return useMemo(() => {
    const fromListings = properties.filter((p) => p.status === 'active').map((p) => p.locality);
    const fromProfiles = flatmates.flatMap((f) => f.targetLocalities ?? []);
    const live = unique([...fromListings, ...fromProfiles]);
    if (live.length >= 4) return { names: live.slice(0, MAX_NAMES), live: true };
    const popular = unique(POPULAR_LOCALITIES.filter((name) => name !== 'All Localities'));
    return { names: popular.slice(0, MAX_NAMES), live: false };
  }, [properties, flatmates]);
}

/** A slow band of real locality names between sections. Pauses on hover and focus. */
export const LocalityMarquee: React.FC = () => {
  const { names, live } = useLocalityNames();
  if (names.length === 0) return null;
  return (
    <div className="border-y border-charcoal-900/10 bg-canvas py-10 sm:py-14">
      <Reveal className="mx-auto mb-5 max-w-7xl px-5 sm:mb-7 sm:px-8 xl:px-12">
        <p className="eyebrow">
          {live ? 'Where people are living and looking' : 'Popular localities'}
        </p>
      </Reveal>
      <Marquee label="Localities" duration={64} gap="2.25rem">
        {names.map((name, index) => (
          <React.Fragment key={name}>
            <span
              className={`whitespace-nowrap font-serif text-title font-medium ${
                index % 2 === 1 ? 'italic text-forest-700' : 'text-ink'
              }`}
            >
              {name}
            </span>
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-sand-500" />
          </React.Fragment>
        ))}
      </Marquee>
    </div>
  );
};
