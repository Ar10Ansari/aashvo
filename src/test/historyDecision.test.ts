import { describe, expect, it } from 'vitest';
import { decideSync, type SyncInput } from '../routing/historyDecision';
import { readEntryState, withEntryState } from '../routing/entryState';

const at = (overlays: number, ownedBelow: number) => ({ index: ownedBelow, overlays, ownedBelow });

const input = (fields: Partial<SyncInput>): SyncInput => ({
  entry: at(0, 0),
  level: 0,
  urlMatches: true,
  onDetailPath: false,
  routeIsHome: true,
  pathIsDead: false,
  ...fields,
});

describe('what the history sync does for a given entry and app state', () => {
  it.each([
    ['nothing when they agree', input({}), { type: 'none' }],
    ['adopts an entry it did not write', input({ entry: null, level: 1 }), { type: 'stamp' }],
    ['one entry for an opened dialog', input({ level: 1 }), { type: 'push', levels: 1 }],
    [
      'one entry for each of two dialogs opened together',
      input({ entry: at(1, 1), level: 3 }),
      { type: 'push', levels: 2 },
    ],
    [
      'steps back over its own entry when a dialog closes',
      input({ entry: at(1, 1), level: 0 }),
      { type: 'back', steps: 1 },
    ],
    [
      'steps back over both entries when two dialogs close together',
      input({ entry: at(2, 2), level: 0 }),
      { type: 'back', steps: 2 },
    ],
    [
      'never steps back further than its own entries reach',
      input({ entry: at(2, 1), level: 0 }),
      { type: 'back', steps: 1 },
    ],
    [
      'makes home a new entry when a directly loaded listing is closed',
      input({ entry: at(1, 0), level: 0, onDetailPath: true, urlMatches: false }),
      { type: 'pushHome' },
    ],
    [
      'replaces a dead address instead of keeping it as a Back target',
      input({ entry: at(1, 0), level: 0, onDetailPath: true, urlMatches: false, pathIsDead: true }),
      { type: 'replace' },
    ],
    [
      'rewrites the entry when a dialog over home closes with nothing of ours below',
      input({ entry: at(1, 0), level: 0 }),
      { type: 'replace' },
    ],
    [
      'rewrites the address when only the search changed',
      input({ urlMatches: false }),
      { type: 'replace' },
    ],
    [
      'rewrites the address when one listing replaces another',
      input({ entry: at(1, 1), level: 1, urlMatches: false, routeIsHome: false }),
      { type: 'replace' },
    ],
  ])('%s', (_name, given, expected) => {
    expect(decideSync(given)).toEqual(expected);
  });

  it('never asks for a step of zero, which would reload the page', () => {
    for (let overlays = 0; overlays <= 3; overlays += 1) {
      for (let ownedBelow = 0; ownedBelow <= 3; ownedBelow += 1) {
        for (let level = 0; level <= 3; level += 1) {
          const action = decideSync(input({ entry: at(overlays, ownedBelow), level }));
          if (action.type === 'back') expect(action.steps).toBeGreaterThan(0);
          if (action.type === 'push') expect(action.levels).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe("the app's part of history.state", () => {
  it('is read back as written and leaves other keys alone', () => {
    const entry = { index: 2, overlays: 1, ownedBelow: 1, home: '/?tab=all' };
    const state = withEntryState({ other: 'kept' }, entry);

    expect(state.other).toBe('kept');
    expect(readEntryState(state)).toEqual(entry);
  });

  it.each([
    null,
    undefined,
    'text',
    {},
    { aashvo: null },
    { aashvo: { index: 0, overlays: -1, ownedBelow: 0 } },
    { aashvo: { index: 0, overlays: 1.5, ownedBelow: 0 } },
    { aashvo: { index: '0', overlays: 0, ownedBelow: 0 } },
  ])('treats %j as an entry the app did not write', (state) => {
    expect(readEntryState(state)).toBeNull();
  });

  it('drops a remembered home address that is not a path of this site', () => {
    const state = {
      aashvo: { index: 0, overlays: 1, ownedBelow: 0, home: 'https://evil.example/' },
    };
    expect(readEntryState(state)).toEqual({ index: 0, overlays: 1, ownedBelow: 0 });
  });
});
