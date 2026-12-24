import React from 'react';
import { ArrowRight } from 'lucide-react';
import { CountUp, Magnetic } from '../motion';
import type { Chapter } from './chapters';

export interface ChapterCopyProps {
  chapter: Chapter;
  /** Live listings in this chapter; shown only once loaded and above zero. */
  count: number;
  loading: boolean;
  onOpen: (chapter: Chapter) => void;
  /** Called when the button takes focus, so a pinned scene can scroll its chapter into view. */
  onCtaFocus?: () => void;
}

const CTA =
  'inline-flex min-h-[48px] items-center gap-2 rounded-full bg-ivory-50 px-6 text-base font-semibold text-forest-950 shadow-soft press-scale transition-colors duration-200 ease-apple hover:bg-sand-200';

/** Left side of a chapter: eyebrow, title, two lines, live count and the tab-switching button. */
export const ChapterCopy: React.FC<ChapterCopyProps> = (props) => {
  const { chapter, count, loading, onOpen, onCtaFocus } = props;
  return (
    <div className="max-w-xl">
      <p className="eyebrow">{chapter.eyebrow}</p>
      <h3 className="mt-4 font-serif text-title font-semibold text-ivory-50">{chapter.title}</h3>
      <p className="mt-4 text-lead text-ivory-100">{chapter.lines[0]}</p>
      <p className="mt-2 text-base text-ivory-200">{chapter.lines[1]}</p>
      <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Magnetic>
          <button
            type="button"
            data-testid={`ways-cta-${chapter.id}`}
            onClick={() => onOpen(chapter)}
            onFocus={onCtaFocus}
            className={CTA}
          >
            {chapter.cta}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </Magnetic>
        {!loading && count > 0 && (
          <p className="text-sm text-ivory-200">
            <CountUp value={count} className="font-semibold tabular-nums text-ivory-50" />{' '}
            {count === 1 ? chapter.noun[0] : chapter.noun[1]} live now
          </p>
        )}
      </div>
    </div>
  );
};
