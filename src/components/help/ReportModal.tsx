import React, { useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { APPLE_EASE } from '../motion/MotionPrimitives';
import { useApp } from '../../context/AppContext';
import { useDialog } from '../../hooks/useDialog';
import { ReportReasonCode } from '../../types';
import { validateSafetyReport } from '../../services/supportService';
import { X, AlertTriangle, ShieldAlert, CheckCircle2, Lock, Send, Info } from 'lucide-react';

interface ReportModalProps {
  target: {
    type: 'listing' | 'flatmate' | 'user';
    id: string;
    title: string;
  };
  onClose: () => void;
}

const REPORT_REASONS: Array<{
  code: ReportReasonCode;
  label: string;
  description: string;
  highPriority?: boolean;
}> = [
  {
    code: 'scam_fraud',
    label: 'Suspected Scam, Fraud or Advance Token Demands',
    description:
      'Demanded advance money prior to viewing, suspicious payment QR codes, or bank fraud.',
    highPriority: true,
  },
  {
    code: 'misleading_charges',
    label: 'Misleading Price, Hidden Charges or Deposit Mismatch',
    description: 'Advertised rent or deposit does not match what the host demanded in chat/visit.',
  },
  {
    code: 'unavailable_listing',
    label: 'Listing Unavailable or Already Rented Out',
    description: 'Room is occupied, contact is inactive, or property is no longer open for rent.',
  },
  {
    code: 'duplicate_fake',
    label: 'Duplicate or Fake Listing / Photos',
    description: 'Images copied from other websites, fabricated address, or duplicate post.',
  },
  {
    code: 'inappropriate_conduct',
    label: 'Inappropriate Conduct or Rule Violation',
    description:
      'Unprofessional, rude, or discriminatory behavior in flatmate conversations or visits.',
  },
  {
    code: 'harassment',
    label: 'Harassment, Safety Threat or Hate Speech',
    description: 'Intimidation, abusive language, stalking, or immediate safety concern.',
    highPriority: true,
  },
  {
    code: 'other',
    label: 'Other Community Guideline Violation',
    description: 'Any other issue not covered above.',
  },
];

export const ReportModal: React.FC<ReportModalProps> = ({ target, onClose }) => {
  const { currentUser, submitSafetyReport } = useApp();

  const [reasonCode, setReasonCode] = useState<ReportReasonCode>('scam_fraud');
  const [details, setDetails] = useState('');
  const [reporterEmail, setReporterEmail] = useState(currentUser?.email || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submissionFeedback, setSubmissionFeedback] = useState<string>('');

  const panelRef = useRef<HTMLDivElement>(null);
  const fieldId = useId();
  const reduceMotion = useReducedMotion();
  useDialog(panelRef, { onClose });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateSafetyReport({
      reasonCode,
      details,
      reporterEmail,
    });

    if (!validation.isValid) {
      setFormError(validation.error || 'Please fill in all required fields.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitSafetyReport({
        reporterId: currentUser?.id,
        reporterName: currentUser?.name || 'Anonymous Community Member',
        reporterEmail: reporterEmail.trim().toLowerCase(),
        targetType: target.type,
        targetId: target.id,
        targetTitle: target.title,
        reasonCode,
        details: details.trim(),
      });

      if (result.success) {
        setIsSubmitted(true);
        setSubmissionFeedback(result.message);
      } else {
        setFormError(result.message);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Report submission failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-scrim backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: APPLE_EASE }}
        ref={panelRef}
        className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden border border-charcoal-900/10 max-h-[92dvh] flex flex-col pb-safe"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
      >
        {/* Header */}
        <div className="pl-5 sm:pl-6 pr-3 py-2.5 border-b border-charcoal-900/10 flex items-center justify-between gap-3 bg-canvas">
          <div className="flex items-center space-x-2.5 min-w-0">
            <ShieldAlert className="w-5 h-5 text-danger shrink-0" />
            <h2
              id="report-modal-title"
              className="font-serif text-lg sm:text-xl font-bold text-forest-900"
            >
              Report this{' '}
              {target.type === 'listing'
                ? 'Listing'
                : target.type === 'flatmate'
                  ? 'Flatmate Profile'
                  : 'User'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center text-charcoal-600 hover:text-charcoal-900 rounded-full hover:bg-charcoal-100 transition-colors"
            aria-label="Close report dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {isSubmitted ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-12 h-12 bg-forest-50 text-success rounded-2xl flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-charcoal-900">
                  Report Received for Editorial Review
                </h3>
                <p className="text-sm text-charcoal-600 mt-1.5 leading-relaxed max-w-sm mx-auto">
                  {submissionFeedback}
                </p>
              </div>

              <div className="bg-ivory-50 border border-charcoal-200/80 rounded-2xl p-3.5 text-caption text-charcoal-600 text-left space-y-1">
                <p className="font-bold text-charcoal-900">What happens next?</p>
                <p>
                  • Our trust & safety team investigates listing freshness, verified ownership, and
                  chat logs.
                </p>
                <p>• The reported party is never informed who filed this report.</p>
                <p>
                  • Severe violations (fraud, advance scams) are escalated to immediate inventory
                  pause.
                </p>
              </div>

              <button
                onClick={onClose}
                type="button"
                className="mt-2 min-h-[44px] px-6 py-2.5 bg-forest-800 text-white rounded-xl text-sm font-semibold hover:bg-forest-900 transition-colors"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Context Target Info */}
              <div className="p-3 bg-ivory-100 rounded-2xl border border-charcoal-200/60 flex items-center justify-between text-xs">
                <div>
                  <span className="text-caption font-semibold text-charcoal-500">
                    Flagging {target.type}
                  </span>
                  <p className="font-serif font-bold text-charcoal-900 truncate max-w-[280px]">
                    {target.title}
                  </p>
                  <span className="text-caption text-charcoal-400 font-mono">ID: {target.id}</span>
                </div>
                <div className="p-2 bg-white rounded-xl border border-charcoal-200 text-charcoal-500">
                  <AlertTriangle className="w-4 h-4 text-sand-700" />
                </div>
              </div>

              {/* Legal / Policy Disclaimer */}
              <div className="p-3 bg-sand-50 border border-sand-200 rounded-xl text-caption text-charcoal-700 leading-snug flex items-start space-x-2">
                <Info className="w-4 h-4 text-sand-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Editorial Moderation Policy: </span>
                  Submitting a report flags this record for confidential safety evaluation. It does
                  not automatically delete or condemn the listing without human review.
                </div>
              </div>

              {/* Form Error */}
              {formError && (
                <div
                  role="alert"
                  className="p-3 bg-danger/5 border border-danger/30 rounded-xl text-sm text-charcoal-900 font-medium"
                >
                  {formError}
                </div>
              )}

              {/* Select Reason */}
              <div role="radiogroup" aria-labelledby={`${fieldId}-reason`} aria-required="true">
                <p
                  id={`${fieldId}-reason`}
                  className="block text-sm font-semibold text-charcoal-800 mb-2"
                >
                  Select Reason for Flagging{' '}
                  <span aria-hidden="true" className="text-danger">
                    *
                  </span>
                </p>
                <div className="space-y-2 sm:max-h-52 sm:overflow-y-auto pr-1">
                  {REPORT_REASONS.map((r) => {
                    const isSelected = reasonCode === r.code;
                    return (
                      <label
                        key={r.code}
                        className={`flex items-start space-x-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-forest-50 border-forest-600 ring-1 ring-forest-600/30'
                            : 'bg-white border-charcoal-200 hover:border-forest-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="reportReason"
                          value={r.code}
                          checked={isSelected}
                          onChange={() => setReasonCode(r.code)}
                          className="mt-0.5 text-forest-800 focus:ring-forest-600"
                        />
                        <div className="flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-semibold text-charcoal-900">
                              {r.label}
                            </span>
                            {r.highPriority && (
                              <span className="text-caption bg-white border border-danger/40 text-danger font-semibold px-1.5 rounded-full whitespace-nowrap">
                                High Priority Queue
                              </span>
                            )}
                          </div>
                          <p className="text-caption text-charcoal-500 leading-snug">
                            {r.description}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Detailed Explanation */}
              <div>
                <label
                  htmlFor={`${fieldId}-details`}
                  className="block text-sm font-semibold text-charcoal-800 mb-1"
                >
                  Additional Details & Evidence Summary{' '}
                  <span aria-hidden="true" className="text-danger">
                    *
                  </span>
                </label>
                <textarea
                  id={`${fieldId}-details`}
                  aria-describedby={`${fieldId}-details-hint`}
                  rows={3}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Provide concise, objective details (e.g. Host asked for Rs 5,000 via Google Pay before showing the flat, or listing claims 2BHK but actually 1RK)..."
                  maxLength={1000}
                  className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-charcoal-200 rounded-xl text-base sm:text-sm text-charcoal-900 focus:border-forest-600"
                  required
                />
                <div
                  id={`${fieldId}-details-hint`}
                  className="flex justify-between text-caption text-charcoal-500 mt-0.5"
                >
                  <span>Minimum 10 characters</span>
                  <span>{details.length} / 1000</span>
                </div>
              </div>

              {/* Reporter Contact Email */}
              {!currentUser && (
                <div>
                  <label
                    htmlFor={`${fieldId}-email`}
                    className="block text-sm font-semibold text-charcoal-800 mb-1"
                  >
                    Your Contact Email (Kept confidential from reported party){' '}
                    <span aria-hidden="true" className="text-danger">
                      *
                    </span>
                  </label>
                  <input
                    id={`${fieldId}-email`}
                    type="email"
                    autoComplete="email"
                    value={reporterEmail}
                    onChange={(e) => setReporterEmail(e.target.value)}
                    placeholder="e.g. yourname@domain.com"
                    className="w-full min-h-[44px] px-3 py-2.5 bg-white border border-charcoal-200 rounded-xl text-base sm:text-sm text-charcoal-900 focus:border-forest-600"
                    required
                  />
                </div>
              )}

              {/* Privacy Footer */}
              <div className="pt-3 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-charcoal-900/10 text-caption text-charcoal-500">
                <span className="flex items-center space-x-1 text-charcoal-500">
                  <Lock className="w-3.5 h-3.5 text-forest-700" />
                  <span>Reporter identity is strictly confidential</span>
                </span>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 bg-danger text-white rounded-xl text-sm font-semibold hover:bg-danger/90 transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center space-x-1.5"
                >
                  {isSubmitting ? (
                    <span>Submitting...</span>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Submit Confidential Report</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
};
