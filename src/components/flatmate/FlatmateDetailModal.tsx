import React, { useState, useMemo, useId, useRef } from 'react';
import { Flatmate } from '../../types';
import { useApp } from '../../context/AppContext';
import { useDialog } from '../../hooks/useDialog';
import { formatINR } from '../../utils/formatters';
import { calculateFlatmateCompatibility } from '../../services/marketplaceService';
import { X, CheckCircle2, MapPin, Send, ShieldAlert, Sparkles } from 'lucide-react';

interface FlatmateDetailModalProps {
  flatmate: Flatmate;
  onClose: () => void;
}

export const FlatmateDetailModal: React.FC<FlatmateDetailModalProps> = ({ flatmate, onClose }) => {
  const { currentUser, submitConnectRequest, setReportingTarget, showToast } = useApp();

  const [senderName, setSenderName] = useState(currentUser?.name || '');
  const [senderPhone, setSenderPhone] = useState(currentUser?.phone || '');
  const [message, setMessage] = useState(
    `Hi ${flatmate.name}, I loved your profile and lifestyle preferences. I am also looking in ${flatmate.targetLocalities[0]}. Let's connect!`,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [connectSent, setConnectSent] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  // Set only while a press that began on the scrim is in progress, so dragging a text
  // selection out of the panel does not close the dialog.
  const pressStartedOnScrim = useRef(false);
  const fieldId = useId();
  useDialog(panelRef, { onClose });

  const userPreferences: Partial<Flatmate> = useMemo(() => {
    const saved = localStorage.getItem('aashvo_flatmate_preferences');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // Fallback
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderName || !senderPhone) {
      showToast('Please provide your name and phone number.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitConnectRequest({
        targetId: flatmate.id,
        targetType: 'flatmate',
        senderName,
        senderPhone,
        senderEmail: currentUser?.email || '',
        moveInDate: 'Flexible',
        message,
      });
      if (result.success) setConnectSent(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-scrim flex items-end sm:items-center justify-center sm:p-6"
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
        className="bg-surface w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden border border-charcoal-900/10 max-h-[92dvh] flex flex-col pb-safe"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-flatmate-title"
      >
        {/* Header Bar */}
        <div className="px-5 sm:px-6 py-3 border-b border-charcoal-900/10 flex items-center justify-between gap-3 bg-ivory-100">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`text-xs font-semibold px-3 py-1 rounded-full border ${
                flatmate.hasRoom
                  ? 'bg-forest-50 text-forest-700 border-forest-200'
                  : 'bg-sand-100 text-charcoal-800 border-sand-300'
              }`}
            >
              {flatmate.hasRoom ? 'Has Vacant Room Available' : 'Looking to Team Up & Rent'}
            </span>
            {flatmate.verified && (
              <span className="flex items-center space-x-1 text-xs text-forest-700 font-medium">
                <CheckCircle2 className="w-4 h-4 text-forest-600" aria-hidden="true" />
                <span>Identity Verified</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center text-charcoal-500 hover:text-charcoal-800 rounded-full hover:bg-ivory-300 transition-colors duration-200"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto p-5 sm:p-8 space-y-6">
          {/* Top Profile Intro */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-4 sm:space-y-0 sm:space-x-5">
            <img
              src={flatmate.avatar}
              alt=""
              className="w-24 h-24 shrink-0 rounded-3xl object-cover border-4 border-ivory-200 shadow-soft"
            />
            <div>
              <h2
                id="modal-flatmate-title"
                className="font-serif text-2xl sm:text-3xl font-bold text-charcoal-900"
              >
                {flatmate.name}, {flatmate.age}
              </h2>
              <p className="text-sm font-medium text-forest-700">{flatmate.occupation}</p>
              <div className="flex items-start space-x-1.5 text-sm text-charcoal-500 mt-1">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-1 text-forest-600" aria-hidden="true" />
                <span>Looking in: {flatmate.targetLocalities.join(', ')}</span>
              </div>
            </div>
          </div>

          {/* If has room details */}
          {flatmate.hasRoom && flatmate.roomDetails && (
            <div className="bg-forest-50 border border-forest-200 rounded-2xl p-4 text-sm text-forest-900">
              <span className="font-bold block mb-1">Room Opportunity:</span>
              <p>{flatmate.roomDetails}</p>
            </div>
          )}

          {/* Bio */}
          <div>
            <h3 className="font-serif text-lg font-semibold text-charcoal-900 mb-2">About Me</h3>
            <p className="text-sm text-charcoal-600 leading-relaxed">{flatmate.bio}</p>
          </div>

          {/* Living Compatibility Matrix */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-serif text-lg font-semibold text-charcoal-900">
                Living Compatibility
              </h3>
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest-50 border border-forest-200 text-forest-800 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-forest-600" aria-hidden="true" />
                <span>
                  {compatibility.score}% Match ({compatibility.matchLevel})
                </span>
              </div>
            </div>

            {/* Explainable match factors */}
            {compatibility.matchedFactors.length > 0 && (
              <div className="mb-3.5 p-3.5 rounded-2xl bg-forest-50 border border-forest-100 text-sm text-forest-900">
                <span className="font-bold block text-forest-800 mb-1">
                  Why this is a strong match:
                </span>
                <ul className="list-disc list-inside space-y-0.5 text-forest-700 font-medium">
                  {compatibility.matchedFactors.map((factor, idx) => (
                    <li key={idx}>{factor}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <div className="bg-ivory-100 p-3 rounded-2xl border border-charcoal-900/10">
                <span className="text-charcoal-500 block font-semibold text-caption">
                  Diet & Food
                </span>
                <p className="font-semibold text-charcoal-800 mt-1">🥗 {flatmate.foodHabit}</p>
              </div>

              <div className="bg-ivory-100 p-3 rounded-2xl border border-charcoal-900/10">
                <span className="text-charcoal-500 block font-semibold text-caption">
                  Sleep Schedule
                </span>
                <p className="font-semibold text-charcoal-800 mt-1">⏰ {flatmate.sleepRoutine}</p>
              </div>

              <div className="bg-ivory-100 p-3 rounded-2xl border border-charcoal-900/10">
                <span className="text-charcoal-500 block font-semibold text-caption">
                  Cleanliness Standard
                </span>
                <p className="font-semibold text-charcoal-800 mt-1">✨ {flatmate.cleanliness}</p>
              </div>

              <div className="bg-ivory-100 p-3 rounded-2xl border border-charcoal-900/10">
                <span className="text-charcoal-500 block font-semibold text-caption">
                  Pet Policy
                </span>
                <p className="font-semibold text-charcoal-800 mt-1">
                  🐾 {flatmate.petFriendly ? 'Loves Pets' : 'Prefer No Pets'}
                </p>
              </div>

              <div className="bg-ivory-100 p-3 rounded-2xl border border-charcoal-900/10">
                <span className="text-charcoal-500 block font-semibold text-caption">Smoking</span>
                <p className="font-semibold text-charcoal-800 mt-1">🚭 {flatmate.smoking}</p>
              </div>

              <div className="bg-ivory-100 p-3 rounded-2xl border border-charcoal-900/10">
                <span className="text-charcoal-500 block font-semibold text-caption">
                  Max Rent Outlay
                </span>
                <p className="font-semibold text-forest-800 font-serif mt-1">
                  {formatINR(flatmate.budgetMax)} / mo
                </p>
              </div>
            </div>
          </div>

          {/* Interests & Passions */}
          <div>
            <h3 className="font-serif text-lg font-semibold text-charcoal-900 mb-2">
              Interests & Hobbies
            </h3>
            <div className="flex flex-wrap gap-2">
              {flatmate.interests.map((interest) => (
                <span
                  key={interest}
                  className="text-xs bg-sand-50 text-charcoal-700 border border-sand-200 px-3 py-1 rounded-full font-medium"
                >
                  #{interest}
                </span>
              ))}
            </div>
          </div>

          {/* Connect Request Form */}
          <div className="bg-canvas p-5 sm:p-6 rounded-3xl border border-charcoal-900/10">
            <h3 className="font-serif text-xl font-semibold text-charcoal-900 mb-1">
              Connect with {flatmate.name}
            </h3>
            <p className="text-sm text-charcoal-500 mb-4">
              Send an introductory message. Contact info is shared only upon mutual approval.
            </p>

            {connectSent ? (
              <div
                role="status"
                className="bg-forest-50 border border-forest-200 rounded-2xl p-5 text-center text-forest-900"
              >
                <CheckCircle2 className="w-8 h-8 text-success mx-auto mb-1.5" aria-hidden="true" />
                <h4 className="font-serif text-base font-bold">Connection Request Sent!</h4>
                <p className="text-sm text-forest-700 mt-1">
                  {flatmate.name} will be notified with your note. You can check your requests in
                  your profile.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor={`${fieldId}-name`}
                      className="block text-sm font-semibold text-charcoal-600 mb-1.5"
                    >
                      Your Name
                    </label>
                    <input
                      id={`${fieldId}-name`}
                      type="text"
                      autoComplete="name"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm text-ink bg-surface"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`${fieldId}-phone`}
                      className="block text-sm font-semibold text-charcoal-600 mb-1.5"
                    >
                      Your Phone / WhatsApp
                    </label>
                    <input
                      id={`${fieldId}-phone`}
                      type="tel"
                      autoComplete="tel"
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-200 text-base sm:text-sm text-ink bg-surface"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={`${fieldId}-note`}
                    className="block text-sm font-semibold text-charcoal-600 mb-1.5"
                  >
                    Introductory Note
                  </label>
                  <textarea
                    id={`${fieldId}-note`}
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-charcoal-200 text-base sm:text-sm text-ink bg-surface"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] bg-forest-600 hover:bg-forest-700 disabled:opacity-60 text-white font-semibold py-3 px-6 rounded-xl shadow-soft transition-colors duration-200 flex items-center justify-center space-x-2"
                >
                  <Send className="w-4 h-4 shrink-0 text-sand-300" aria-hidden="true" />
                  <span>
                    {isSubmitting
                      ? 'Sending Request...'
                      : `Send Connect Request to ${flatmate.name}`}
                  </span>
                </button>
              </form>
            )}

            {/* Contextual Profile Report Trigger */}
            <div className="pt-3 mt-4 border-t border-charcoal-900/10 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-charcoal-500">
              <span>Aashvo Community Verified Profile</span>
              <button
                type="button"
                onClick={() => {
                  setReportingTarget({
                    type: 'flatmate',
                    id: flatmate.id,
                    title: flatmate.name,
                  });
                }}
                className="min-h-[44px] text-left text-charcoal-500 hover:text-danger underline text-xs flex items-center space-x-1 transition-colors duration-200"
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                <span>Report profile or inappropriate conduct</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
