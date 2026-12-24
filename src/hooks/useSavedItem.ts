import { useCallback, useEffect, useRef, useState } from 'react';
import type { SavedItemType } from '@aashvo/contracts';
import { useApp } from '../context/AppContext';
import { savedService } from '../services/savedService';

/**
 * Whether the signed-in account has saved one item, kept in step across every place that
 * shows it: a card, the detail view and the Saved list are separate components, and a save
 * made in one must show in the others.
 *
 * `saved` is true only for the account the item was last confirmed saved for, so nothing
 * carries over across sign-out or a change of account, even when the next account's own
 * check is slow or fails.
 *
 * `toggle` saves or removes the item and resolves to the new state. It rejects when the
 * request fails, and the state then stays as it was: a failed request must not look like a
 * success.
 */
export function useSavedItem(itemType: SavedItemType, targetId: string) {
  const { currentUser } = useApp();
  const userId = currentUser?.id ?? null;
  const [savedForUserId, setSavedForUserId] = useState<string | null>(null);
  const saved = userId !== null && savedForUserId === userId;

  // Counts the changes made to this item in this session. A check that started before a
  // change answers with older information and is dropped.
  const changes = useRef(0);
  // Raised after a failed save or removal, to ask the server again.
  const [recheck, setRecheck] = useState(0);

  useEffect(() => {
    if (userId === null) return;
    // An answer that arrives after the account or the item has changed is dropped too.
    let current = true;
    const changesAtStart = changes.current;
    savedService
      .checkSaved(itemType, targetId)
      .then((res) => {
        if (current && changes.current === changesAtStart) {
          setSavedForUserId(res.isSaved ? userId : null);
        }
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [userId, itemType, targetId, recheck]);

  // A save or removal made anywhere else in the app.
  useEffect(
    () =>
      savedService.subscribe((change) => {
        if (change.itemType !== itemType || change.targetId !== targetId) return;
        changes.current += 1;
        setSavedForUserId(change.isSaved ? userId : null);
      }),
    [userId, itemType, targetId],
  );

  const toggle = useCallback(async (): Promise<boolean> => {
    const next = !saved;
    // Counted before the request as well: an answer to a check that is still on its way must
    // not overwrite the result once this succeeds.
    changes.current += 1;
    try {
      if (next) await savedService.saveItem(itemType, targetId);
      else await savedService.unsaveItem(itemType, targetId);
    } catch (err) {
      // Whether the server applied it is unknown, so it is asked again, not guessed.
      setRecheck((count) => count + 1);
      throw err;
    }
    changes.current += 1;
    setSavedForUserId(next ? userId : null);
    return next;
  }, [saved, userId, itemType, targetId]);

  return { saved, toggle };
}
