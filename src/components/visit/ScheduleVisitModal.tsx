import React, { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Send,
} from 'lucide-react';
import { visitService } from '../../services/visitService';
import { useApp } from '../../context/AppContext';
import { useDialog } from '../../hooks/useDialog';
import type { Property } from '../../types';

interface ScheduleVisitModalProps {
  isOpen: boolean;
  onClose: () => void;
  property: Property | null;
}

export const ScheduleVisitModal: React.FC<ScheduleVisitModalProps> = ({
  isOpen,
  onClose,
  property,
}) => {
  const { currentUser, openAuthModal, showToast } = useApp();

  // Tomorrow as min date
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDateStr = tomorrow.toISOString().split('T')[0];

  const [selectedDate, setSelectedDate] = useState<string>(minDateStr);
  const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>('11:00');
  const [visitorNotes, setVisitorNotes] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [success, setSuccess] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const dateId = useId();
  const slotLabelId = useId();
  const notesId = useId();

  const handleReset = () => {
    setSuccess(false);
    setErrorMessage(null);
    setVisitorNotes('');
    onClose();
  };

  useDialog(panelRef, { open: isOpen && !!property, onClose: handleReset });

  if (!isOpen || !property) return null;

  const timeSlots = [
    { time: '10:00', label: '10:00 AM (Morning)' },
    { time: '11:30', label: '11:30 AM (Late Morning)' },
    { time: '14:00', label: '02:00 PM (Afternoon)' },
    { time: '16:00', label: '04:00 PM (Late Afternoon)' },
    { time: '17:30', label: '05:30 PM (Evening)' },
    { time: '19:00', label: '07:00 PM (Night)' },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      openAuthModal('signin');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      // Build ISO timestamp in Indian Standard Time (UTC+05:30)
      const scheduledAt = new Date(`${selectedDate}T${selectedTimeSlot}:00+05:30`).toISOString();

      await visitService.scheduleVisit({
        propertyId: property.id,
        scheduledAt,
        visitorMessage: visitorNotes.trim() || undefined,
      });

      setSuccess(true);
      if (showToast) {
        showToast('Viewing request submitted to host!');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to schedule viewing';
      if (msg.includes('conflict') || msg.includes('409') || msg.includes('booked')) {
        setErrorMessage(
          'This time slot is already reserved for a viewing. Please select an alternate time.',
        );
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  // Rendered on <body> so clicks here never reach the dialog that opened this one.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-scrim">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-ivory-100 rounded-t-3xl sm:rounded-3xl sm:max-w-lg w-full max-h-[92dvh] overflow-y-auto shadow-2xl border border-charcoal-900/10 flex flex-col pb-safe"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-canvas border-b border-charcoal-900/10 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-forest-800 text-white flex items-center justify-center shadow-xs">
              <Calendar className="w-5 h-5 text-sand-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id={titleId} className="font-serif font-bold text-lg text-forest-900">
                Schedule In-Person Visit
              </h2>
              <p className="text-sm text-charcoal-500">
                Coordinate a verified property inspection with the host
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Close schedule visit dialog"
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full text-charcoal-500 hover:text-charcoal-800 hover:bg-ivory-300 transition-colors duration-200"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6">
          {success ? (
            <div className="py-8 text-center space-y-4" role="status">
              <div className="w-14 h-14 rounded-full bg-forest-100 text-success mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-xl text-forest-900">
                  Viewing Request Sent!
                </h3>
                <p className="text-sm text-charcoal-500 mt-1 max-w-xs mx-auto">
                  The host has been notified with your requested slot ({selectedDate} at{' '}
                  {selectedTimeSlot} IST). You will receive an in-app update once confirmed.
                </p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[44px] px-6 py-2.5 bg-forest-800 hover:bg-forest-900 text-white text-sm font-bold rounded-xl shadow-soft transition-colors duration-200"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Property Card Summary */}
              <div className="bg-surface p-3.5 rounded-2xl border border-charcoal-900/10 shadow-soft flex items-center space-x-3">
                {property.images && property.images[0] && (
                  <img
                    src={property.images[0]}
                    alt=""
                    className="w-14 h-14 rounded-xl object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-sm text-forest-900 truncate">{property.title}</h3>
                  <p className="text-caption text-charcoal-500 flex items-center space-x-1 mt-0.5">
                    <MapPin className="w-3 h-3 text-forest-700 flex-shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {property.locality}, {property.city}
                    </span>
                  </p>
                  <p className="text-sm font-bold text-forest-800 mt-1 tabular-nums">
                    ₹{property.rent.toLocaleString('en-IN')}/mo
                  </p>
                </div>
              </div>

              {/* Date Input */}
              <div>
                <label
                  htmlFor={dateId}
                  className="block text-sm font-semibold text-charcoal-600 mb-1.5"
                >
                  Select Visit Date (IST)
                </label>
                <input
                  id={dateId}
                  type="date"
                  min={minDateStr}
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3.5 py-2 text-base sm:text-sm font-semibold bg-surface rounded-xl border border-charcoal-200 text-ink"
                />
              </div>

              {/* Time Slots */}
              <div>
                <p id={slotLabelId} className="block text-sm font-semibold text-charcoal-600 mb-2">
                  Select Time Slot (IST)
                </p>
                <div
                  role="group"
                  aria-labelledby={slotLabelId}
                  className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2"
                >
                  {timeSlots.map((slot) => (
                    <button
                      type="button"
                      key={slot.time}
                      onClick={() => setSelectedTimeSlot(slot.time)}
                      aria-pressed={selectedTimeSlot === slot.time}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-sm font-semibold border text-left transition-colors duration-200 ${
                        selectedTimeSlot === slot.time
                          ? 'bg-forest-800 text-white border-forest-800 shadow-soft'
                          : 'bg-surface text-charcoal-700 border-charcoal-200 hover:bg-charcoal-50'
                      }`}
                    >
                      <div className="flex items-center space-x-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                        <span>{slot.label}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Note to Host */}
              <div>
                <label
                  htmlFor={notesId}
                  className="block text-sm font-semibold text-charcoal-600 mb-1.5"
                >
                  Note to Host (Optional)
                </label>
                <textarea
                  id={notesId}
                  value={visitorNotes}
                  onChange={(e) => setVisitorNotes(e.target.value)}
                  placeholder="e.g., Interested in immediate move-in; will be visiting with a colleague."
                  rows={2}
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-surface rounded-xl border border-charcoal-200 text-ink resize-none"
                />
              </div>

              {/* Error Message */}
              {errorMessage && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-sm flex items-center space-x-2"
                >
                  <AlertCircle className="w-4 h-4 text-danger flex-shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Conflict & Scheduling Guidelines Notice */}
              <div className="p-3 bg-canvas rounded-xl text-caption text-charcoal-600 flex items-start space-x-2 border border-charcoal-900/10">
                <ShieldCheck
                  className="w-4 h-4 text-forest-700 flex-shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p>
                  Visits are spaced with a mandatory 30-minute interval to prevent double-booking.
                  The host will confirm or suggest an alternate time.
                </p>
              </div>

              {/* Submit CTA */}
              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-charcoal-600 hover:text-charcoal-800 rounded-xl transition-colors duration-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] px-5 py-2.5 bg-forest-800 hover:bg-forest-900 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-soft flex items-center space-x-1.5 transition-colors duration-200"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{loading ? 'Submitting...' : 'Request Viewing'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
