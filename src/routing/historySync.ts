import { parseRoute, routePath, sameRoute, type AppRoute } from '../utils/appRoutes';
import { decideSync } from './historyDecision';
import { readEntryState, withEntryState, type EntryState } from './entryState';

/**
 * Keeps the browser's history in step with what the app shows. This folder is the only
 * code that calls `window.history`.
 *
 * The app's state is the source of truth. After every change the entry is compared with
 * the state (`decideSync`) and history is pushed, stepped back or rewritten to match.
 * A Back or Forward by the visitor is the one case that goes the other way: the entry
 * they landed on says what the app should show.
 *
 * Invariants of an entry's state (`EntryState`):
 *  - `overlays` equals the number of overlays the app showed when the entry was written;
 *  - the `ownedBelow` entries under it were pushed by this app in this document, so
 *    stepping back that far never leaves the site;
 *  - a listing's or profile's address is always clean (no query, no hash), and carries
 *    the home address it was opened over in `home`.
 */
export interface SyncHost {
  /** How many overlays the app shows now (dialogs; a detail counts at least one). */
  level(): number;
  /** How many dialogs are open now. A detail's own dialog is one of them. */
  dialogs(): number;
  /** The page the app shows now. */
  route(): AppRoute;
  /** The discovery view as a query string, keeping other code's parameters of `search`. */
  homeQuery(search: string): string;
  /** Whether this path was looked up and holds nothing. */
  isDeadPath(path: string): boolean;
  /** Show this page. Must have taken effect when it returns. */
  showRoute(route: AppRoute): void;
  /** Ask the top dialog to close. Must have taken effect when it returns. */
  closeTopDialog(): void;
}

const ARRIVAL_MS = 400;
const QUERY_WRITE_MS = 300;

let host: SyncHost | null = null;
/** Index of the entry the app last settled on; tells Back from Forward. */
let lastIndex = 0;
/** Set while a `history.go()` issued here has not arrived yet. */
let pending: { timer: number } | null = null;
let queryTimer: number | null = null;
let idleWaiters: Array<() => void> = [];

const isOwnedPath = (pathname: string) => parseRoute(pathname).kind !== 'home';

/** History calls can throw (Safari limits how often an address may be rewritten). */
function write(method: 'pushState' | 'replaceState', entry: EntryState, url: string): boolean {
  try {
    window.history[method](withEntryState(window.history.state, entry), '', url);
    return true;
  } catch {
    return false;
  }
}

function setScrollRestoration(mode: 'auto' | 'manual'): void {
  try {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = mode;
  } catch {
    // Not supported here: the browser keeps restoring scroll by itself.
  }
}

const currentUrl = () => window.location.pathname + window.location.search + window.location.hash;

/** The home address for the current discovery view, without a hash. */
function homeAddress(): string {
  const onDetail = isOwnedPath(window.location.pathname);
  const path = onDetail ? '/' : window.location.pathname;
  return path + host!.homeQuery(onDetail ? '' : window.location.search);
}

/** The address the app's state asks for. */
function desiredUrl(): string {
  const route = host!.route();
  if (route.kind !== 'home') return routePath(route);
  return homeAddress() + (isOwnedPath(window.location.pathname) ? '' : window.location.hash);
}

/** The home address a detail entry remembers; an entry over home has none to remember. */
function homeMemo(entry: EntryState | null): Pick<EntryState, 'home'> {
  if (host!.route().kind === 'home') return {};
  const home = isOwnedPath(window.location.pathname) ? entry?.home : homeAddress();
  return home ? { home } : {};
}

function settle(): void {
  const entry = readEntryState(window.history.state);
  if (entry) lastIndex = entry.index;
  if (entry?.overlays === 0) setScrollRestoration('auto');
  if (!pending && queryTimer === null) {
    const waiters = idleWaiters;
    idleWaiters = [];
    waiters.forEach((resolve) => resolve());
  }
}

function clearPending(): void {
  if (pending) window.clearTimeout(pending.timer);
  pending = null;
}

/**
 * Steps through history and waits for the browser to arrive. A step cannot be taken back
 * or safely repeated (a late one would then count twice), so if nothing arrives in time
 * the entry the app is on is rewritten to tell the truth instead.
 */
function travel(delta: number): void {
  const giveUp = () => {
    clearPending();
    reconcile({ noTravel: true });
  };
  pending = { timer: window.setTimeout(giveUp, ARRIVAL_MS) };
  try {
    window.history.go(delta);
  } catch {
    giveUp();
  }
}

interface ReconcileOptions {
  /** Rewrite the entry rather than stepping back (stepping back has just failed). */
  noTravel?: boolean;
  /** Write a changed query now instead of waiting for the visitor to stop changing it. */
  flushQuery?: boolean;
}

/** Makes history match the app's state. Safe to call at any time, any number of times. */
export function reconcile(options: ReconcileOptions = {}): void {
  if (!host || pending || applying) return;
  const level = host.level();
  const route = host.route();
  const url = desiredUrl();
  let entry = readEntryState(window.history.state);

  if (!entry) {
    // A hash link or other code made this entry: adopt it where it is, address untouched.
    entry = { index: lastIndex + 1, overlays: level, ownedBelow: 0, ...homeMemo(null) };
    if (!write('replaceState', entry, currentUrl())) return;
  }

  const onDetailPath = isOwnedPath(window.location.pathname);
  const action = decideSync({
    entry,
    level,
    urlMatches: currentUrl() === url,
    onDetailPath,
    routeIsHome: route.kind === 'home',
    pathIsDead: host.isDeadPath(window.location.pathname),
  });

  if (action.type === 'back' && !options.noTravel) {
    cancelQueryWrite();
    travel(-action.steps);
    return;
  }

  if (action.type === 'push' || action.type === 'pushHome') {
    cancelQueryWrite();
    const levels = action.type === 'push' ? action.levels : 0;
    if (entry.overlays === 0 || action.type === 'pushHome') {
      // The page under the overlay keeps its own scroll position: the browser must not
      // "restore" one when the overlay's entry is left again.
      setScrollRestoration('manual');
    }
    if (action.type === 'push' && entry.overlays === 0 && !onDetailPath) {
      // Bring the base entry up to date first, and remember where the page was scrolled.
      write(
        'replaceState',
        { ...entry, scrollY: window.scrollY },
        homeAddress() + window.location.hash,
      );
    }
    const memo = homeMemo(entry);
    for (let step = 1; step <= Math.max(levels, 1); step += 1) {
      const next: EntryState = {
        index: entry.index + step,
        overlays: action.type === 'push' ? entry.overlays + step : level,
        ownedBelow: entry.ownedBelow + step,
        ...memo,
      };
      if (!write('pushState', next, url)) break;
    }
    settle();
    return;
  }

  if (action.type === 'replace' || action.type === 'back') {
    const queryOnly =
      action.type === 'replace' &&
      entry.overlays === level &&
      route.kind === 'home' &&
      !onDetailPath;
    if (queryOnly && !options.flushQuery) {
      scheduleQueryWrite();
      return;
    }
    cancelQueryWrite();
    // Rebuilt rather than copied: an entry that becomes home must forget its `home`.
    const next = { index: entry.index, overlays: level, ownedBelow: entry.ownedBelow };
    write('replaceState', { ...next, ...homeMemo(entry) }, url);
  }
  settle();
}

function scheduleQueryWrite(): void {
  if (queryTimer !== null) return;
  queryTimer = window.setTimeout(() => {
    queryTimer = null;
    reconcile({ flushQuery: true });
  }, QUERY_WRITE_MS);
}

function cancelQueryWrite(): void {
  if (queryTimer !== null) window.clearTimeout(queryTimer);
  queryTimer = null;
}

/** The visitor pressed Back or Forward (or the browser answered a step taken above). */
async function onPopState(): Promise<void> {
  if (!host) return;
  if (pending) {
    // Our own step has arrived. Whatever opened while it was under way is still wanted,
    // so nothing is closed here: the entry is simply compared with the state again.
    clearPending();
    settle();
    reconcile();
    return;
  }

  const target = readEntryState(window.history.state);
  const targetRoute = parseRoute(window.location.pathname);
  const targetOverlays = target?.overlays ?? 0;
  const wentBack = target !== null && target.index < lastIndex;
  const cameFrom = lastIndex;
  const routeChanges = !sameRoute(targetRoute, host.route());

  // Until this is done, the entry and the state disagree on purpose.
  applying = true;
  try {
    // A different page: every dialog over the old one goes first. The same page: only
    // the dialogs the entry does not account for.
    const keep = routeChanges ? 0 : targetOverlays;
    let refused = false;
    while (host.dialogs() > keep) {
      const before = host.dialogs();
      host.closeTopDialog();
      await applied();
      if (!host) return;
      if (host.dialogs() >= before) {
        refused = true;
        break;
      }
    }

    if (refused && wentBack && target) {
      // A dialog that must be answered first (unsaved changes) stays, and so does its
      // entry: step forward again rather than pushing a copy the Back button may skip.
      applying = false;
      travel(cameFrom - target.index);
      return;
    }
    if (!refused && routeChanges) {
      host.showRoute(targetRoute);
      await applied();
      if (!host) return;
    }
  } finally {
    applying = false;
  }

  restoreScroll(target);
  settle();
  // Still before the browser paints, so a step onto an entry whose dialog is gone
  // bounces back unseen.
  reconcile({ flushQuery: true });
}

/** True while a Back or Forward is being applied to the app. */
let applying = false;

/**
 * Resolves once React has applied the urgent update just requested. React does that in a
 * microtask of its own, queued before this one; flushing by hand inside the event is not
 * reliable in every browser.
 */
function applied(): Promise<void> {
  return new Promise((resolve) => queueMicrotask(() => queueMicrotask(resolve)));
}

const handlePopState = () => void onPopState();

/** Entries of this document that existed before the page was (re)loaded. */
let entriesFromBeforeLoad = 0;

/**
 * After a reload on a listing, Back lands on a home page that was rebuilt at the top:
 * put it where the visitor left it. Within one page load the page never moved.
 */
function restoreScroll(target: EntryState | null): void {
  if (!target || target.overlays !== 0 || target.scrollY === undefined) return;
  if (target.index >= entriesFromBeforeLoad) return;
  entriesFromBeforeLoad = target.index;
  window.scrollTo({ top: target.scrollY, behavior: 'instant' });
}

function onPageShow(event: PageTransitionEvent): void {
  // Restored from the back/forward cache: a step that was under way will never report.
  if (event.persisted) {
    clearPending();
    reconcile();
  }
}

/** Starts the sync. Returns the function that stops it. */
export function startHistorySync(syncHost: SyncHost): () => void {
  host = syncHost;
  const boot = readEntryState(window.history.state);
  // A reload keeps the entry's state: everything at or below it was made before this load.
  entriesFromBeforeLoad = boot ? boot.index : 0;
  lastIndex = boot ? boot.index : 0;
  if (!boot) {
    // First visit to this entry: it stands for what the address asked for, and nothing
    // below it is ours.
    const entry = { index: 0, overlays: syncHost.level(), ownedBelow: 0 };
    write('replaceState', entry, currentUrl());
  }
  window.addEventListener('popstate', handlePopState);
  window.addEventListener('pageshow', onPageShow);
  reconcile({ flushQuery: true });

  return () => {
    window.removeEventListener('popstate', handlePopState);
    window.removeEventListener('pageshow', onPageShow);
    // A step that is under way stays recorded: the next start (React mounts twice in
    // development) must not take it a second time.
    cancelQueryWrite();
    applying = false;
    host = null;
    settle();
  };
}

/** Resolves once no history step and no address write is under way. */
export function whenHistoryIdle(): Promise<void> {
  if (!pending && queryTimer === null) return Promise.resolve();
  return new Promise((resolve) => idleWaiters.push(resolve));
}

/** Rewrites the current entry's address, keeping the app's state on it. */
export function replaceAddress(url: string): void {
  try {
    window.history.replaceState(window.history.state, '', url);
  } catch {
    // The address stays as it was.
  }
}
