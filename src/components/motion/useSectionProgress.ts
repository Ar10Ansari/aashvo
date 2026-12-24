import type { RefObject } from 'react';
import { useScroll, type MotionValue } from 'framer-motion';

export type SectionProgressOffset = NonNullable<Parameters<typeof useScroll>[0]>['offset'];

/**
 * Scroll progress 0..1 through a section, as a MotionValue: nothing re-renders per frame.
 * Default range: 0 when the section's top meets the viewport bottom, 1 when its bottom
 * leaves the viewport top. For a pinned section pass ['start start', 'end end'].
 * The element behind `ref` must be rendered on mount.
 */
export function useSectionProgress(
  ref: RefObject<HTMLElement>,
  offset: SectionProgressOffset = ['start end', 'end start'],
): MotionValue<number> {
  const { scrollYProgress } = useScroll({ target: ref, offset });
  return scrollYProgress;
}
