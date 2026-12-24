import React, { useCallback } from 'react';
import { useReducedMotion } from 'framer-motion';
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

/** A soft, still light in the top right of the pinned frame: one painted gradient, no filter. */
const SceneGlow: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0"
    style={{
      // sand-400 at low alpha, fading out well inside the frame.
      background:
        'radial-gradient(40rem 40rem at 88% 4%, rgb(217 185 140 / 0.12), transparent 70%)',
    }}
  />
);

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
      data-nav-tone="dark"
      heightVh={280}
      minWidth={tall ? PIN_MIN_WIDTH : NEVER_PIN}
      className="on-dark bg-forest-900 text-ivory-50"
      frameClassName={pinned ? 'overflow-hidden bg-scene-light' : 'bg-scene-light'}
    >
      {(progress) =>
        pinned ? (
          <>
            <SceneGlow />
            <PinnedChapters
              progress={progress}
              data={data}
              onOpen={open}
              onSeek={seek}
              header={
                // A running head, not a second headline: the chapter title below is the large
                // statement, so the scene's own title stays one quiet italic line.
                <>
                  <p className="eyebrow">Ways to live</p>
                  <h2 className="mt-2 text-headline font-normal italic text-ivory-200">
                    Three ways to feel at home.
                  </h2>
                </>
              }
            />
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
