import React, { useState, useEffect, useMemo } from 'react';
import { Flatmate } from '../../types';
import { formatINR } from '../../utils/formatters';
import { calculateFlatmateCompatibility } from '../../services/marketplaceService';
import { MapPin, MessageCircle, CheckCircle2, Bookmark } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { savedService } from '../../services/savedService';

interface FlatmateCardProps {
  flatmate: Flatmate;
  onSelect: (flatmate: Flatmate) => void;
}

function readSavedPreferences(): Partial<Flatmate> | null {
  try {
    const saved = localStorage.getItem('aashvo_flatmate_preferences');
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      Object.keys(parsed).length > 0
    ) {
      return parsed as Partial<Flatmate>;
    }
  } catch {
    // Unreadable storage or a malformed payload means there are no saved preferences.
  }
  return null;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : name.trim().slice(0, 2)
  ).toUpperCase();
}

export const FlatmateCard: React.FC<FlatmateCardProps> = ({ flatmate, onSelect }) => {
  const { currentUser, showToast } = useApp();
  const [isSaved, setIsSaved] = useState(false);

  useEffect(() => {
    if (currentUser) {
      savedService
        .checkSaved('flatmate_profile', flatmate.id)
        .then((res) => setIsSaved(res.isSaved))
        .catch(() => {});
    }
  }, [currentUser, flatmate.id]);

  const handleToggleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) {
      if (showToast) showToast('Please sign in to save flatmates.', 'info');
      return;
    }
    try {
      if (isSaved) {
        await savedService.unsaveItem('flatmate_profile', flatmate.id);
        setIsSaved(false);
        if (showToast) showToast('Removed from saved.');
      } else {
        await savedService.saveItem('flatmate_profile', flatmate.id);
        setIsSaved(true);
        if (showToast) showToast('Saved flatmate to shortlist!');
      }
    } catch (err: unknown) {
      // The saved state stays as it was: a failed request must not look like a success.
      if (showToast) {
        showToast(err instanceof Error ? err.message : 'Failed to update saved status.', 'error');
      }
    }
  };

  // A match score is shown only against preferences the visitor actually saved.
  // Without them there is nothing honest to compare with, so the card shows no score.
  const matchScore = useMemo(() => {
    const preferences = readSavedPreferences();
    return preferences ? calculateFlatmateCompatibility(preferences, flatmate).score : null;
  }, [flatmate]);

  // A failed avatar is replaced once by initials; `src` is never reassigned on error.
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => {
    setAvatarFailed(false);
  }, [flatmate.avatar]);

  return (
    <article
      onClick={() => onSelect(flatmate)}
      className="editorial-card rounded-2xl overflow-hidden cursor-pointer flex flex-col h-full group"
      tabIndex={0}
      onKeyDown={(e) => {
        // Keys pressed on Save or Connect belong to that button, not to the card.
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(flatmate);
        }
      }}
      aria-label={`View flatmate profile of ${flatmate.name}`}
    >
      {/* Header: avatar, then a name that owns its line, then Save */}
      <div className="p-5 pb-0 flex items-start gap-3">
        <div className="relative shrink-0">
          {flatmate.avatar && !avatarFailed ? (
            <img
              src={flatmate.avatar}
              alt=""
              loading="lazy"
              decoding="async"
              width={56}
              height={56}
              className="w-14 h-14 rounded-2xl object-cover bg-ivory-200"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <span
              aria-hidden="true"
              className="w-14 h-14 rounded-2xl bg-forest-50 text-forest-800 flex items-center justify-center font-serif text-lg font-semibold"
            >
              {initialsOf(flatmate.name)}
            </span>
          )}
          {flatmate.verified && (
            <span className="absolute -bottom-1 -right-1 bg-forest-700 text-ivory-50 p-0.5 rounded-full border-2 border-surface">
              <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
              <span className="sr-only">Verified profile</span>
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-lg font-semibold text-ink leading-snug break-words">
            {flatmate.name}, {flatmate.age}
          </h3>
          <p className="text-footnote text-charcoal-500 line-clamp-1">{flatmate.occupation}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-caption text-charcoal-500">
            <span className="font-semibold text-forest-800">
              {flatmate.hasRoom ? 'Has Room' : 'Team Up'}
            </span>
            {matchScore !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums" title="Scored against your saved preferences">
                  {matchScore}% match
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleSave}
          className={`w-11 h-11 -mt-1.5 -mr-1.5 shrink-0 rounded-full flex items-center justify-center press-scale ${
            isSaved ? 'bg-forest-800 text-ivory-50' : 'text-charcoal-800 hover:bg-ivory-200'
          }`}
          aria-label={isSaved ? 'Remove from saved' : 'Save flatmate'}
        >
          <Bookmark
            aria-hidden="true"
            className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`}
            strokeWidth={1.8}
          />
        </button>
      </div>

      {/* Profile Body */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-5">
        <div>
          <p className="flex items-center gap-1.5 text-footnote text-charcoal-500">
            <MapPin aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{flatmate.targetLocalities.join(', ')}</span>
          </p>

          <p className="mt-2 text-sm text-charcoal-500 line-clamp-2 leading-relaxed">
            {flatmate.bio}
          </p>

          {/* Lifestyle as one quiet line of text */}
          <p className="mt-3 text-caption text-charcoal-800">
            {[
              flatmate.foodHabit,
              flatmate.sleepRoutine,
              flatmate.cleanliness,
              flatmate.petFriendly ? 'Pet Friendly' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        {/* Footer Budget & Connect Button */}
        <div className="pt-4 border-t border-charcoal-900/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-caption text-charcoal-500 block">Target budget</span>
            <span className="font-serif text-lg font-semibold text-ink tabular-nums">
              Up to {formatINR(flatmate.budgetMax)}
            </span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(flatmate);
            }}
            className="min-h-[44px] px-4 bg-forest-800 hover:bg-forest-900 text-ivory-50 rounded-full text-footnote font-semibold press-scale flex items-center gap-1.5 shrink-0"
          >
            <MessageCircle aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Connect</span>
          </button>
        </div>
      </div>
    </article>
  );
};
