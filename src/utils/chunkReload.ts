/**
 * Recovers a tab left open across a deploy. Vite fires `vite:preloadError` on
 * window when a hashed chunk can no longer be loaded. We reload to pick up the
 * new build, but at most once per window so a real outage cannot loop.
 */
export const CHUNK_RELOAD_KEY = 'aashvo:chunk-reload-at';
export const CHUNK_RELOAD_WINDOW_MS = 60_000;

function readLastReload(): number | null {
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_KEY);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function writeLastReload(timestamp: number): boolean {
  try {
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(timestamp));
    return true;
  } catch {
    return false;
  }
}

/** True when a reload is allowed now; records the attempt when it is. */
export function shouldReloadForChunkError(now: number = Date.now()): boolean {
  const last = readLastReload();
  // A future timestamp (clock change) must not block recovery forever.
  if (last !== null && now >= last && now - last < CHUNK_RELOAD_WINDOW_MS) return false;
  // Without storage we cannot prove we have not just reloaded, so do not reload.
  return writeLastReload(now);
}

let reloadPending = false;

/**
 * True from the moment the guard asks for a reload until the page is replaced.
 * Error boundaries read it to show nothing instead of flashing an error dialog.
 */
export function isChunkReloadPending(): boolean {
  return reloadPending;
}

export interface ChunkReloadGuardOptions {
  /** Injected in tests; defaults to a full page reload. */
  reload?: () => void;
  now?: () => number;
}

/** Installs the listener and returns a function that removes it. */
export function installChunkReloadGuard(options: ChunkReloadGuardOptions = {}): () => void {
  if (typeof window === 'undefined') return () => {};
  const reload = options.reload ?? (() => window.location.reload());
  const now = options.now ?? (() => Date.now());

  const onPreloadError = (event: Event) => {
    // Offline, the chunk is unreachable rather than stale: a reload would swap the
    // app for the browser's error page. Leave the event so the retry and the
    // error dialog handle it, and do not spend the one reload on it.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (!shouldReloadForChunkError(now())) return;
    // Stop Vite from rethrowing: the page is about to be replaced.
    event.preventDefault();
    reloadPending = true;
    reload();
  };

  window.addEventListener('vite:preloadError', onPreloadError);
  return () => {
    window.removeEventListener('vite:preloadError', onPreloadError);
    reloadPending = false;
  };
}
