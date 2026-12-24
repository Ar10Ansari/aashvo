import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}

/**
 * Reveal-on-scroll wrapper (spec: Motion). Transform and opacity only, 500ms, played once.
 * Renders a plain div when the user prefers reduced motion.
 * Kept for existing callers; new code uses `Reveal` and the other primitives in ./index.ts.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
  delay = 0,
  yOffset = 16,
}) => {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  // Fade plus a 16px rise, once, with no scale. `amount: 'some'` (not a ratio) so a block
  // taller than the viewport still reveals; the margin starts it just inside the fold.
  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some', margin: '0px 0px -48px 0px' }}
      transition={{
        duration: 0.5,
        delay,
        ease: APPLE_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};
