import { useEffect, useState } from 'react';

export type NavTone = 'light' | 'dark';

/** Sections with a dark background opt in with this attribute. */
const DARK_SELECTOR = '[data-nav-tone="dark"]';
/**
 * The observed area is the top edge of the viewport and nothing else: a bottom margin of
 * -100% collapses the root to a line at y=0. Percentages are resolved against the
 * observer's own root, so the line stays put when a phone's address bar grows or shrinks
 * the window, with no resize handling and no reading of window.innerHeight.
 */
const TOP_EDGE_ONLY = '0px 0px -100% 0px';

/**
 * Reports 'dark' while a `data-nav-tone="dark"` section covers the top edge of the
 * viewport, which is when the sticky bar sits wholly over it, so the bar can swap to its
 * light-on-dark colours.
 *
 * One IntersectionObserver does the work; a MutationObserver picks up sections that mount
 * later (lazy routes, Suspense).
 */
export function useNavTone(): NavTone {
  const [tone, setTone] = useState<NavTone>('light');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver !== 'function') return;

    const under = new Set<Element>();

    const publish = () => {
      under.forEach((el) => {
        if (!el.isConnected) under.delete(el);
      });
      setTone(under.size > 0 ? 'dark' : 'light');
    };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) under.add(entry.target);
          else under.delete(entry.target);
        });
        publish();
      },
      { rootMargin: TOP_EDGE_ONLY, threshold: 0 },
    );

    const observeAll = () => {
      // observe() is a no-op for an element that is already observed.
      document.querySelectorAll(DARK_SELECTOR).forEach((el) => observer.observe(el));
    };
    observeAll();

    // Lazily mounted sections: observe them when they arrive, forget them when they leave.
    let mutations: MutationObserver | null = null;
    if (typeof MutationObserver === 'function') {
      mutations = new MutationObserver(() => {
        observeAll();
        publish();
      });
      mutations.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      mutations?.disconnect();
      observer.disconnect();
    };
  }, []);

  return tone;
}
