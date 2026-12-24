import React, { useState, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Award, Upload, CheckCircle2, Clock, AlertCircle, ShieldAlert } from 'lucide-react';
import {
  submitPropertyVerification,
  getPropertyVerification,
} from '../../services/marketplaceService';
import { useApp } from '../../context/AppContext';
import { useDialog } from '../../hooks/useDialog';
import type { Property } from '../../types';

interface PropertyVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  property: Property | null;
}

export const PropertyVerificationModal: React.FC<PropertyVerificationModalProps> = ({
  isOpen,
  onClose,
  property,
}) => {
  const { showToast } = useApp();

  const [documentType, setDocumentType] = useState<string>('electricity_bill');
  const [ownershipType, setOwnershipType] = useState<string>('sole_owner');
  const [documentUrl, setDocumentUrl] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [verificationData, setVerificationData] = useState<any | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && property) {
      loadStatus();
    }
  }, [isOpen, property]);

  const loadStatus = async () => {
    if (!property) return;
    try {
      const res = await getPropertyVerification(property.id);
      if (res.success && res.data) {
        setVerificationData(res.data);
      } else {
        setVerificationData(null);
      }
    } catch {
      setVerificationData(null);
    }
  };

  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const docTypeId = useId();
  const ownershipId = useId();
  const docUrlId = useId();
  const notesId = useId();
  const errorId = useId();
  useDialog(panelRef, { open: isOpen && !!property, onClose });

  if (!isOpen || !property) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentUrl.trim()) {
      setErrorMessage('Please provide a valid document link or URL.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await submitPropertyVerification(property.id, {
        documentType,
        documentUrl: documentUrl.trim(),
        ownershipType,
        notes: notes.trim() || undefined,
      });

      if (res.success) {
        setVerificationData(res.data);
        if (showToast) {
          showToast('Verification documents submitted for review!');
        }
      } else {
        setErrorMessage(res.error || 'Failed to submit verification');
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setLoading(false);
    }
  };

  const docTypes = [
    { id: 'electricity_bill', label: 'Electricity Bill (Last 3 Months)' },
    { id: 'property_tax_receipt', label: 'Municipal Property Tax Receipt' },
    { id: 'registered_sale_deed', label: 'Registered Sale Deed / Title Deed' },
    { id: 'registered_lease_agreement', label: 'Registered Master Lease / Sublease Deed' },
    { id: 'society_share_certificate', label: 'Housing Society Share Certificate' },
  ];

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
              <Award className="w-5 h-5 text-sand-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id={titleId} className="font-serif font-bold text-lg text-forest-900">
                Property Verification
              </h2>
              <p className="text-sm text-charcoal-500">
                Earn the Verified Badge to increase student & renter trust
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close property verification dialog"
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full text-charcoal-500 hover:text-charcoal-800 hover:bg-ivory-300 transition-colors duration-200"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4">
          {/* Status Banners */}
          {verificationData && (
            <div>
              {verificationData.status === 'verified' && (
                <div
                  role="status"
                  className="p-4 bg-forest-50 border border-forest-200 rounded-2xl flex items-start space-x-3 text-forest-900"
                >
                  <CheckCircle2
                    className="w-5 h-5 text-success flex-shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-bold text-sm">Property Verified</h3>
                    <p className="text-sm text-forest-700 mt-0.5">
                      Verified by AASHVO Compliance. The listing displays the Verified Badge to
                      potential flatmates and renters.
                    </p>
                  </div>
                </div>
              )}

              {verificationData.status === 'pending' && (
                <div
                  role="status"
                  className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start space-x-3 text-amber-900"
                >
                  <Clock
                    className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-bold text-sm">Review in Progress</h3>
                    <p className="text-sm text-amber-800 mt-0.5">
                      Verification documents submitted on{' '}
                      {new Date(verificationData.createdAt).toLocaleDateString('en-IN')}. Our
                      compliance team typically completes verification within 24–48 hours.
                    </p>
                  </div>
                </div>
              )}

              {verificationData.status === 'rejected' && (
                <div
                  role="status"
                  className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start space-x-3 text-red-900"
                >
                  <AlertCircle
                    className="w-5 h-5 text-danger flex-shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-bold text-sm">Verification Resubmission Needed</h3>
                    <p className="text-sm text-red-800 mt-0.5">
                      {verificationData.rejectionReason ||
                        'Uploaded documentation was unreadable or did not match listing details. Please submit updated proof below.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Form */}
          {(!verificationData || verificationData.status !== 'verified') && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor={docTypeId}
                  className="block text-sm font-semibold text-charcoal-600 mb-1.5"
                >
                  Document Type
                </label>
                <select
                  id={docTypeId}
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-semibold bg-surface rounded-xl border border-charcoal-200 text-ink"
                >
                  {docTypes.map((dt) => (
                    <option key={dt.id} value={dt.id}>
                      {dt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={ownershipId}
                  className="block text-sm font-semibold text-charcoal-600 mb-1.5"
                >
                  Ownership Capacity
                </label>
                <select
                  id={ownershipId}
                  value={ownershipType}
                  onChange={(e) => setOwnershipType(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-semibold bg-surface rounded-xl border border-charcoal-200 text-ink"
                >
                  <option value="sole_owner">Sole Registered Owner</option>
                  <option value="co_owner">Co-Owner / Joint Holder</option>
                  <option value="authorized_representative">
                    Authorized Flatmate / Primary Lessee
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor={docUrlId}
                  className="block text-sm font-semibold text-charcoal-600 mb-1.5"
                >
                  Document URL / Proof Link
                </label>
                <input
                  id={docUrlId}
                  type="url"
                  required
                  placeholder="https://storage.aashvo.com/docs/bill.pdf"
                  value={documentUrl}
                  onChange={(e) => setDocumentUrl(e.target.value)}
                  aria-describedby={
                    errorMessage ? `${docUrlId}-hint ${errorId}` : `${docUrlId}-hint`
                  }
                  className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm bg-surface rounded-xl border border-charcoal-200 text-ink"
                />
                <span id={`${docUrlId}-hint`} className="text-caption text-charcoal-500 mt-1 block">
                  Encrypted securely; strictly accessible only to AASHVO compliance officers.
                </span>
              </div>

              <div>
                <label
                  htmlFor={notesId}
                  className="block text-sm font-semibold text-charcoal-600 mb-1.5"
                >
                  Additional Notes (Optional)
                </label>
                <textarea
                  id={notesId}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Meter reading number matches electricity board account."
                  rows={2}
                  className="w-full px-3 py-2.5 text-base sm:text-sm bg-surface rounded-xl border border-charcoal-200 text-ink resize-none"
                />
              </div>

              {errorMessage && (
                <div
                  id={errorId}
                  role="alert"
                  className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-sm flex items-center space-x-2"
                >
                  <AlertCircle className="w-4 h-4 text-danger flex-shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Legal Demarcation */}
              <div className="p-3 bg-canvas rounded-xl text-caption text-charcoal-600 flex items-start space-x-2 border border-charcoal-900/10">
                <ShieldAlert
                  className="w-4 h-4 text-forest-700 flex-shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p>
                  <strong>Notice:</strong> Verification indicates that submitted utility or
                  ownership documents match the lister's account. It does not constitute legal title
                  insurance or a state guarantee of ownership.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 text-sm font-semibold text-charcoal-600 hover:text-charcoal-800 rounded-xl transition-colors duration-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] px-5 py-2.5 bg-forest-800 hover:bg-forest-900 disabled:opacity-50 text-white font-bold text-sm rounded-xl shadow-soft flex items-center space-x-1.5 transition-colors duration-200"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{loading ? 'Submitting...' : 'Submit for Verification'}</span>
                </button>
              </div>
            </form>
          )}

          {verificationData && verificationData.status === 'verified' && (
            <div className="pt-4 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2 bg-forest-800 hover:bg-forest-900 text-white font-semibold text-sm rounded-xl shadow-soft transition-colors duration-200"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
