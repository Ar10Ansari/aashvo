import React, { useState, useEffect } from 'react';
import type { FlatmateIntention, MatchingWeightsConfig } from '@aashvo/contracts';
import { DEFAULT_MATCHING_WEIGHTS } from '@aashvo/contracts';
import { connectService } from '../../services/connectService';
import {
  Eye,
  EyeOff,
  ShieldCheck,
  HeartHandshake,
  Check,
  User,
  Home,
  Users,
  Search,
  CheckSquare,
  Square,
  Sliders,
  RotateCcw,
  Sparkles,
  MapPin,
  DollarSign,
  Utensils,
  Moon,
  Sparkle,
  Calendar,
  Heart,
} from 'lucide-react';

interface ConnectProfileSettingsProps {
  discoveryHidden: boolean;
  onToggleVisibility: (hidden: boolean) => Promise<void>;
  currentUser?: {
    name?: string;
    email?: string;
    role?: string;
  } | null;
  initialIntentions?: FlatmateIntention[];
  onIntentionsChange?: (intentions: FlatmateIntention[]) => void;
}

export const ConnectProfileSettings: React.FC<ConnectProfileSettingsProps> = ({
  discoveryHidden,
  onToggleVisibility,
  currentUser,
  initialIntentions = ['has_room', 'needs_room', 'team_up'],
  onIntentionsChange,
}) => {
  const [isHidden, setIsHidden] = useState(discoveryHidden);
  const [isUpdating, setIsUpdating] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [selectedIntentions, setSelectedIntentions] =
    useState<FlatmateIntention[]>(initialIntentions);
  const [isUpdatingIntentions, setIsUpdatingIntentions] = useState(false);
  const [intentionsMsg, setIntentionsMsg] = useState('');

  // Matching Weights Preferences State
  const [weights, setWeights] = useState<MatchingWeightsConfig>(DEFAULT_MATCHING_WEIGHTS);
  const [isLoadingWeights, setIsLoadingWeights] = useState(false);
  const [isSavingWeights, setIsSavingWeights] = useState(false);
  const [weightsMsg, setWeightsMsg] = useState('');

  // Load User Matching Preferences
  useEffect(() => {
    let isMounted = true;
    const fetchPrefs = async () => {
      if (!currentUser) return;
      setIsLoadingWeights(true);
      try {
        const prefs = await connectService.getMatchingPreferences();
        if (isMounted && prefs?.weights) {
          setWeights(prefs.weights);
        }
      } catch {
        // Fall back to default
      } finally {
        if (isMounted) setIsLoadingWeights(false);
      }
    };
    fetchPrefs();
    return () => {
      isMounted = false;
    };
  }, [currentUser]);

  const handleWeightChange = (dimension: keyof MatchingWeightsConfig, value: number) => {
    setWeights((prev) => ({
      ...prev,
      [dimension]: value,
    }));
  };

  const handleResetWeights = () => {
    setWeights(DEFAULT_MATCHING_WEIGHTS);
    setWeightsMsg('Reset to default algorithm weights.');
    setTimeout(() => setWeightsMsg(''), 3000);
  };

  const handleSaveWeights = async () => {
    setIsSavingWeights(true);
    try {
      const res = await connectService.updateMatchingPreferences(weights);
      setWeights(res.weights);
      setWeightsMsg('Matching preference weights saved successfully!');
      setTimeout(() => setWeightsMsg(''), 4000);
    } catch {
      setWeightsMsg('Failed to save preferences. Please try again.');
      setTimeout(() => setWeightsMsg(''), 4000);
    } finally {
      setIsSavingWeights(false);
    }
  };

  const totalRawWeight = Object.values(weights).reduce((a, b) => a + b, 0);
  const getNormalizedPercent = (val: number) => {
    if (totalRawWeight === 0) return 0;
    return Math.round((val / totalRawWeight) * 100);
  };

  const handleToggle = async (newVal: boolean) => {
    setIsUpdating(true);
    try {
      await onToggleVisibility(newVal);
      setIsHidden(newVal);
      setSuccessMsg(
        newVal
          ? 'Your profile is now hidden from new discovery.'
          : 'Your profile is now visible in Aashvo Connect discovery!',
      );
      setTimeout(() => setSuccessMsg(''), 4000);
    } finally {
      setIsUpdating(false);
    }
  };

  // The intention cards are custom checkboxes: Space or Enter toggles the focused one.
  const handleIntentionKey = (e: React.KeyboardEvent, intention: FlatmateIntention) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!isUpdatingIntentions) void handleToggleIntention(intention);
  };

  const handleToggleIntention = async (intention: FlatmateIntention) => {
    let next: FlatmateIntention[];
    if (selectedIntentions.includes(intention)) {
      if (selectedIntentions.length === 1) {
        setIntentionsMsg('You must keep at least one active flatmate intention.');
        setTimeout(() => setIntentionsMsg(''), 3000);
        return;
      }
      next = selectedIntentions.filter((i) => i !== intention);
    } else {
      next = [...selectedIntentions, intention];
    }

    setSelectedIntentions(next);
    setIsUpdatingIntentions(true);
    try {
      await connectService.updateIntentions(next);
      onIntentionsChange?.(next);
      setIntentionsMsg('Flatmate intentions saved.');
      setTimeout(() => setIntentionsMsg(''), 3000);
    } catch {
      setIntentionsMsg('Failed to update intentions. Please try again.');
    } finally {
      setIsUpdatingIntentions(false);
    }
  };

  return (
    <div className="space-y-6 max-w-lg mx-auto">
      {/* Current User Profile Banner */}
      {currentUser && (
        <div className="bg-white rounded-3xl p-4 border border-charcoal-200 shadow-sm flex items-center space-x-3">
          <div className="w-10 h-10 rounded-full bg-forest-100 text-forest-800 font-bold flex items-center justify-center text-sm">
            {currentUser.name ? currentUser.name.charAt(0) : <User className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-charcoal-900 truncate">{currentUser.name}</div>
            <div className="text-caption text-charcoal-500 truncate">{currentUser.email}</div>
          </div>
        </div>
      )}

      {/* Intentions Selector Card */}
      <div className="bg-white rounded-3xl p-6 border border-charcoal-200 shadow-sm space-y-4">
        <div>
          <h3 className="font-serif text-lg font-bold text-charcoal-900">My Flatmate Intentions</h3>
          <p className="text-xs text-charcoal-500 mt-0.5">
            Select one or more intentions. You can change these anytime to match your current
            housing search.
          </p>
        </div>

        <div className="space-y-2.5">
          {/* Intention 1: has_room */}
          <div
            role="checkbox"
            aria-checked={selectedIntentions.includes('has_room')}
            aria-disabled={isUpdatingIntentions}
            tabIndex={0}
            onClick={() => !isUpdatingIntentions && handleToggleIntention('has_room')}
            onKeyDown={(e) => handleIntentionKey(e, 'has_room')}
            className={`p-3.5 rounded-2xl border cursor-pointer transition-colors flex items-start space-x-3 ${
              selectedIntentions.includes('has_room')
                ? 'bg-forest-50/70 border-forest-600/50 shadow-sm'
                : 'bg-ivory-100/60 border-charcoal-200/60 hover:bg-ivory-100'
            }`}
          >
            <div className="mt-0.5 text-forest-700">
              {selectedIntentions.includes('has_room') ? (
                <CheckSquare className="w-5 h-5" />
              ) : (
                <Square className="w-5 h-5 text-charcoal-400" />
              )}
            </div>
            <div className="flex-1">
              <div className="flex items-center space-x-2">
                <Home className="w-4 h-4 text-forest-700" />
                <span className="text-xs font-bold text-charcoal-900">
                  Has a room and needs a flatmate
                </span>
              </div>
              <p className="text-caption text-charcoal-600 mt-1">
                You currently have an available room in your flat and are looking for a compatible
                flatmate to move in.
              </p>
            </div>
          </div>

          {/* Intention 2: needs_room */}
          <div
            role="checkbox"
            aria-checked={selectedIntentions.includes('needs_room')}
            aria-disabled={isUpdatingIntentions}
            tabIndex={0}
            onClick={() => !isUpdatingIntentions && handleToggleIntention('needs_room')}
            onKeyDown={(e) => handleIntentionKey(e, 'needs_room')}
            className={`p-3.5 rounded-2xl border cursor-pointer transition-colors flex items-start space-x-3 ${
              selectedIntentions.includes('needs_room')
                ? 'bg-forest-50/70 border-forest-600/50 shadow-sm'
                : 'bg-ivory-100/60 border-charcoal-200/60 hover:bg-ivory-100'
            }`}
          >
            <div className="mt-0.5 text-sand-700">
              {selectedIntentions.includes('needs_room') ? (
                <CheckSquare className="w-5 h-5" />
              ) : (
                <Square className="w-5 h-5 text-charcoal-400" />
              )}
            </div>
            <div className="flex-1">
              <div className="flex items-center space-x-2">
                <Search className="w-4 h-4 text-sand-700" />
                <span className="text-xs font-bold text-charcoal-900">
                  Needs a room and wants a compatible flatmate
                </span>
              </div>
              <p className="text-caption text-charcoal-600 mt-1">
                You are looking for a private room in an existing flat with roommates whose habits
                align with yours.
              </p>
            </div>
          </div>

          {/* Intention 3: team_up */}
          <div
            role="checkbox"
            aria-checked={selectedIntentions.includes('team_up')}
            aria-disabled={isUpdatingIntentions}
            tabIndex={0}
            onClick={() => !isUpdatingIntentions && handleToggleIntention('team_up')}
            onKeyDown={(e) => handleIntentionKey(e, 'team_up')}
            className={`p-3.5 rounded-2xl border cursor-pointer transition-colors flex items-start space-x-3 ${
              selectedIntentions.includes('team_up')
                ? 'bg-forest-50/70 border-forest-600/50 shadow-sm'
                : 'bg-ivory-100/60 border-charcoal-200/60 hover:bg-ivory-100'
            }`}
          >
            <div className="mt-0.5 text-forest-700">
              {selectedIntentions.includes('team_up') ? (
                <CheckSquare className="w-5 h-5" />
              ) : (
                <Square className="w-5 h-5 text-charcoal-400" />
              )}
            </div>
            <div className="flex-1">
              <div className="flex items-center space-x-2">
                <Users className="w-4 h-4 text-forest-700" />
                <span className="text-xs font-bold text-charcoal-900">
                  Find compatible people to rent an entire flat together
                </span>
              </div>
              <p className="text-caption text-charcoal-600 mt-1">
                Team up with compatible flatmates first, then lease a fresh 2BHK/3BHK together on
                AASHVO.
              </p>
            </div>
          </div>
        </div>

        {intentionsMsg && (
          <div
            role="status"
            className="p-2.5 rounded-xl bg-forest-50 border border-forest-200 flex items-center space-x-2 text-xs text-forest-800 font-semibold"
          >
            <Check className="w-4 h-4 text-forest-600" />
            <span>{intentionsMsg}</span>
          </div>
        )}
      </div>

      {/* Personalized Matching Dimension Weights */}
      <div className="bg-white rounded-3xl p-6 border border-charcoal-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-full bg-forest-50 text-forest-700 flex items-center justify-center">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="font-serif text-lg font-bold text-charcoal-900">
                  Personalized Matching Weights
                </h3>
                {isLoadingWeights && (
                  <span className="text-caption text-charcoal-500">Loading...</span>
                )}
              </div>
              <p className="text-xs text-charcoal-500">
                Adjust how much each lifestyle and logistics dimension influences your compatibility
                score.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetWeights}
            aria-label="Reset to algorithm defaults"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center space-x-1 text-xs font-semibold text-charcoal-500 hover:text-charcoal-800 px-2 rounded-xl hover:bg-ivory-100 transition-colors"
            title="Reset to algorithm defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>

        {/* Dimension Sliders */}
        <div className="space-y-3 pt-1">
          {[
            {
              key: 'budget',
              label: 'Budget Alignment',
              icon: DollarSign,
              desc: 'Overlap in target rent and utility budget',
            },
            {
              key: 'location',
              label: 'Location & Locality',
              icon: MapPin,
              desc: 'Locality, city and commute proximity',
            },
            {
              key: 'lifestyle',
              label: 'Cleanliness & Chores',
              icon: Sparkle,
              desc: 'Cleanliness standards, guest rules & chores',
            },
            {
              key: 'food',
              label: 'Food Habits & Diet',
              icon: Utensils,
              desc: 'Vegetarian, vegan, non-veg compatibility',
            },
            {
              key: 'sleep',
              label: 'Sleep & Daily Routine',
              icon: Moon,
              desc: 'Early riser vs night owl sync',
            },
            {
              key: 'moveIn',
              label: 'Move-in Timeline',
              icon: Calendar,
              desc: 'Target move-in date proximity & flexibility',
            },
            {
              key: 'interests',
              label: 'Interests & Vibe',
              icon: Heart,
              desc: 'Shared hobbies, passions & mutual traits',
            },
          ].map(({ key, label, icon: Icon, desc }) => {
            const dimKey = key as keyof MatchingWeightsConfig;
            const rawVal = weights[dimKey] ?? 0;
            const normPct = getNormalizedPercent(rawVal);

            return (
              <div key={key} className="p-3 bg-ivory-100/70 rounded-2xl border border-charcoal-100">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center space-x-2">
                    <Icon className="w-4 h-4 text-forest-700" />
                    <span className="text-xs font-bold text-charcoal-900">{label}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-caption text-charcoal-500 font-medium">
                      Raw: {rawVal}
                    </span>
                    <span className="text-xs font-extrabold text-forest-800 bg-forest-100/80 px-2 py-0.5 rounded-full border border-forest-200">
                      {normPct}%
                    </span>
                  </div>
                </div>
                <p className="text-caption text-charcoal-500 mb-2">{desc}</p>
                <input
                  type="range"
                  aria-label={label}
                  aria-valuetext={`${rawVal} raw, ${normPct}% of the total`}
                  min="0"
                  max="100"
                  step="5"
                  value={rawVal}
                  onChange={(e) => handleWeightChange(dimKey, parseInt(e.target.value, 10) || 0)}
                  className="w-full h-1.5 bg-charcoal-200 rounded-lg appearance-none cursor-pointer accent-forest-700"
                />
              </div>
            );
          })}
        </div>

        {/* Save button and feedback */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-caption text-charcoal-500">
            Total relative weighting automatically normalizes to 100%.
          </div>
          <button
            type="button"
            onClick={handleSaveWeights}
            disabled={isSavingWeights}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-full bg-forest-700 text-white text-sm font-semibold hover:bg-forest-800 transition-colors flex items-center justify-center space-x-2 shadow-sm disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-sand-400" />
            <span>{isSavingWeights ? 'Saving...' : 'Save Matching Weights'}</span>
          </button>
        </div>

        {weightsMsg && (
          <div
            role="status"
            className="p-2.5 rounded-xl bg-forest-50 border border-forest-200 flex items-center space-x-2 text-xs text-forest-800 font-semibold"
          >
            <Check className="w-4 h-4 text-forest-600" />
            <span>{weightsMsg}</span>
          </div>
        )}
      </div>

      {/* Visibility Control Card */}
      <div className="bg-white rounded-3xl p-6 border border-charcoal-200 shadow-sm">
        <div className="flex items-center space-x-3 mb-4">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center ${
              isHidden ? 'bg-sand-50 text-sand-800' : 'bg-forest-50 text-forest-700'
            }`}
          >
            {isHidden ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="font-serif text-lg font-bold text-charcoal-900">Discovery Visibility</h3>
            <p className="text-xs text-charcoal-500">
              Control whether your card appears in the Aashvo Connect swipe deck.
            </p>
          </div>
        </div>

        {/* Toggle Switch */}
        <div className="flex items-center justify-between p-4 bg-ivory-100 rounded-2xl border border-charcoal-100">
          <div>
            <div className="text-xs font-bold text-charcoal-800">
              {isHidden ? 'Discovery Paused (Hidden)' : 'Actively Discoverable'}
            </div>
            <p className="text-caption text-charcoal-600 mt-0.5 max-w-xs">
              {isHidden
                ? 'Other flatmates cannot see your card in their deck. Existing matches remain active.'
                : 'Your profile is visible to other verified members seeking flatmates.'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-label="Show my profile in Connect discovery"
            aria-checked={!isHidden}
            disabled={isUpdating}
            onClick={() => handleToggle(!isHidden)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out after:absolute after:-inset-3 after:content-[''] ${
              !isHidden ? 'bg-forest-700' : 'bg-charcoal-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-200 ease-in-out ${
                !isHidden ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {successMsg && (
          <div
            role="status"
            className="mt-3 p-2.5 rounded-xl bg-forest-50 border border-forest-200 flex items-center space-x-2 text-xs text-forest-800 font-semibold"
          >
            <Check className="w-4 h-4 text-forest-600" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* Community Standards & Safety Box */}
      <div className="bg-white rounded-3xl p-6 border border-charcoal-200 shadow-sm space-y-4">
        <div className="flex items-center space-x-2">
          <HeartHandshake className="w-5 h-5 text-forest-700" />
          <h3 className="font-serif text-lg font-bold text-charcoal-900">
            Aashvo Connect Standards
          </h3>
        </div>

        <ul className="space-y-2.5 text-xs text-charcoal-600">
          <li className="flex items-start space-x-2">
            <ShieldCheck className="w-4 h-4 text-forest-600 flex-shrink-0 mt-0.5" />
            <span>
              <strong>Co-Living Only:</strong> Aashvo Connect is designed exclusively for flatmate
              teaming and shared living. Romantic or dating solicitations are strictly prohibited
              and result in permanent suspension.
            </span>
          </li>
          <li className="flex items-start space-x-2">
            <ShieldCheck className="w-4 h-4 text-forest-600 flex-shrink-0 mt-0.5" />
            <span>
              <strong>Mutual Consent:</strong> Direct messaging is unlocked only when both parties
              indicate mutual interest, protecting your inbox from spam.
            </span>
          </li>
          <li className="flex items-start space-x-2">
            <ShieldCheck className="w-4 h-4 text-forest-600 flex-shrink-0 mt-0.5" />
            <span>
              <strong>In-Person Visits:</strong> Never transfer token or advance deposits before
              meeting prospective flatmates and physically inspecting the property.
            </span>
          </li>
        </ul>
      </div>
    </div>
  );
};
