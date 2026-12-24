import { useTransform, type MotionValue } from 'framer-motion';

/**
 * Scene progress at which each chapter fades in, holds, and fades out. Neighbouring fade
 * windows overlap (0.29 to 0.37, 0.63 to 0.71) so the frame is never empty between chapters.
 */
const STOPS: number[][] = [
  [-0.2, -0.1, 0.29, 0.37],
  [0.29, 0.37, 0.63, 0.71],
  [0.63, 0.71, 1.1, 1.2],
];

/**
 * Scene progress where each chapter sits fully in view (for the rail and keyboard focus).
 * Each value must stay inside its chapter's hold window above, whatever the scene's length.
 */
export const CHAPTER_REST = [0.12, 0.5, 0.9];

/** Motion values for chapter `index` of a pinned scene. Transform and opacity only. */
export function useChapterMotion(progress: MotionValue<number>, index: number) {
  const stops = STOPS[index] ?? STOPS[0];
  const opacity = useTransform(progress, stops, [0, 1, 1, 0]);
  const copyY = useTransform(progress, stops, [20, 0, 0, -20]);
  const deckY = useTransform(progress, stops, [32, 0, 0, -32]);
  const fan = useTransform(progress, [stops[1], stops[2]], [0.15, 1]);
  // Only the chapter on screen takes clicks; the others stay readable to assistive tech.
  const pointerEvents = useTransform(opacity, (v) => (v > 0.5 ? 'auto' : 'none'));
  const tick = useTransform(progress, [index / 3, (index + 1) / 3], [0, 1]);
  return { opacity, copyY, deckY, fan, pointerEvents, tick };
}
