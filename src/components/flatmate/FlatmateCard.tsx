import React, { useState, useEffect, useMemo } from 'react';
import { Flatmate } from '../../types';
import { formatINR } from '../../utils/formatters';
import { calculateFlatmateCompatibility } from '../../services/marketplaceService';
import {
  MapPin,
  MessageCircle,
  CheckCircle2,
  Bookmark,
  Sparkles,
  Utensils,
  Moon,
  Brush,
  PawPrint,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useSavedItem } from '../../hooks/useSavedItem';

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

const PILL =
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-caption font-semibold whitespace-nowrap';
const CHIP =
  'inline-flex items-center gap-1.5 rounded-full border border-charcoal-900/10 bg-ivory-100 px-2.5 py-1 text-caption font-medium text-charcoal-800';

export const FlatmateCard: React.FC<FlatmateCardProps> = ({ flatmate, onSelect }) => {
  const { currentUser, showToast } = useApp();
  const { saved, toggle: toggleSaved } = useSavedItem('flatmate_profile', flatmate.id);

  const handleToggleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) {
      if (showToast) showToast('Please sign in to save flatmates.', 'info');
      return;
    }
    try {
      const nowSaved = await toggleSaved();
      if (showToast) showToast(nowSaved ? 'Saved flatmate to shortlist!' : 'Removed from saved.');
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

  // Lifestyle as chips, straight from the profile: nothing here is derived or invented.
  const lifestyle: { label: string; icon: LucideIcon }[] = [
    { label: flatmate.foodHabit, icon: Utensils },
    { label: flatmate.sleepRoutine, icon: Moon },
    { label: flatmate.cleanliness, icon: Brush },
    ...(flatmate.petFriendly ? [{ label: 'Pet Friendly', icon: PawPrint }] : []),
  ].filter((chip) => Boolean(chip.label));

  return (
    // Not a tab stop and not clickable itself: the name button below is the one control that
    // opens the profile, and its ::after overlay makes the whole card its hit area.
    <article className="editorial-card relative rounded-2xl overflow-hidden cursor-pointer flex flex-col h-full group">
      {/* Header: avatar, then a name that owns its line, then Save */}
      <div className="p-5 bg-ivory-100/70 border-b border-charcoal-900/10">
        <div className="flex items-start gap-3">
          <div className="relative shrink-0">
            {flatmate.avatar && !avatarFailed ? (
              <img
                src={flatmate.avatar}
                alt=""
                loading="lazy"
                decoding="async"
                width={56}
                height={56}
                className="w-14 h-14 rounded-2xl object-cover bg-ivory-200 ring-1 ring-charcoal-900/10 shadow-soft"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-14 h-14 rounded-2xl bg-forest-50 text-forest-800 ring-1 ring-forest-700/10 flex items-center justify-center font-serif text-lg font-semibold"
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
          {/* lg to xl is the one range where three narrow columns wrap some names onto two lines:
            the min-height keeps every header band in a row the same height there. */}
          <div className="min-w-0 flex-1 lg:max-xl:min-h-[4.25rem]">
            <h3 className="font-serif text-lg font-semibold text-ink leading-snug break-words">
              <button
                type="button"
                onClick={() => onSelect(flatmate)}
                aria-label={`View flatmate profile of ${flatmate.name}, ${flatmate.age}`}
                className="block w-full text-left focus-visible:outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-forest-700"
              >
                {flatmate.name}, {flatmate.age}
              </button>
            </h3>
            <p className="text-footnote text-charcoal-500 line-clamp-1">{flatmate.occupation}</p>
          </div>
          <button
            type="button"
            onClick={handleToggleSave}
            className={`relative z-10 w-11 h-11 -mt-1.5 -mr-1.5 shrink-0 rounded-full flex items-center justify-center press-scale ${
              saved ? 'bg-forest-800 text-ivory-50' : 'text-charcoal-800 hover:bg-ivory-200'
            }`}
            aria-label={saved ? 'Remove from saved' : 'Save flatmate'}
          >
            <Bookmark
              aria-hidden="true"
              className={`w-4 h-4 ${saved ? 'fill-current' : ''}`}
              strokeWidth={1.8}
            />
          </button>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-1.5">
          <span
            className={`${PILL} ${
              flatmate.hasRoom
                ? 'border-forest-700/20 bg-forest-50 text-forest-800'
                : 'border-sand-500/30 bg-sand-100 text-charcoal-900'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${flatmate.hasRoom ? 'bg-forest-600' : 'bg-sand-500'}`}
            />
            {flatmate.hasRoom ? 'Has Room' : 'Team Up'}
          </span>
          {matchScore !== null && (
            // Raised above the name button's card-wide overlay so the tooltip can be hovered;
            // the click handler keeps this spot opening the profile like the rest of the card.
            <span
              className={`${PILL} relative z-10 cursor-pointer border-forest-800 bg-forest-800 text-ivory-50 tabular-nums`}
              title="Scored against your saved preferences"
              onClick={() => onSelect(flatmate)}
            >
              <Sparkles aria-hidden="true" className="w-3 h-3" />
              {matchScore}% match
              <span className="sr-only">, scored against your saved preferences</span>
            </span>
          )}
        </p>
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

          {/* Lifestyle chips */}
          <ul className="mt-3.5 flex flex-wrap gap-1.5">
            {lifestyle.map(({ label, icon: Icon }) => (
              <li key={label} className={CHIP}>
                <Icon aria-hidden="true" className="w-3 h-3 text-forest-700" />
                {label}
              </li>
            ))}
          </ul>
        </div>

        {/* Footer Budget & Connect Button */}
        <div className="pt-4 border-t border-charcoal-900/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-caption font-semibold uppercase tracking-[0.1em] text-charcoal-500">
              Target budget
            </span>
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
            aria-label={`Connect with ${flatmate.name}`}
            className="relative z-10 min-h-[44px] px-4 bg-forest-800 hover:bg-forest-900 text-ivory-50 rounded-full text-footnote font-semibold press-scale flex items-center gap-1.5 shrink-0"
          >
            <MessageCircle aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Connect</span>
          </button>
        </div>
      </div>
    </article>
  );
};
