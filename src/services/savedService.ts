import { apiClient } from './apiClient';
import type { CreateSavedItemInput, SavedItemType, SavedItemView } from '@aashvo/contracts';

/** One item's saved state changing, as told to every view that shows the item. */
export interface SavedChange {
  itemType: SavedItemType;
  targetId: string;
  isSaved: boolean;
}
type SavedChangeListener = (change: SavedChange) => void;

class SavedService {
  private listeners = new Set<SavedChangeListener>();

  /**
   * Calls `listener` after every successful save or removal made through this service, so a
   * card, the detail view and the Saved list never disagree about the same item. Returns the
   * function that stops the calls.
   */
  subscribe(listener: SavedChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(change: SavedChange): void {
    this.listeners.forEach((listener) => listener(change));
  }

  /**
   * Retrieves all shortlisted items for the authenticated user, optionally filtered by type.
   */
  async getSavedItems(type?: SavedItemType): Promise<SavedItemView[]> {
    const query = type ? `?type=${encodeURIComponent(type)}` : '';
    return apiClient.get<SavedItemView[]>(`/saved${query}`);
  }

  /**
   * Saves/shortlists an item (property, flatmate, connect candidate, family stay).
   */
  async saveItem(itemType: SavedItemType, targetId: string, notes?: string): Promise<SavedItemView> {
    const payload: CreateSavedItemInput = { itemType, targetId, notes };
    const saved = await apiClient.post<SavedItemView>('/saved', payload);
    this.notify({ itemType, targetId, isSaved: true });
    return saved;
  }

  /**
   * Removes an item from the user's shortlisted items.
   */
  async unsaveItem(itemType: SavedItemType, targetId: string): Promise<{ success: boolean }> {
    const result = await apiClient.delete<{ success: boolean }>(
      `/saved/${encodeURIComponent(itemType)}/${encodeURIComponent(targetId)}`,
    );
    this.notify({ itemType, targetId, isSaved: false });
    return result;
  }

  /**
   * Checks whether a specific target item is already shortlisted by the user.
   */
  async checkSaved(itemType: SavedItemType, targetId: string): Promise<{ isSaved: boolean; id?: string }> {
    const res = await apiClient.get<{ isSaved: boolean; savedId?: string; id?: string }>(
      `/saved/check/${encodeURIComponent(itemType)}/${encodeURIComponent(targetId)}`,
    );
    return { isSaved: res.isSaved, id: res.savedId || res.id };
  }
}

export const savedService = new SavedService();
