import React, { useCallback } from 'react';
import { motion, useReducedMotion, useTransform, type MotionValue } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { PinnedScene, Reveal } from '../motion';
import type { Chapter } from './chapters';
import { PinnedChapters } from './PinnedChapters';
import { StackedChapters } from './StackedChapters';
import { CHAPTER_REST } from './useChapterMotion';
import { PIN_MIN_WIDTH, useMediaQuery } from './useMediaQuery';
import { useStoryData } from './useStoryData';

const SECTION_ID = 'ways-to-live';
/** A width no window reaches: tells PinnedScene to stay in normal flow. */
const NEVER_PIN = 100000;

/** A soft light that drifts across the pinned frame as the scene scrolls (transform only). */
const SceneGlow: React.FC<{ progress: MotionValue<number> }> = ({ progress }) => {
  const x = useTransform(progress, [0, 1], ['-18%', '22%']);
  const y = useTransform(progress, [0, 1], ['8%', '-10%']);
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute -right-40 -top-40 h-[44rem] w-[44rem] rounded-full bg-sand-400/10 blur-3xl"
      style={{ x, y }}
    />
  );
};

/**
 * Ways to live: three chapters (flatmates, family stays, entire flats) over real listings.
 * Pinned from 1024px; a normal stacked section below that and under reduced motion.
 */
export const WaysToLive: React.FC = () => {
  const data = useStoryData();
  const { setActiveTab } = useApp();
  const reduce = useReducedMotion();
  const wide = useMediaQuery(`(min-width: ${PIN_MIN_WIDTH}px)`);
  const roomy = useMediaQuery('(min-width: 640px)');
  // A frame shorter than 640px cannot hold a chapter, so short windows get the stacked layout.
  const tall = useMediaQuery('(min-height: 640px)');
  const pinned = wide && tall && !reduce;
  const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth';

  const open = useCallback(
    (chapter: Chapter) => {
      setActiveTab(chapter.tab);
      document.getElementById('discovery-section')?.scrollIntoView({ behavior });
    },
    [setActiveTab, behavior],
  );

  const seek = useCallback(
    (index: number) => {
      const el = document.getElementById(SECTION_ID);
      if (!el) return;
      const start = el.getBoundingClientRect().top + window.scrollY;
      const distance = el.offsetHeight - window.innerHeight;
      window.scrollTo({ top: start + distance * (CHAPTER_REST[index] ?? 0), behavior });
    },
    [behavior],
  );

  return (
    <PinnedScene
      id={SECTION_ID}
      aria-label="Ways to live"
      heightVh={340}
      minWidth={tall ? PIN_MIN_WIDTH : NEVER_PIN}
      className="on-dark bg-forest-900 text-ivory-50"
      frameClassName={pinned ? 'overflow-hidden bg-scene-light' : 'bg-scene-light'}
    >
      {(progress) =>
        pinned ? (
          <>
            <SceneGlow progress={progress} />
            <div className="pointer-events-none absolute inset-x-0 top-24 z-10">
              <div className="mx-auto max-w-7xl px-8 xl:px-12">
                <h2 className="eyebrow">Ways to live</h2>
              </div>
            </div>
            <PinnedChapters progress={progress} data={data} onOpen={open} onSeek={seek} />
          </>
        ) : (
          <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-20 xl:px-12">
            <Reveal className="mb-6 sm:mb-14">
              <p className="eyebrow">Ways to live</p>
              <h2 className="mt-3 text-title font-semibold text-ivory-50">
                Three ways to feel at home.
              </h2>
            </Reveal>
            <StackedChapters data={data} onOpen={open} compact={!roomy} />
          </div>
        )
      }
    </PinnedScene>
  );
};
