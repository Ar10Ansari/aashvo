import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { APPLE_EASE } from './MotionPrimitives';

export interface RevealProps {
  children: React.ReactNode;
  className?: string;
  /** Seconds to wait after entering view. */
  delay?: number;
  /** Rise distance in px. */
  y?: number;
  /** Seconds. */
  duration?: number;
}

/** Fade plus a 24px rise when the block enters view, once. Final state under reduced motion. */
export const Reveal: React.FC<RevealProps> = ({
  children,
  className,
  delay = 0,
  y = 24,
  duration = 0.8,
}) => {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some', margin: '0px 0px -48px 0px' }}
      transition={{ duration, delay, ease: APPLE_EASE }}
    >
      {children}
    </motion.div>
  );
};
