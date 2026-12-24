import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { Chapter } from './chapters';
import { ThumbStrip } from './ThumbStrip';
import type { StoryData } from './useStoryData';

export interface ChapterRowProps {
  chapter: Chapter;
  data: StoryData;
  onOpen: (chapter: Chapter) => void;
}

/** Phone layout: one tappable row per chapter, with real photos and the live count. */
export const ChapterRow: React.FC<ChapterRowProps> = ({ chapter, data, onOpen }) => {
  const count = data.counts[chapter.id];
  const noun = count === 1 ? chapter.noun[0] : chapter.noun[1];
  return (
    <button
      type="button"
      data-testid={`ways-cta-${chapter.id}`}
      onClick={() => onOpen(chapter)}
      className="flex w-full items-center gap-3 rounded-3xl border border-ivory-50/10 bg-ivory-50/5 p-4 text-left press-scale transition-colors duration-200 ease-apple hover:bg-ivory-50/10"
    >
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-serif text-lg font-semibold text-ivory-50">{chapter.label}</span>
          {!data.loading && count > 0 && (
            <span className="text-caption font-semibold text-sand-300">
              {count.toLocaleString('en-IN')} <span className="sr-only">{noun} </span>live
            </span>
          )}
        </span>
        <span className="mt-1 block text-sm text-ivory-200">{chapter.title}</span>
      </span>
      <ThumbStrip chapter={chapter.id} data={data} />
      <ArrowRight className="h-5 w-5 shrink-0 text-sand-300" aria-hidden="true" />
    </button>
  );
};
