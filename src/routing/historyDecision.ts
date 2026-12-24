import type { EntryState } from './entryState';

/**
 * The one decision the history sync makes after the app's state has settled: given the
 * current history entry and what the app is showing, what should happen to the history?
 *
 * The app's state is the source of truth. `level` is how many overlays it shows right now:
 * every open dialog counts one, and a listing or profile being shown or looked up counts
 * at least one even before its dialog has mounted. An entry's `overlays` is the same number
 * as it stood when the entry was written. The two are made equal again as follows.
 */
export interface SyncInput {
  /** The app's state for the current entry, or null for an entry the app did not write. */
  entry: EntryState | null;
  level: number;
  /** Whether the address bar already shows the address the app's state asks for. */
  urlMatches: boolean;
  /** Whether the address bar is on a listing's or a profile's own address. */
  onDetailPath: boolean;
  /** Whether the app shows the home page (no detail selected or being looked up). */
  routeIsHome: boolean;
  /** Whether the address is one that turned out to hold nothing (not found, failed). */
  pathIsDead: boolean;
}

export type SyncAction =
  /** History already tells the truth. */
  | { type: 'none' }
  /** An entry made by a hash link or other code: adopt it where it is, as it is. */
  | { type: 'stamp' }
  /** Something opened: one new entry for each new overlay. */
  | { type: 'push'; levels: number }
  /** Something closed and the app pushed the entries below: step back onto them. */
  | { type: 'back'; steps: number }
  /**
   * A listing that was loaded by its address has been closed and there is nothing of the
   * app's below it: home becomes a new entry, so Back returns to the listing.
   */
  | { type: 'pushHome' }
  /** Same place in history, different address or overlay count: rewrite the entry. */
  | { type: 'replace' };

export function decideSync(input: SyncInput): SyncAction {
  const { entry, level } = input;
  if (!entry) return { type: 'stamp' };

  if (level > entry.overlays) return { type: 'push', levels: level - entry.overlays };

  if (level < entry.overlays) {
    // Never step back further than the app's own entries reach, and never by zero:
    // `history.go(0)` reloads the page.
    const steps = Math.min(entry.overlays - level, entry.ownedBelow);
    if (steps > 0) return { type: 'back', steps };
    // A dead address is not worth returning to; it is replaced by home.
    if (input.onDetailPath && input.routeIsHome && !input.pathIsDead) return { type: 'pushHome' };
    return { type: 'replace' };
  }

  return input.urlMatches ? { type: 'none' } : { type: 'replace' };
}
