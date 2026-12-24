import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { animate, useInView, useReducedMotion } from 'framer-motion';
import { APPLE_EASE } from './MotionPrimitives';

export interface CountUpProps {
  /** The real figure to land on (whole number, from loaded data or a product fact). */
  value: number;
  /** Starting figure. */
  from?: number;
  /** Seconds. */
  duration?: number;
  /** Formats each whole number. Default: en-IN grouping. */
  format?: (n: number) => string;
  className?: string;
}

const groupDigits = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const defaultFormat = (n: number) => groupDigits.format(n);

/** True when any part of the node is inside the viewport right now. */
function isOnScreen(node: Element): boolean {
  const rect = node.getBoundingClientRect();
  return rect.bottom > 0 && rect.top < window.innerHeight && rect.height > 0;
}

/**
 * Counts from `from` to `value` when first seen, once. React renders the final figure, so that
 * is what shows under reduced motion, without layout (tests) or if the animation never runs.
 * Frames are written straight to the text node: no React state per frame.
 */
export const CountUp: React.FC<CountUpProps> = ({
  value,
  from = 0,
  duration = 1.4,
  format,
  className,
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const formatRef = useRef(format ?? defaultFormat);
  formatRef.current = format ?? defaultFormat;
  const valueRef = useRef(value);
  valueRef.current = value;
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, amount: 'some' });

  // Already on screen: show the start figure before paint so the final one never flashes.
  useLayoutEffect(() => {
    const node = ref.current;
    if (node && !reduce && from !== value && isOnScreen(node)) {
      node.textContent = formatRef.current(from);
    }
  }, [reduce, from, value]);

  useEffect(() => {
    const node = ref.current;
    if (!node || reduce || !inView || from === value) return;
    if (node.getBoundingClientRect().height === 0) return;
    let shown = from;
    node.textContent = formatRef.current(from);
    const controls = animate(from, value, {
      duration,
      ease: APPLE_EASE,
      onUpdate: (latest) => {
        const whole = Math.round(latest);
        if (whole === shown) return;
        shown = whole;
        node.textContent = formatRef.current(whole);
      },
    });
    return () => {
      // Stopped early (unmount, new value, reduced motion): never leave a part-way figure.
      controls.stop();
      node.textContent = formatRef.current(valueRef.current);
    };
  }, [inView, reduce, from, value, duration]);

  return (
    <span ref={ref} className={['tabular-nums', className].filter(Boolean).join(' ')}>
      {(format ?? defaultFormat)(value)}
    </span>
  );
};
