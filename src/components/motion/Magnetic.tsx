import React from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';

export interface MagneticProps {
  /** Usually one primary button or link. */
  children: React.ReactNode;
  className?: string;
  /** Fraction of the pointer's offset from the centre that the content follows. */
  strength?: number;
  /** Largest shift in px, each axis. */
  max?: number;
}

const SPRING = { stiffness: 220, damping: 18, mass: 0.4 };
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/**
 * Nudges its content toward a mouse pointer on a spring. Touch and pen never move it, and the
 * hit area stays put (the static wrapper takes the events; only the inner layer moves).
 */
export const Magnetic: React.FC<MagneticProps> = ({
  children,
  className,
  strength = 0.25,
  max = 10,
}) => {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, SPRING);
  const springY = useSpring(y, SPRING);
  const wrapper = ['inline-flex', className].filter(Boolean).join(' ');

  if (reduce) return <span className={wrapper}>{children}</span>;

  const follow = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (event.pointerType !== 'mouse') return;
    const rect = event.currentTarget.getBoundingClientRect();
    x.set(clamp((event.clientX - rect.left - rect.width / 2) * strength, max));
    y.set(clamp((event.clientY - rect.top - rect.height / 2) * strength, max));
  };
  const release = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <span className={wrapper} onPointerMove={follow} onPointerLeave={release}>
      <motion.span className="flex grow" style={{ x: springX, y: springY }}>
        {children}
      </motion.span>
    </span>
  );
};
