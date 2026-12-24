import React, { useRef, useState } from 'react';
import { useSpring, type MotionValue } from 'framer-motion';
import { Parallax, useSectionProgress } from '../motion';
import * as Layer from './landscapeLayers';

export interface ArchitecturalLandscapeProps {
  /** Scroll progress 0..1 through the hero. Without it the art follows its own position. */
  progress?: MotionValue<number>;
  className?: string;
}

// Back to front. Negative speeds lag behind the page (distance); positive ones lead it.
const LAYERS: ReadonlyArray<readonly [string, React.FC, number]> = [
  ['glow', Layer.GlowLayer, 0.4],
  ['sun', Layer.SunLayer, 1],
  ['far-hills', Layer.FarHillsLayer, -0.55],
  ['mid-ridge', Layer.MidRidgeLayer, -0.34],
  ['trees', Layer.TreesLayer, -0.3],
  ['house', Layer.HouseLayer, -0.2],
  ['foreground', Layer.ForegroundLayer, 0.12],
];

/**
 * Hero illustration in depth layers. Each layer drifts at its own speed as the hero scrolls
 * and the sun climbs behind the house. Decorative: hidden from assistive tech. Under reduced
 * motion the layers hold their composed positions.
 */
export const ArchitecturalLandscape: React.FC<ArchitecturalLandscapeProps> = ({
  progress,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const own = useSectionProgress(ref);
  const smooth = useSpring(progress ?? own, { stiffness: 120, damping: 30, restDelta: 0.001 });
  // Phones get a shorter travel: the art is smaller there, and light parallax reads better.
  const [range] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 34 : 64,
  );

  return (
    <div
      ref={ref}
      id="architectural-landscape"
      data-testid="hero-art"
      aria-hidden="true"
      // `.hero-scene` (index.css) holds the geometry: the height, the clip that lets the sun's
      // glow bloom up into the hero, and from lg the margin that seats the roof under the hubs.
      className={`relative w-full select-none pointer-events-none hero-scene h-44 sm:h-60 lg:h-[var(--scene-h)] ${className}`}
    >
      <Layer.SkyLayer />
      {LAYERS.map(([name, Art, speed]) => (
        <Parallax
          key={name}
          progress={smooth}
          speed={speed}
          range={range}
          className="absolute inset-0"
        >
          <Art />
        </Parallax>
      ))}
    </div>
  );
};
