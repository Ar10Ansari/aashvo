import React from 'react';
import { motion, useReducedMotion, useScroll, useSpring } from 'framer-motion';

export interface ScrollProgressProps {
  /**
   * Position, thickness and colour. Replaces the default, so pass all three: for example
   * "absolute inset-x-0 bottom-0 h-0.5 bg-sand-500" inside a fixed navbar.
   */
  className?: string;
}

const DEFAULT_CLASS = 'fixed inset-x-0 top-0 z-50 h-0.5 bg-forest-600';

/**
 * A thin bar that fills left to right with page scroll (scaleX on a spring, no React state).
 * Decorative: hidden from assistive tech, and not rendered at all under reduced motion.
 */
export const ScrollProgress: React.FC<ScrollProgressProps> = ({ className = DEFAULT_CLASS }) => {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 28, restDelta: 0.001 });
  if (reduce) return null;
  return (
    <motion.div
      aria-hidden="true"
      data-scroll-progress=""
      className={`pointer-events-none origin-left ${className}`}
      style={{ scaleX }}
    />
  );
};
