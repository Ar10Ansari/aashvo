import React from 'react';
import { motion, type MotionValue } from 'framer-motion';
import { CHAPTERS, type Chapter } from './chapters';
import { ChapterCopy } from './ChapterCopy';
import { CardDeck } from './CardDeck';
import type { StoryData } from './useStoryData';
import { useChapterMotion } from './useChapterMotion';

export interface PinnedChaptersProps {
  progress: MotionValue<number>;
  data: StoryData;
  onOpen: (chapter: Chapter) => void;
  /** Scrolls the page so chapter `index` is the one on screen. */
  onSeek: (index: number) => void;
  /** The scene's eyebrow and title, held still above the changing chapter copy. */
  header?: React.ReactNode;
}

interface LayerProps extends PinnedChaptersProps {
  chapter: Chapter;
  index: number;
}

// min-w-0 lets a layer shrink to its column; truncated card text would otherwise widen it.
const CELL = 'col-start-1 row-start-1 min-w-0';

const CopyLayer: React.FC<LayerProps> = ({ progress, data, onOpen, onSeek, chapter, index }) => {
  const { opacity, copyY, pointerEvents } = useChapterMotion(progress, index);
  return (
    <motion.div className={CELL} style={{ opacity, y: copyY, pointerEvents }}>
      <ChapterCopy
        chapter={chapter}
        count={data.counts[chapter.id]}
        loading={data.loading}
        onOpen={onOpen}
        onCtaFocus={() => opacity.get() < 0.9 && onSeek(index)}
      />
    </motion.div>
  );
};

const DeckSlot: React.FC<LayerProps> = ({ progress, data, chapter, index }) => {
  const { opacity, deckY, fan } = useChapterMotion(progress, index);
  return (
    <motion.div className={`${CELL} self-center pointer-events-none`} style={{ opacity, y: deckY }}>
      <CardDeck chapter={chapter.id} data={data} fan={fan} />
    </motion.div>
  );
};

const RailTick: React.FC<LayerProps> = ({ progress, onSeek, chapter, index }) => {
  const { tick } = useChapterMotion(progress, index);
  return (
    <li>
      <button
        type="button"
        onClick={() => onSeek(index)}
        aria-label={`Show chapter ${index + 1}: ${chapter.label}`}
        className="group flex min-h-[44px] w-11 items-center justify-center rounded-full"
      >
        <span className="relative block h-12 w-0.5 overflow-hidden rounded-full bg-ivory-50/25 transition-colors duration-200 ease-apple group-hover:bg-ivory-50/45">
          <motion.span
            className="absolute inset-0 origin-top bg-sand-300"
            style={{ scaleY: tick }}
          />
        </span>
      </button>
    </li>
  );
};

/** The pinned layout: copy on the left, a deck of real cards on the right, a three-tick rail. */
export const PinnedChapters: React.FC<PinnedChaptersProps> = ({ header, ...props }) => {
  const layers = CHAPTERS.map((chapter, index) => ({ ...props, chapter, index }));
  return (
    <div className="relative mx-auto flex h-full w-full max-w-7xl items-center px-8 pb-10 pt-24 xl:px-12">
      <div className="grid w-full grid-cols-12 items-center gap-x-8">
        <nav aria-label="Chapters" className="col-span-1">
          <ol className="flex flex-col items-center gap-1">
            {layers.map((layer) => (
              <RailTick key={layer.chapter.id} {...layer} />
            ))}
          </ol>
        </nav>
        <div className="col-span-6 min-w-0">
          {header && <div className="mb-8 xl:mb-10">{header}</div>}
          <div className="grid grid-cols-1 items-center">
            {layers.map((layer) => (
              <CopyLayer key={layer.chapter.id} {...layer} />
            ))}
          </div>
        </div>
        <div className="col-span-5 grid grid-cols-1">
          {layers.map((layer) => (
            <DeckSlot key={layer.chapter.id} {...layer} />
          ))}
        </div>
      </div>
    </div>
  );
};
