import { useCallback, useSyncExternalStore } from 'react';

/** True while the media query matches. Re-renders only when the answer changes. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The width from which Ways to live pins. Keep equal to PinnedScene's `minWidth`. */
export const PIN_MIN_WIDTH = 1024;
