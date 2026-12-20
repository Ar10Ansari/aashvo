import React, { useState, useEffect, useMemo } from 'react';
import { Flatmate } from '../../types';
import { formatINR } from '../../utils/formatters';
import { calculateFlatmateCompatibility } from '../../services/marketplaceService';
import { MapPin, MessageCircle, CheckCircle2, Sparkles, Bookmark, Utensils, Clock, Heart } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { savedService } from '../../services/savedService';

interface FlatmateCardProps {
  flatmate: Flatmate;
  onSelect: (flatmate: Flatmate) => void;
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
      if (showToast) showToast('Please sign in to save flatmates.');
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
    } catch {
      setIsSaved(!isSaved);
    }
  };

  const userPreferences: Partial<Flatmate> = useMemo(() => {
    const saved = localStorage.getItem('aashvo_flatmate_preferences');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Ignore malformed local preference payloads and use defaults.
      }
    }
    return {
      foodHabit: 'Vegetarian',
      sleepRoutine: 'Flexible',
      cleanliness: 'Spotless',
      petFriendly: true,
      smoking: 'No',
    };
  }, []);

  const compatibility = useMemo(() => {
    return calculateFlatmateCompatibility(userPreferences, flatmate);
  }, [userPreferences, flatmate]);

  return (
    <article
      onClick={() => onSelect(flatmate)}
      className="editorial-card rounded-[24px] overflow-hidden cursor-pointer flex flex-col h-full group focus-within:ring-2 focus-within:ring-forest-700/40 focus:outline-none"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(flatmate);
        }
      }}
      aria-label={`View flatmate profile of ${flatmate.name}`}
    >
      {/* Top Banner & Avatar Header */}
      <div className="p-5 pb-4 bg-[#FAF8F5] border-b border-charcoal-900/[0.06] flex items-start justify-between gap-2">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="relative shrink-0">
            <img
              src={flatmate.avatar}
              alt={flatmate.name}
              loading="lazy"
              decoding="async"
              width={64}
              height={64}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-white shadow-md group-hover:scale-105 transition-transform"
              onError={(e) => {
                const target = e.currentTarget;
                target.onerror = null;
                target.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80';
              }}
            />
            {flatmate.verified && (
              <span
                className="absolute -bottom-1 -right-1 bg-forest-700 text-white p-0.5 rounded-full border-2 border-white shadow-sm"
                title="Verified Student/Professional Profile"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
              </span>
            )}
          </div>

          <div className="min-w-0">
            <h3 className="font-serif text-base sm:text-lg font-bold text-charcoal-900 group-hover:text-forest-800 transition-colors truncate">
              {flatmate.name}, {flatmate.age}
            </h3>
            <p className="text-xs text-charcoal-600 font-medium line-clamp-1">{flatmate.occupation}</p>
          </div>
        </div>

        {/* Badges: Has Room + Compatibility Score + Bookmark */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="flex items-center space-x-1">
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shadow-2xs whitespace-nowrap ${
                flatmate.hasRoom
                  ? 'bg-forest-50 text-forest-800 border-forest-200'
                  : 'bg-sand-100 text-charcoal-900 border-sand-300'
              }`}
            >
              {flatmate.hasRoom ? 'Has Room' : 'Team Up'}
            </span>
            <button
              type="button"
              onClick={handleToggleSave}
              className={`min-w-[36px] min-h-[36px] p-1.5 rounded-full border shadow-2xs press-scale transition-all flex items-center justify-center ${
                isSaved
                  ? 'bg-forest-800 text-sand-300 border-forest-700'
                  : 'bg-white text-charcoal-700 hover:text-charcoal-900 border-charcoal-200'
              }`}
              title={isSaved ? 'Remove from saved' : 'Save flatmate'}
              aria-label={isSaved ? 'Remove from saved' : 'Save flatmate'}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-forest-100/90 text-forest-900 border border-forest-200 shadow-2xs tabular-nums">
            <Sparkles className="w-2.5 h-2.5 text-forest-700" />
            <span>{compatibility.score}% Match</span>
          </span>
        </div>
      </div>

      {/* Profile Body */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Target Localities */}
          <div className="flex items-center space-x-1 text-xs text-charcoal-700 mb-3">
            <MapPin className="w-3.5 h-3.5 text-forest-700 flex-shrink-0" />
            <span className="truncate">{flatmate.targetLocalities.join(', ')}</span>
          </div>

          {/* Bio snippet */}
          <p className="text-xs text-charcoal-700 line-clamp-2 leading-relaxed mb-4">
            {flatmate.bio}
          </p>

          {/* Lifestyle Tags (Clean consistent SVG icons, zero emojis) */}
          <div className="flex flex-wrap gap-1.5 mb-5">
            <span className="inline-flex items-center gap-1 text-[11px] bg-ivory-200 text-charcoal-800 px-2.5 py-0.5 rounded-md font-medium">
              <Utensils className="w-3 h-3 text-forest-700" />
              <span>{flatmate.foodHabit}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] bg-ivory-200 text-charcoal-800 px-2.5 py-0.5 rounded-md font-medium">
              <Clock className="w-3 h-3 text-forest-700" />
              <span>{flatmate.sleepRoutine}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] bg-ivory-200 text-charcoal-800 px-2.5 py-0.5 rounded-md font-medium">
              <Sparkles className="w-3 h-3 text-forest-700" />
              <span>{flatmate.cleanliness}</span>
            </span>
            {flatmate.petFriendly && (
              <span className="inline-flex items-center gap-1 text-[11px] bg-ivory-200 text-charcoal-800 px-2.5 py-0.5 rounded-md font-medium">
                <Heart className="w-3 h-3 text-forest-700" />
                <span>Pet Friendly</span>
              </span>
            )}
          </div>
        </div>

        {/* Footer Budget & Connect Button */}
        <div className="pt-4 border-t border-charcoal-100 flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] text-charcoal-600 font-semibold uppercase tracking-wider block">
              Target Budget
            </span>
            <span className="font-serif text-base sm:text-lg font-bold text-forest-900 tabular-nums">
              Up to {formatINR(flatmate.budgetMax)}
            </span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect(flatmate);
            }}
            className="min-h-[44px] px-4 py-2 bg-forest-700 hover:bg-forest-800 text-white rounded-full text-xs font-semibold shadow-sm press-scale transition-all flex items-center space-x-1.5 shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5 text-sand-300" />
            <span>Connect</span>
          </button>
        </div>
      </div>
    </article>
  );
};
