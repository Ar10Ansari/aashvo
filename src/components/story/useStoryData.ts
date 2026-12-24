import { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import type { Flatmate, Property } from '../../types';
import type { ChapterId } from './chapters';

export interface StoryData {
  loading: boolean;
  flatmates: Flatmate[];
  familyStays: Property[];
  entireFlats: Property[];
  /** Real totals of loaded, active listings per chapter. */
  counts: Record<ChapterId, number>;
  /** True when that chapter's listings could not be loaded: an empty deck is then not "none live". */
  failed?: Partial<Record<ChapterId, boolean>>;
}

/** How many cards a chapter's stack shows. */
export const STACK_SIZE = 3;

/** Splits loaded marketplace data into the three chapters, with the same rules as Discovery. */
export function useStoryData(): StoryData {
  const { properties, flatmates, isLoadingData, dataLoadFailures } = useApp();
  return useMemo(() => {
    const active = properties.filter((p) => p.status === 'active');
    const family = active.filter((p) => p.category === 'family_stays' || p.familyLivesOnProperty);
    const entire = active.filter((p) => p.roomType === 'entire_flat');
    return {
      loading: isLoadingData,
      flatmates: flatmates.slice(0, STACK_SIZE),
      familyStays: family.slice(0, STACK_SIZE),
      entireFlats: entire.slice(0, STACK_SIZE),
      counts: {
        flatmates: flatmates.length,
        family_stays: family.length,
        entire_flats: entire.length,
      },
      failed: {
        flatmates: dataLoadFailures.flatmates,
        family_stays: dataLoadFailures.properties,
        entire_flats: dataLoadFailures.properties,
      },
    };
  }, [properties, flatmates, isLoadingData, dataLoadFailures]);
}
