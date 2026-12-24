import React from 'react';
import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { APPLE_EASE } from './MotionPrimitives';

type TextRevealTag = 'h1' | 'h2' | 'h3' | 'p' | 'div' | 'span';

export interface TextRevealProps {
  /** A string (split on "\n" into lines) or one entry per line. */
  text: string | string[];
  as?: TextRevealTag;
  /** 'line' keeps each line as one text node; 'word' splits words (a screen-reader copy is added). */
  by?: 'line' | 'word';
  className?: string;
  /** Extra classes per line, by index (for example an italic second line). */
  lineClassNames?: string[];
  id?: string;
  /** Seconds before the first unit. */
  delay?: number;
  /** Seconds between units. Defaults: 0.09 per line, 0.035 per word. */
  stagger?: number;
  /** 'view' plays once on entering view; 'mount' plays immediately (first screen). */
  trigger?: 'view' | 'mount';
}

const tags = {
  h1: motion.h1,
  h2: motion.h2,
  h3: motion.h3,
  p: motion.p,
  div: motion.div,
  span: motion.span,
} as const;

const unit: Variants = {
  hidden: { y: '110%' },
  show: { y: 0, transition: { duration: 0.7, ease: APPLE_EASE } },
};

/** Headline lines or words slide up out of a mask, staggered. Plain text under reduced motion. */
export const TextReveal: React.FC<TextRevealProps> = ({
  text,
  as = 'h2',
  by = 'line',
  className,
  lineClassNames = [],
  id,
  delay = 0,
  stagger,
  trigger = 'view',
}) => {
  const reduce = useReducedMotion();
  const lines = Array.isArray(text) ? text : text.split('\n');
  const lineClass = (i: number) => ['block', lineClassNames[i]].filter(Boolean).join(' ');

  if (reduce) {
    const Tag = as;
    return (
      <Tag id={id} className={className}>
        {lines.map((line, i) => (
          <React.Fragment key={i}>
            {i > 0 && ' '}
            <span className={lineClass(i)}>{line}</span>
          </React.Fragment>
        ))}
      </Tag>
    );
  }

  const MotionTag = tags[as];
  const gap = stagger ?? (by === 'word' ? 0.035 : 0.09);
  const play =
    trigger === 'mount'
      ? { animate: 'show' }
      : { whileInView: 'show', viewport: { once: true, amount: 'some' as const } };

  return (
    <MotionTag
      id={id}
      className={className}
      initial="hidden"
      {...play}
      variants={{
        hidden: {},
        show: { transition: { staggerChildren: gap, delayChildren: delay } },
      }}
    >
      {by === 'word' && <span className="sr-only">{lines.join(' ')}</span>}
      {lines.map((line, i) => (
        <React.Fragment key={i}>
          {i > 0 && ' '}
          <span className={lineClass(i)} aria-hidden={by === 'word' || undefined}>
            {by === 'line' ? (
              <span className="reveal-mask">
                <motion.span className="block" variants={unit}>
                  {line}
                </motion.span>
              </span>
            ) : (
              line.split(' ').map((word, w) => (
                <React.Fragment key={w}>
                  <span className="reveal-mask-inline">
                    <motion.span className="inline-block" variants={unit}>
                      {word}
                    </motion.span>
                  </span>{' '}
                </React.Fragment>
              ))
            )}
          </span>
        </React.Fragment>
      ))}
    </MotionTag>
  );
};
