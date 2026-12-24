import React from 'react';
import { motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion';
import type { ChapterId } from './chapters';
import type { StoryData } from './useStoryData';
import { FlatmateStoryCard } from './FlatmateStoryCard';
import { PropertyStoryCard } from './PropertyStoryCard';

interface DeckCard {
  key: string;
  node: React.ReactNode;
}

/** The chapter's real cards, front card first. */
function cardsFor(chapter: ChapterId, data: StoryData): DeckCard[] {
  if (chapter === 'flatmates') {
    return data.flatmates.map((f) => ({ key: f.id, node: <FlatmateStoryCard flatmate={f} /> }));
  }
  const family = chapter === 'family_stays';
  const list = family ? data.familyStays : data.entireFlats;
  return list.map((p) => ({ key: p.id, node: <PropertyStoryCard property={p} family={family} /> }));
}

const EMPTY_COPY: Record<ChapterId, string> = {
  flatmates: 'No flatmate profiles are live right now. New ones appear here as people join.',
  family_stays: 'No family stays are live right now. New homes appear here as hosts list them.',
  entire_flats: 'No entire flats are live right now. New flats appear here as owners list them.',
};

/** One card in the deck. Back cards peek above the front one and fan out as `fan` goes 0..1. */
const DeckLayer: React.FC<{
  index: number;
  fan?: MotionValue<number>;
  children: React.ReactNode;
}> = ({ index, fan, children }) => {
  const still = useMotionValue(1);
  const amount = fan ?? still;
  const rotate = useTransform(amount, (v) => (fan ? index * 3.5 * v : 0));
  const x = useTransform(amount, (v) => (fan ? index * 26 * v : 0));
  const scale = 1 - index * 0.05;
  return (
    <motion.li
      aria-hidden={index > 0 || undefined}
      className="col-start-1 row-start-1 min-w-0 origin-top [&>article]:h-full"
      style={{ zIndex: 10 - index, y: index * -16, scale, rotate, x }}
    >
      {children}
    </motion.li>
  );
};

/** One card in a cascade: all cards visible, offset left and right, settling as `fan` goes 0..1. */
const CascadeLayer: React.FC<{
  index: number;
  fan?: MotionValue<number>;
  children: React.ReactNode;
}> = ({ index, fan, children }) => {
  const still = useMotionValue(1);
  const amount = fan ?? still;
  const side = index % 2 === 1 ? 1 : -1;
  const x = useTransform(amount, (v) => side * 18 * (1 - v));
  const y = useTransform(amount, (v) => index * 22 * (1 - v));
  // Short viewports keep two cards so the pinned frame never clips the stack.
  const short = index === 2 ? '[@media(max-height:820px)]:lg:hidden' : '';
  return (
    <motion.li className={`${index % 2 === 1 ? 'lg:ml-10' : 'lg:mr-10'} ${short}`} style={{ x, y }}>
      {children}
    </motion.li>
  );
};

const PANEL = 'rounded-3xl border border-charcoal-900/10 bg-surface shadow-soft';

/** Placeholder with the deck's footprint while the marketplace loads. */
const DeckSkeleton: React.FC = () => (
  <div role="status" className={`${PANEL} p-5`}>
    <span className="sr-only">Loading listings</span>
    <div className="aspect-[16/9] rounded-2xl bg-ivory-300 motion-safe:animate-pulse" />
    <div className="mt-4 h-4 w-2/3 rounded-full bg-ivory-300 motion-safe:animate-pulse" />
    <div className="mt-2 h-4 w-1/3 rounded-full bg-ivory-300 motion-safe:animate-pulse" />
  </div>
);

/** Shown when a chapter has no live listings: the scene never renders an empty frame. */
const FAILED_COPY = 'We could not load these listings just now. Please try again in a moment.';

const DeckEmpty: React.FC<{ chapter: ChapterId; failed?: boolean }> = ({ chapter, failed }) => (
  <div className={`${PANEL} border-dashed px-6 py-10 text-center`}>
    <p className="mx-auto max-w-xs text-base text-charcoal-600">
      {failed ? FAILED_COPY : EMPTY_COPY[chapter]}
    </p>
  </div>
);

export interface CardDeckProps {
  chapter: ChapterId;
  data: StoryData;
  /** 0..1: how far the back cards fan out. Omit for a still deck. */
  fan?: MotionValue<number>;
  className?: string;
}

/** A deck of the chapter's real cards; a skeleton while loading, a note when there are none. */
export const CardDeck: React.FC<CardDeckProps> = ({ chapter, data, fan, className }) => {
  const cards = cardsFor(chapter, data);
  if (cards.length === 0) {
    return (
      <div className={className}>
        {data.loading ? (
          <DeckSkeleton />
        ) : (
          <DeckEmpty chapter={chapter} failed={data.failed?.[chapter]} />
        )}
      </div>
    );
  }
  // Flatmate cards are short, so all of them show; photo cards stack as a fanned deck.
  const cascade = chapter === 'flatmates';
  const Layer = cascade ? CascadeLayer : DeckLayer;
  const layout = cascade ? 'flex flex-col gap-4' : 'grid grid-cols-1 pt-8';
  return (
    <ul className={[layout, className].filter(Boolean).join(' ')}>
      {cards.map((card, index) => (
        <Layer key={card.key} index={index} fan={fan}>
          {card.node}
        </Layer>
      ))}
    </ul>
  );
};
