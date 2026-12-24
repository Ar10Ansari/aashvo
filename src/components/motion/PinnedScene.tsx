import React, { useCallback, useRef, useSyncExternalStore } from 'react';
import { useMotionValue, useReducedMotion, type MotionValue } from 'framer-motion';
import { useSectionProgress } from './useSectionProgress';

export interface PinnedSceneProps extends Omit<React.HTMLAttributes<HTMLElement>, 'children'> {
  /** Scroll length of the scene, in viewport heights. */
  heightVh?: number;
  /** Below this viewport width (px) the scene is not pinned: children render once, in flow. */
  minWidth?: number;
  /** Classes for the sticky frame (pinned) or the plain wrapper (static). */
  frameClassName?: string;
  /** Receives scroll progress 0..1 through the scene; a constant 1 when not pinned. */
  children: (progress: MotionValue<number>) => React.ReactNode;
}

/** True at or above `px` wide. Re-renders only when the breakpoint is crossed. */
function useMinWidth(px: number): boolean {
  const query = `(min-width: ${px}px)`;
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (px <= 0) return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [px, query],
  );
  return useSyncExternalStore(
    subscribe,
    () => px <= 0 || window.matchMedia(query).matches,
    () => true,
  );
}

/**
 * A tall section whose inner frame sticks to the viewport while the page scrolls through it.
 * Native sticky positioning: touch scrolling is never trapped. No ancestor may set
 * `overflow: hidden | auto | scroll`, or the frame will not stick.
 */
export const PinnedScene: React.FC<PinnedSceneProps> = ({
  heightVh = 300,
  minWidth = 0,
  className,
  frameClassName,
  style,
  children,
  ...rest
}) => {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const wide = useMinWidth(minWidth);
  const tracked = useSectionProgress(ref, ['start start', 'end end']);
  const complete = useMotionValue(1);
  const pinned = !reduce && wide;
  const frame = [pinned ? 'pinned-frame' : '', frameClassName].filter(Boolean).join(' ');

  return (
    <section
      {...rest}
      ref={ref}
      data-pinned={pinned}
      className={['pinned-scene', className].filter(Boolean).join(' ')}
      style={pinned ? { ...style, height: `${heightVh}vh` } : style}
    >
      <div className={frame || undefined}>{children(pinned ? tracked : complete)}</div>
    </section>
  );
};
