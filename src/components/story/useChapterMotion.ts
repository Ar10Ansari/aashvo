import { useTransform, type MotionValue } from 'framer-motion';

/** Scene progress at which each chapter fades in, holds, and fades out. */
const STOPS: number[][] = [
  [-0.2, -0.1, 0.27, 0.33],
  [0.33, 0.4, 0.6, 0.66],
  [0.66, 0.73, 1.1, 1.2],
];

/** Scene progress where each chapter sits fully in view (for the rail and keyboard focus). */
export const CHAPTER_REST = [0.12, 0.5, 0.9];

/** Motion values for chapter `index` of a pinned scene. Transform and opacity only. */
export function useChapterMotion(progress: MotionValue<number>, index: number) {
  const stops = STOPS[index] ?? STOPS[0];
  const opacity = useTransform(progress, stops, [0, 1, 1, 0]);
  const copyY = useTransform(progress, stops, [36, 0, 0, -36]);
  const deckY = useTransform(progress, stops, [72, 0, 0, -72]);
  const deckScale = useTransform(progress, stops, [0.94, 1, 1, 0.97]);
  const fan = useTransform(progress, [stops[1], stops[2]], [0.15, 1]);
  // Only the chapter on screen takes clicks; the others stay readable to assistive tech.
  const pointerEvents = useTransform(opacity, (v) => (v > 0.5 ? 'auto' : 'none'));
  const tick = useTransform(progress, [index / 3, (index + 1) / 3], [0, 1]);
  return { opacity, copyY, deckY, deckScale, fan, pointerEvents, tick };
}
