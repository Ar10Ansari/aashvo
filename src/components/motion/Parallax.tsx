import React, { useRef } from 'react';
import { motion, useReducedMotion, useTransform, type MotionValue } from 'framer-motion';
import { useSectionProgress } from './useSectionProgress';

export interface ParallaxProps {
  children?: React.ReactNode;
  className?: string;
  /** -1..1. Positive drifts up faster than the page (foreground), negative lags (background). */
  speed?: number;
  /** Travel in px each way at speed 1. */
  range?: number;
  /** Drive from a shared progress (for example a PinnedScene) instead of this layer's own position. */
  progress?: MotionValue<number>;
}

/** The moving layer: mounted only when motion is allowed, so it alone subscribes to scroll. */
const MovingLayer: React.FC<ParallaxProps> = ({
  children,
  className,
  speed = 0.2,
  range = 120,
  progress,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const own = useSectionProgress(ref);
  const travel = speed * range;
  const y = useTransform(progress ?? own, [0, 1], [travel, -travel]);
  return (
    <motion.div ref={ref} className={className} style={{ y }}>
      {children}
    </motion.div>
  );
};

/**
 * translateY tied to scroll progress through a motion value. Under reduced motion it is a
 * plain div with no scroll subscription.
 */
export const Parallax: React.FC<ParallaxProps> = (props) => {
  const reduce = useReducedMotion();
  if (reduce) return <div className={props.className}>{props.children}</div>;
  return <MovingLayer {...props} />;
};
