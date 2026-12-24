import React, { useState } from 'react';
import type { ConnectCandidateView } from '@aashvo/contracts';
import {
  ShieldCheck,
  MapPin,
  Briefcase,
  Utensils,
  Moon,
  Sparkles,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Home,
  User,
  Calendar,
  ThumbsUp,
} from 'lucide-react';

interface ConnectProfileCardProps {
  candidate: ConnectCandidateView;
  dragOffset?: number; // positive = right (like), negative = left (pass)
  isTop?: boolean;
}

export const ConnectProfileCard: React.FC<ConnectProfileCardProps> = ({
  candidate,
  dragOffset = 0,
  isTop = false,
}) => {
  const [showFullBreakdown, setShowFullBreakdown] = useState(false);

  // Calculate stamp opacity based on dragOffset
  const likeOpacity = Math.min(1, Math.max(0, dragOffset / 120));
  const passOpacity = Math.min(1, Math.max(0, -dragOffset / 120));

  const { compatibility } = candidate;

  // Format dietary label
  const formatHabit = (val: string) => {
    return val.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  return (
    <div className="relative w-full h-[580px] sm:h-[620px] rounded-3xl overflow-hidden bg-white shadow-xl border border-charcoal-200/70 select-none flex flex-col">
      {/* Swipe Feedback Stamp Overlays */}
      {isTop && (
        <>
          <div
            className="absolute top-8 right-8 z-30 pointer-events-none transform rotate-12 border-4 border-forest-600 rounded-2xl px-5 py-2 text-forest-700 font-extrabold text-2xl sm:text-3xl tracking-wider uppercase bg-white/90 shadow-lg transition-opacity duration-75"
            style={{ opacity: likeOpacity }}
          >
            INTERESTED
          </div>
          <div
            className="absolute top-8 left-8 z-30 pointer-events-none transform -rotate-12 border-4 border-charcoal-700 rounded-2xl px-5 py-2 text-charcoal-800 font-extrabold text-2xl sm:text-3xl tracking-wider uppercase bg-white/90 shadow-lg transition-opacity duration-75"
            style={{ opacity: passOpacity }}
          >
            PASS
          </div>
        </>
      )}

      {/* Top Media / Avatar Section (50% height) */}
      <div className="relative h-[270px] sm:h-[290px] w-full bg-charcoal-100 overflow-hidden flex-shrink-0">
        {candidate.avatarUrl ? (
          <img
            src={candidate.avatarUrl}
            alt={candidate.displayName}
            loading={isTop ? 'eager' : 'lazy'}
            decoding="async"
            className="w-full h-full object-cover object-center pointer-events-none"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-forest-50 text-forest-700">
            <User className="w-24 h-24 stroke-1 opacity-50" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-charcoal-900/85 via-transparent to-black/20" />

        {/* Flatmate Intentions Badges */}
        <div className="absolute top-4 left-4 z-10 flex flex-wrap gap-1.5 max-w-[220px]">
          {!candidate.intentions || candidate.intentions.length === 0 ? (
            <span
              className={`inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-md shadow-sm ${
                candidate.hasRoom
                  ? 'bg-forest-700/90 text-white border border-forest-500/40'
                  : 'bg-sand-500/90 text-forest-950 border border-sand-300/40'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>{candidate.hasRoom ? 'Has a Room' : 'Seeking Flatmate'}</span>
            </span>
          ) : (
            candidate.intentions.map((intent) => {
              if (intent === 'has_room') {
                return (
                  <span
                    key="has_room"
                    className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-caption font-semibold backdrop-blur-md shadow-sm bg-forest-700/90 text-white border border-forest-500/40"
                  >
                    <Home className="w-3 h-3" />
                    <span>Has a Room</span>
                  </span>
                );
              }
              if (intent === 'needs_room') {
                return (
                  <span
                    key="needs_room"
                    className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-caption font-semibold backdrop-blur-md shadow-sm bg-sand-500/90 text-forest-950 border border-sand-300/40"
                  >
                    <User className="w-3 h-3" />
                    <span>Needs a Room</span>
                  </span>
                );
              }
              if (intent === 'team_up') {
                return (
                  <span
                    key="team_up"
                    className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-caption font-semibold backdrop-blur-md shadow-sm bg-charcoal-800/90 text-white border border-charcoal-500/40"
                  >
                    <Home className="w-3 h-3" />
                    <span>Rent Together</span>
                  </span>
                );
              }
              return null;
            })
          )}
        </div>

        {/* Deterministic Compatibility Score Badge */}
        <div className="absolute top-4 right-4 z-10">
          <div className="bg-white/95 backdrop-blur-md px-3.5 py-1.5 rounded-2xl shadow-lg border border-forest-100 flex items-center space-x-1.5">
            <Sparkles className="w-4 h-4 text-forest-600" />
            <div className="flex flex-col text-right">
              <span className="text-xs font-extrabold text-forest-800 leading-none">
                {compatibility.overallScore}%
              </span>
              <span className="text-caption font-medium text-charcoal-500 tracking-tight leading-none mt-0.5">
                Alignment
              </span>
            </div>
          </div>
        </div>

        {/* Card Name, Age & Verified Badge */}
        <div className="absolute bottom-4 left-4 right-4 text-white">
          <div className="flex items-center space-x-2">
            <h3 className="font-serif text-2xl font-bold tracking-tight text-white drop-shadow-sm">
              {candidate.displayName}, {candidate.age}
            </h3>
            {candidate.verified && (
              <span
                role="img"
                aria-label="ID & Workplace Verified"
                title="ID & Workplace Verified"
                className="inline-flex"
              >
                <ShieldCheck className="w-5 h-5 text-sand-300 fill-sand-300/20" />
              </span>
            )}
          </div>
          <div className="flex items-center space-x-2 text-xs text-ivory-200 mt-1 font-medium drop-shadow">
            <Briefcase className="w-3.5 h-3.5 text-sand-300" />
            <span className="truncate">{candidate.occupation}</span>
          </div>
          <div className="flex items-center space-x-2 text-xs text-ivory-200 mt-0.5 font-medium drop-shadow">
            <MapPin className="w-3.5 h-3.5 text-sand-300" />
            <span>
              {candidate.targetLocalities && candidate.targetLocalities.length > 0
                ? `${candidate.targetLocalities.slice(0, 2).join(', ')} • ${candidate.city}`
                : candidate.city}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Content Section (Scrollable on small screens) */}
      <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-3 text-charcoal-700">
        {/* Budget & Move-in timeline pills */}
        <div className="grid grid-cols-2 gap-2 bg-ivory-100/90 p-2.5 rounded-xl border border-charcoal-100 text-xs">
          <div>
            <span className="text-charcoal-500 font-medium block text-caption">
              Max Monthly Budget
            </span>
            <span className="font-bold text-forest-800">
              ₹{candidate.budgetMax.toLocaleString('en-IN')}/mo
            </span>
          </div>
          <div>
            <span className="text-charcoal-500 font-medium block text-caption flex items-center space-x-1">
              <Calendar className="w-3 h-3 text-charcoal-400" />
              <span>Target Move-in</span>
            </span>
            <span className="font-bold text-charcoal-800 truncate block">
              {candidate.moveInDate
                ? candidate.moveInDate
                : candidate.moveInFlexible
                  ? 'Flexible Timing'
                  : 'Immediate'}
            </span>
          </div>
        </div>

        {/* Match Explanations ("Why You Match") */}
        {compatibility.explanations && compatibility.explanations.length > 0 && (
          <div className="bg-forest-50/70 border border-forest-100 rounded-2xl p-2.5">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-forest-900 mb-1.5">
              <ThumbsUp className="w-3.5 h-3.5 text-forest-600" />
              <span>Why You Match</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {compatibility.explanations.map((expl, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center space-x-1 bg-white px-2 py-0.5 rounded-md text-caption font-medium text-forest-800 border border-forest-200/60 shadow-xs"
                >
                  <CheckCircle2 className="w-3 h-3 text-forest-600 flex-shrink-0" />
                  <span>{expl}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 7-Dimension Compatibility Pill Summary */}
        <div className="bg-ivory-100/70 border border-charcoal-100 rounded-2xl p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-charcoal-900 mb-2">
            <span className="flex items-center space-x-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-forest-600" />
              <span>Compatibility Breakdown</span>
            </span>
            <button
              type="button"
              aria-expanded={showFullBreakdown}
              onClick={() => setShowFullBreakdown(!showFullBreakdown)}
              className="relative text-caption text-forest-700 hover:text-forest-900 font-semibold flex items-center space-x-0.5 after:absolute after:-inset-y-3.5 after:-inset-x-2 after:content-['']"
            >
              <span>{showFullBreakdown ? 'Hide Breakdown' : 'View Scores'}</span>
              {showFullBreakdown ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Quick Lifestyle Badges */}
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="bg-white/80 rounded-lg p-1.5 border border-charcoal-200/50">
              <Utensils className="w-3.5 h-3.5 mx-auto text-forest-600 mb-0.5" />
              <div className="text-caption text-charcoal-500 font-medium">Food</div>
              <div className="text-caption font-bold text-charcoal-800 truncate">
                {formatHabit(candidate.foodHabit)}
              </div>
            </div>

            <div className="bg-white/80 rounded-lg p-1.5 border border-charcoal-200/50">
              <Moon className="w-3.5 h-3.5 mx-auto text-forest-600 mb-0.5" />
              <div className="text-caption text-charcoal-500 font-medium">Sleep</div>
              <div className="text-caption font-bold text-charcoal-800 truncate">
                {formatHabit(candidate.sleepRoutine)}
              </div>
            </div>

            <div className="bg-white/80 rounded-lg p-1.5 border border-charcoal-200/50">
              <Sparkles className="w-3.5 h-3.5 mx-auto text-forest-600 mb-0.5" />
              <div className="text-caption text-charcoal-500 font-medium">Cleanliness</div>
              <div className="text-caption font-bold text-charcoal-800 truncate">
                {formatHabit(candidate.cleanliness)}
              </div>
            </div>
          </div>

          {/* Expanded 7-Dimension Breakdown Accordion */}
          {showFullBreakdown && (
            <div className="mt-3 pt-2.5 border-t border-charcoal-200/70 space-y-2 text-xs">
              {/* Location */}
              <div className="flex items-center justify-between text-charcoal-600">
                <span>Location & Locality</span>
                <span className="font-bold text-forest-800">
                  {compatibility.locationScore ?? 18} / 20 pts
                </span>
              </div>
              <div className="w-full bg-charcoal-200/60 rounded-full h-1.5">
                <div
                  className="bg-forest-600 h-1.5 rounded-full"
                  style={{
                    width: `${Math.round(((compatibility.locationScore ?? 18) / 20) * 100)}%`,
                  }}
                />
              </div>

              {/* Budget */}
              <div className="flex items-center justify-between text-charcoal-600">
                <span>Budget Alignment</span>
                <span className="font-bold text-forest-800">
                  {compatibility.budgetScore} / 20 pts
                </span>
              </div>
              <div className="w-full bg-charcoal-200/60 rounded-full h-1.5">
                <div
                  className="bg-forest-600 h-1.5 rounded-full"
                  style={{ width: `${Math.round((compatibility.budgetScore / 20) * 100)}%` }}
                />
              </div>

              {/* Lifestyle & Cleanliness */}
              <div className="flex items-center justify-between text-charcoal-600">
                <span>Lifestyle & Cleanliness</span>
                <span className="font-bold text-forest-800">
                  {compatibility.lifestyleScore ?? compatibility.cleanlinessScore} / 20 pts
                </span>
              </div>
              <div className="w-full bg-charcoal-200/60 rounded-full h-1.5">
                <div
                  className="bg-forest-600 h-1.5 rounded-full"
                  style={{
                    width: `${Math.round(((compatibility.lifestyleScore ?? compatibility.cleanlinessScore) / 20) * 100)}%`,
                  }}
                />
              </div>

              {/* Food Habits */}
              <div className="flex items-center justify-between text-charcoal-600">
                <span>Food Habits</span>
                <span className="font-bold text-forest-800">
                  {compatibility.foodScore} / 15 pts
                </span>
              </div>
              <div className="w-full bg-charcoal-200/60 rounded-full h-1.5">
                <div
                  className="bg-forest-600 h-1.5 rounded-full"
                  style={{ width: `${Math.round((compatibility.foodScore / 15) * 100)}%` }}
                />
              </div>

              {/* Sleep Routine */}
              <div className="flex items-center justify-between text-charcoal-600">
                <span>Sleep Schedule</span>
                <span className="font-bold text-forest-800">
                  {compatibility.sleepScore} / 10 pts
                </span>
              </div>
              <div className="w-full bg-charcoal-200/60 rounded-full h-1.5">
                <div
                  className="bg-forest-600 h-1.5 rounded-full"
                  style={{ width: `${Math.round((compatibility.sleepScore / 10) * 100)}%` }}
                />
              </div>

              {/* Move-in Date */}
              <div className="flex items-center justify-between text-charcoal-600">
                <span>Move-in Timeline</span>
                <span className="font-bold text-forest-800">
                  {compatibility.moveInScore ?? 10} / 10 pts
                </span>
              </div>
              <div className="w-full bg-charcoal-200/60 rounded-full h-1.5">
                <div
                  className="bg-forest-600 h-1.5 rounded-full"
                  style={{
                    width: `${Math.round(((compatibility.moveInScore ?? 10) / 10) * 100)}%`,
                  }}
                />
              </div>

              {/* Mutual Interests */}
              <div className="flex items-center justify-between text-charcoal-600">
                <span>Shared Interests</span>
                <span className="font-bold text-forest-800">
                  {compatibility.interestsScore} / 5 pts
                </span>
              </div>
              <div className="w-full bg-charcoal-200/60 rounded-full h-1.5">
                <div
                  className="bg-forest-600 h-1.5 rounded-full"
                  style={{ width: `${Math.round((compatibility.interestsScore / 5) * 100)}%` }}
                />
              </div>

              {compatibility.sharedInterests.length > 0 && (
                <div className="pt-1 text-caption text-forest-900 font-medium">
                  Shared: {compatibility.sharedInterests.join(', ')}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bio / Living Style */}
        <div>
          <h4 className="text-sm font-semibold text-charcoal-800 mb-1">About Me</h4>
          <p className="text-sm text-charcoal-600 leading-relaxed line-clamp-3">{candidate.bio}</p>
        </div>

        {/* Interests Tags */}
        {candidate.interests && candidate.interests.length > 0 && (
          <div>
            <div className="flex flex-wrap gap-1.5 mt-1">
              {candidate.interests.map((interest, idx) => (
                <span
                  key={idx}
                  className="text-caption bg-ivory-200/80 text-charcoal-700 px-2.5 py-0.5 rounded-full border border-charcoal-200/40 font-medium"
                >
                  {interest}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
