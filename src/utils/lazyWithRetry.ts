import {
  createElement,
  lazy,
  useRef,
  type ComponentProps,
  type ComponentType,
  type FC,
} from 'react';

import { isChunkReloadPending } from './chunkReload';

type Factory<T extends ComponentType<any>> = () => Promise<{ default: T }>;

/** Never settles: keeps the Suspense fallback up until the pending reload lands. */
const untilReload = <T>(): Promise<T> => new Promise<T>(() => {});

/** Minimum gap between a failed import and the next attempt for that component. */
export const LAZY_RETRY_COOLDOWN_MS = 1000;

/**
 * Returns a loader that retries a failed import once, and never keeps a
 * rejection: after a failure the next call starts a fresh attempt.
 */
export function createRetryingLoader<T>(factory: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;

  return () => {
    if (pending) return pending;
    const attempt = factory()
      .catch(() => (isChunkReloadPending() ? untilReload<T>() : factory()))
      .catch((error: unknown) => {
        // The chunk guard is replacing the page: an error dialog would only flash.
        if (isChunkReloadPending()) return untilReload<T>();
        // Drop the cached rejection so a later attempt can succeed.
        if (pending === attempt) pending = null;
        throw error;
      });
    pending = attempt;
    return attempt;
  };
}

export type LazyWithRetryComponent<T extends ComponentType<any>> = FC<ComponentProps<T>> & {
  /** Warms the chunk without rendering. */
  preload: () => Promise<{ default: T }>;
};

/**
 * Drop-in for React.lazy (render it inside Suspense). React.lazy keeps a
 * rejected import for the life of the lazy component, so an error boundary
 * "Try again" can never recover. Here the import is retried once, and a render
 * that comes at least LAZY_RETRY_COOLDOWN_MS after a failure imports again.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: Factory<T>,
): LazyWithRetryComponent<T> {
  let loaded: T | null = null;
  const load = createRetryingLoader(() =>
    factory().then((module) => {
      loaded = module.default;
      return module;
    }),
  );
  let failedAt: number | null = null;
  const makeLazy = () =>
    lazy(() =>
      load().catch((error: unknown) => {
        failedAt = Date.now();
        throw error;
      }),
    );
  let current = makeLazy();

  const Retrying = ((props: ComponentProps<T>) => {
    // Once the chunk is here (an earlier render or `preload`), a new mount renders the
    // component itself: no Suspense fallback flashes up for a tick. Decided once per
    // mount, so a mounted component is never swapped for another type.
    const direct = useRef(loaded).current;
    if (direct) return createElement(direct as ComponentType<any>, props);
    // React re-renders a failed tree once by itself before giving up. Replacing
    // the lazy component straight away would turn that into an endless import
    // loop while the chunk is missing, so only a render after the cooldown
    // (in practice the user pressing "Try again") starts a new attempt.
    if (failedAt !== null && Date.now() - failedAt >= LAZY_RETRY_COOLDOWN_MS) {
      failedAt = null;
      current = makeLazy();
    }
    return createElement(current as ComponentType<any>, props);
  }) as LazyWithRetryComponent<T>;
  Retrying.displayName = 'LazyWithRetry';
  Retrying.preload = load;
  return Retrying;
}
