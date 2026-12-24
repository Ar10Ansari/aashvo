import React from 'react';
import { Reveal } from '../motion';
import { CHAPTERS, type Chapter } from './chapters';
import { ChapterCopy } from './ChapterCopy';
import { CardDeck } from './CardDeck';
import { ChapterRow } from './ChapterRow';
import type { StoryData } from './useStoryData';

export interface StackedChaptersProps {
  data: StoryData;
  onOpen: (chapter: Chapter) => void;
  /** Phones: a swipeable row of compact panels, so listings stay close to the top. */
  compact: boolean;
}

/** Static layout (below the pin width, or reduced motion): chapters in normal flow. */
export const StackedChapters: React.FC<StackedChaptersProps> = ({ data, onOpen, compact }) => {
  if (compact) {
    return (
      <ul className="space-y-3">
        {CHAPTERS.map((chapter, index) => (
          <li key={chapter.id}>
            <Reveal delay={index * 0.06}>
              <ChapterRow chapter={chapter} data={data} onOpen={onOpen} />
            </Reveal>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="space-y-16 lg:space-y-24">
      {CHAPTERS.map((chapter) => (
        <li key={chapter.id}>
          <Reveal className="grid items-center gap-10 md:grid-cols-2 lg:gap-16">
            <ChapterCopy
              chapter={chapter}
              count={data.counts[chapter.id]}
              loading={data.loading}
              onOpen={onOpen}
            />
            <CardDeck chapter={chapter.id} data={data} className="mx-auto w-full max-w-md" />
          </Reveal>
        </li>
      ))}
    </ul>
  );
};
