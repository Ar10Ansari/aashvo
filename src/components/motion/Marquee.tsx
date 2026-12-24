import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export interface MarqueeProps {
  /** Real items (for example locality names from loaded data). */
  children: React.ReactNode;
  className?: string;
  /** Accessible name of the strip. */
  label: string;
  /** Seconds for one full loop: keep it slow. */
  duration?: number;
  /** Space between items, any CSS length. */
  gap?: string;
  reverse?: boolean;
  /** Fade both edges with a mask. */
  fade?: boolean;
}

/** The second copy only fills the loop: hidden from assistive tech and from the tab order. */
const setInert = (node: HTMLDivElement | null) => node?.setAttribute('inert', '');

const join = (...parts: Array<string | false | undefined>) => parts.filter(Boolean).join(' ');

/**
 * A slow horizontal loop (CSS transform only). Pauses on hover and while focused; the strip is
 * a tab stop so keyboard users can pause it too. Under reduced motion: one static, wrapping row.
 * The loop starts only once the row has been measured, with as many copies as fill the strip.
 */
export const Marquee: React.FC<MarqueeProps> = ({
  children,
  className,
  label,
  duration = 48,
  gap = '2.5rem',
  reverse = false,
  fade = true,
}) => {
  const reduce = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const [copies, setCopies] = useState(0);

  useEffect(() => {
    const root = rootRef.current;
    const group = groupRef.current;
    if (reduce || !root || !group) return;
    const measure = () => {
      const width = group.getBoundingClientRect().width;
      setCopies(width > 0 ? Math.min(8, Math.ceil(root.clientWidth / width) + 1) : 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(group);
    return () => observer.disconnect();
  }, [reduce]);

  const looping = !reduce && copies >= 2;
  const vars = {
    '--marquee-gap': gap,
    '--marquee-duration': `${duration}s`,
    '--marquee-shift': `${-100 / Math.max(copies, 2)}%`,
  } as React.CSSProperties;

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={label}
      tabIndex={looping ? 0 : undefined}
      className={join(
        'marquee',
        !reduce && 'overflow-hidden',
        looping && fade && 'mask-fade-edges',
        className,
      )}
      style={vars}
    >
      <div
        className={join('marquee-track flex', !reduce && 'w-max', looping && 'animate-marquee')}
        style={looping && reverse ? { animationDirection: 'reverse' } : undefined}
      >
        <div
          ref={groupRef}
          className={join('marquee-group', reduce ? 'flex-wrap justify-center' : 'shrink-0')}
        >
          {children}
        </div>
        {looping &&
          Array.from({ length: copies - 1 }, (_, i) => (
            <div key={i} ref={setInert} aria-hidden="true" className="marquee-group shrink-0">
              {children}
            </div>
          ))}
      </div>
    </div>
  );
};
