import React, { useState, useEffect, useRef } from 'react';
import { X, Bookmark, Trash2, MapPin } from 'lucide-react';
import { savedService } from '../../services/savedService';
import type { SavedItemType, SavedItemView } from '@aashvo/contracts';
import { useApp } from '../../context/AppContext';
import { useDialog } from '../../hooks/useDialog';

interface SavedListingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectProperty?: (propertyId: string) => void;
  onSelectFlatmate?: (flatmateId: string) => void;
}

export const SavedListingsModal: React.FC<SavedListingsModalProps> = ({
  isOpen,
  onClose,
  onSelectProperty,
  onSelectFlatmate,
}) => {
  const { currentUser, properties, flatmates, setSelectedProperty, setSelectedFlatmate } = useApp();
  const [activeTab, setActiveTab] = useState<string>('all');
  const [savedItems, setSavedItems] = useState<SavedItemView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSaved = async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const type = activeTab === 'all' ? undefined : (activeTab as SavedItemType);
      const items = await savedService.getSavedItems(type);
      setSavedItems(items);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load saved items');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchSaved();
    }
  }, [isOpen, activeTab, currentUser]);

  const panelRef = useRef<HTMLDivElement>(null);
  // Set only while a press that began on the scrim is in progress (see onClick below).
  const pressStartedOnScrim = useRef(false);
  useDialog(panelRef, { open: isOpen, onClose });

  if (!isOpen) return null;

  const handleUnsave = async (item: SavedItemView, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await savedService.unsaveItem(item.itemType, item.targetId);
      setSavedItems((prev) => prev.filter((i) => i.id !== item.id));
    } catch {
      // Optimistic removal
      setSavedItems((prev) => prev.filter((i) => i.id !== item.id));
    }
  };

  const handleItemClick = (item: SavedItemView) => {
    onClose();
    if (item.itemType === 'property' || item.itemType === 'family_stay') {
      const found = properties.find((p) => p.id === item.targetId);
      if (found) {
        setSelectedProperty(found);
      } else if (onSelectProperty) {
        onSelectProperty(item.targetId);
      }
    } else if (item.itemType === 'flatmate_profile' || item.itemType === 'connect_profile') {
      const found = flatmates.find((f) => f.id === item.targetId);
      if (found) {
        setSelectedFlatmate(found);
      } else if (onSelectFlatmate) {
        onSelectFlatmate(item.targetId);
      }
    }
  };

  const currency = (val?: number | null) =>
    val ? `₹${Math.round(val).toLocaleString('en-IN')}` : '₹—';

  const tabs = [
    { id: 'all', label: 'All Saved' },
    { id: 'property', label: 'Properties' },
    { id: 'flatmate_profile', label: 'Flatmates' },
    { id: 'family_stay', label: 'Family Stays' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-scrim"
      onPointerDown={(e) => {
        pressStartedOnScrim.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressStartedOnScrim.current) onClose();
        pressStartedOnScrim.current = false;
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="saved-modal-title"
        className="bg-canvas rounded-t-3xl sm:rounded-3xl sm:max-w-3xl w-full max-h-[92dvh] sm:max-h-[85dvh] shadow-2xl border border-charcoal-900/10 flex flex-col overflow-hidden pb-safe"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-canvas border-b border-charcoal-900/10 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="hidden sm:flex w-10 h-10 shrink-0 rounded-xl bg-forest-800 text-white items-center justify-center shadow-xs">
              <Bookmark className="w-5 h-5 text-sand-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="saved-modal-title" className="font-serif font-bold text-xl text-forest-900">
                Saved & Shortlists
              </h2>
              <p className="text-sm text-charcoal-500">
                Quickly access verified flats, rooms, and compatible flatmate profiles
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved modal"
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full text-charcoal-500 hover:text-charcoal-800 hover:bg-ivory-300 transition-colors duration-200"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Filter Tabs */}
        <div
          role="group"
          aria-label="Filter saved items"
          className="flex items-center gap-2 px-5 sm:px-6 py-2 bg-surface border-b border-charcoal-900/10 overflow-x-auto no-scrollbar text-sm"
        >
          {tabs.map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={activeTab === tab.id}
              className={`min-h-[44px] shrink-0 px-4 rounded-full font-semibold transition-colors duration-200 ${
                activeTab === tab.id
                  ? 'bg-forest-800 text-white'
                  : 'bg-charcoal-50 text-charcoal-600 hover:bg-charcoal-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-ivory-100" aria-busy={loading}>
          {loading ? (
            <div role="status" className="py-16 text-center text-sm text-charcoal-500">
              Loading saved listings...
            </div>
          ) : error ? (
            <div role="alert" className="py-12 text-center text-sm text-danger">
              {error}
            </div>
          ) : savedItems.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-forest-50 text-forest-700 mx-auto flex items-center justify-center">
                <Bookmark className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="font-serif font-bold text-lg text-forest-900">
                Your shortlist is empty
              </p>
              <p className="text-sm text-charcoal-500 max-w-sm mx-auto">
                Explore places or flatmates and click the bookmark button to keep track of options
                you love.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {savedItems.map((item) => (
                // The title button below stretches over the whole card (its ::after), so the
                // card is one keyboard-reachable target and "remove" stays a separate button.
                <div
                  key={item.id}
                  className="bg-surface p-4 rounded-2xl border border-charcoal-900/10 hover:border-forest-600 shadow-soft hover:shadow-card transition-[border-color,box-shadow] duration-200 relative group flex flex-col justify-between"
                >
                  <div>
                    {/* Top Row: Category Pill & Availability */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-caption font-semibold capitalize px-2 py-0.5 rounded-full bg-charcoal-100 text-charcoal-700">
                        {item.itemType.replace('_', ' ')}
                      </span>
                      {item.isAvailable ? (
                        <span className="text-caption font-semibold text-success bg-forest-50 px-2 py-0.5 rounded-full border border-forest-200">
                          Available
                        </span>
                      ) : (
                        <span className="text-caption font-semibold text-charcoal-500 bg-charcoal-100 px-2 py-0.5 rounded-full">
                          No Longer Available
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="font-serif font-bold text-base text-forest-900">
                      <button
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className="block w-full text-left rounded-sm group-hover:text-forest-700 transition-colors duration-200 after:absolute after:inset-0 after:rounded-2xl"
                      >
                        <span className="line-clamp-1">{item.title}</span>
                      </button>
                    </h3>

                    {/* Subtitle / Location */}
                    {item.subtitle && (
                      <p className="text-sm text-charcoal-500 mt-1 flex items-center space-x-1">
                        <MapPin
                          className="w-3 h-3 text-forest-700 flex-shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.subtitle}</span>
                      </p>
                    )}
                  </div>

                  {/* Bottom Row: Price & Actions */}
                  <div className="flex items-center justify-between pt-2 mt-3 border-t border-charcoal-900/10">
                    <div>
                      <span className="text-caption text-charcoal-500 font-medium">
                        Rent / Budget
                      </span>
                      <p className="text-sm font-bold text-forest-900 tabular-nums">
                        {currency(item.priceMonthly)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleUnsave(item, e)}
                      className="relative z-10 w-11 h-11 -mr-2 inline-flex items-center justify-center text-charcoal-500 hover:text-danger rounded-xl hover:bg-red-50 transition-colors duration-200"
                      title="Remove from saved"
                      aria-label={`Remove ${item.title} from saved`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3 bg-canvas border-t border-charcoal-900/10 flex items-center justify-between gap-3">
          <p className="text-sm text-charcoal-500">
            {savedItems.length} {savedItems.length === 1 ? 'item' : 'items'} shortlisted
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 bg-forest-800 hover:bg-forest-900 text-white font-semibold text-sm rounded-xl shadow-soft transition-colors duration-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
