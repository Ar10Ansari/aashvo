import React from 'react';
import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { APPLE_EASE } from './MotionPrimitives';

export interface StaggerProps {
  children: React.ReactNode;
  className?: string;
  /** Seconds between children (spec: 60ms). */
  gap?: number;
  /** Seconds before the first child. */
  delay?: number;
}

export interface StaggerItemProps {
  children: React.ReactNode;
  className?: string;
  /** Rise distance in px. */
  y?: number;
}

const itemVariants: Variants = {
  hidden: (y: number) => ({ opacity: 0, y }),
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: APPLE_EASE } },
};

/** Reveals its StaggerItem children one after another when the group enters view, once. */
export const Stagger: React.FC<StaggerProps> = ({ children, className, gap = 0.06, delay = 0 }) => {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 'some', margin: '0px 0px -48px 0px' }}
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: gap, delayChildren: delay } },
      }}
    >
      {children}
    </motion.div>
  );
};

/** One child of a Stagger. Outside a Stagger it simply renders visible. */
export const StaggerItem: React.FC<StaggerItemProps> = ({ children, className, y = 24 }) => {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} variants={itemVariants} custom={y}>
      {children}
    </motion.div>
  );
};
