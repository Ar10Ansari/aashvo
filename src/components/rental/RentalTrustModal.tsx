import React, { useState, useEffect, useId, useRef } from 'react';
import {
  FileText,
  CreditCard,
  ShieldCheck,
  Star,
  AlertTriangle,
  X,
  CheckCircle,
  Clock,
  Plus,
  Camera,
  Info,
  AlertCircle,
  ClipboardCheck,
} from 'lucide-react';
import { MoveInChecklistModal } from './MoveInChecklistModal';
import { useApp } from '../../context/AppContext';
import { useDialog } from '../../hooks/useDialog';
import { User } from '../../types';
import {
  TenancyAgreement,
  RentPaymentRecord,
  PropertyInspection,
  TenancyReview,
  RentalDispute,
  PaymentCategory,
  ConditionRating,
  DisputeType,
} from '../../types/rentalTrust';
import {
  fetchAgreementsForUser,
  fetchPaymentsForAgreement,
  recordRentPayment,
  confirmPaymentByLandlord,
  fetchInspectionsForAgreement,
  recordPropertyInspection,
  acknowledgeInspection,
  fetchReviewsForAgreement,
  submitTenancyReview,
  fetchDisputesForAgreement,
  fileRentalDispute,
} from '../../services/rentalTrustService';
import { formatINR } from '../../utils/formatters';

interface RentalTrustModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
}

type TabType = 'agreements' | 'payments' | 'inspections' | 'reviews' | 'disputes';

export const RentalTrustModal: React.FC<RentalTrustModalProps> = ({
  isOpen,
  onClose,
  currentUser,
}) => {
  const { openAuthModal } = useApp();
  const [activeTab, setActiveTab] = useState<TabType>('agreements');
  const [agreements, setAgreements] = useState<TenancyAgreement[]>([]);
  const [selectedAgreement, setSelectedAgreement] = useState<TenancyAgreement | null>(null);

  // Sub-data for selected agreement
  const [payments, setPayments] = useState<RentPaymentRecord[]>([]);
  const [inspections, setInspections] = useState<PropertyInspection[]>([]);
  const [reviews, setReviews] = useState<TenancyReview[]>([]);
  const [disputes, setDisputes] = useState<RentalDispute[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Form states
  const [showMoveInChecklist, setShowMoveInChecklist] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentCategory, setPaymentCategory] = useState<PaymentCategory>('rent');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  const [showInspectionForm, setShowInspectionForm] = useState(false);
  const [inspRoom, setInspRoom] = useState('');
  const [inspRating, setInspRating] = useState<ConditionRating>('good');
  const [inspNotes, setInspNotes] = useState('');

  const [showReviewForm, setShowReviewForm] = useState(false);
  const [revComm, setRevComm] = useState(5);
  const [revMaint, setRevMaint] = useState(5);
  const [revCare, setRevCare] = useState(5);
  const [revClarity, setRevClarity] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revContent, setRevContent] = useState('');

  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [dispType, setDispType] = useState<DisputeType>('security_deposit');
  const [dispAmount, setDispAmount] = useState<number>(0);
  const [dispTitle, setDispTitle] = useState('');
  const [dispDesc, setDispDesc] = useState('');

  const panelRef = useRef<HTMLDivElement>(null);
  const fieldId = useId();
  useDialog(panelRef, { open: isOpen, onClose });

  useEffect(() => {
    if (!isOpen) return;
    loadAgreements();
  }, [isOpen, currentUser]);

  useEffect(() => {
    if (!selectedAgreement) return;
    loadAgreementSubData(selectedAgreement.id);
  }, [selectedAgreement]);

  const loadAgreements = async () => {
    setIsLoading(true);
    setLoadError(null);
    if (!currentUser) {
      setAgreements([]);
      setSelectedAgreement(null);
      setIsLoading(false);
      return;
    }
    const res = await fetchAgreementsForUser(currentUser.id);
    if (res.success) {
      setAgreements(res.agreements);
      if (res.agreements.length > 0) {
        setSelectedAgreement(res.agreements[0]);
      } else {
        setSelectedAgreement(null);
      }
    } else {
      setLoadError(res.error || 'Failed to connect to backend.');
      setAgreements([]);
      setSelectedAgreement(null);
    }
    setIsLoading(false);
  };

  const loadAgreementSubData = async (agreementId: string) => {
    const [pRes, iRes, rRes, dRes] = await Promise.all([
      fetchPaymentsForAgreement(agreementId),
      fetchInspectionsForAgreement(agreementId),
      fetchReviewsForAgreement(agreementId),
      fetchDisputesForAgreement(agreementId),
    ]);

    if (pRes.success) setPayments(pRes.payments);
    if (iRes.success) setInspections(iRes.inspections);
    if (rRes.success) setReviews(rRes.reviews);
    if (dRes.success) setDisputes(dRes.disputes);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgreement || !currentUser) return;

    const res = await recordRentPayment(
      {
        agreementId: selectedAgreement.id,
        payerId: currentUser.id,
        recipientId: selectedAgreement.landlordId,
        amount: Number(paymentAmount),
        paymentCategory,
        transactionReference: paymentRef.trim() || undefined,
        notes: paymentNotes.trim() || undefined,
      },
      currentUser,
    );

    if (res.success) {
      setFeedbackMsg({
        type: 'success',
        text: 'Payment record submitted for landlord confirmation.',
      });
      setShowPaymentForm(false);
      setPaymentAmount(0);
      setPaymentRef('');
      setPaymentNotes('');
      loadAgreementSubData(selectedAgreement.id);
    } else {
      setFeedbackMsg({ type: 'error', text: res.error || 'Failed to submit payment.' });
    }
  };

  const handleConfirmPayment = async (paymentId: string) => {
    if (!currentUser || !selectedAgreement) return;
    const res = await confirmPaymentByLandlord(paymentId, currentUser, selectedAgreement.id);
    if (res.success) {
      setFeedbackMsg({ type: 'success', text: 'Payment receipt confirmed.' });
      loadAgreementSubData(selectedAgreement.id);
    } else {
      setFeedbackMsg({ type: 'error', text: res.error || 'Failed to confirm payment.' });
    }
  };

  const handleRecordInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgreement || !currentUser) return;

    const res = await recordPropertyInspection(
      {
        agreementId: selectedAgreement.id,
        inspectionType: 'move_in',
        conductedBy: currentUser.id,
        roomName: inspRoom.trim(),
        conditionRating: inspRating,
        damageNotes: inspNotes.trim() || undefined,
        photoUrls: [
          'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=800&q=80',
        ],
      },
      currentUser,
    );

    if (res.success) {
      setFeedbackMsg({ type: 'success', text: 'Condition inspection entry logged.' });
      setShowInspectionForm(false);
      setInspRoom('');
      setInspNotes('');
      loadAgreementSubData(selectedAgreement.id);
    } else {
      setFeedbackMsg({ type: 'error', text: res.error || 'Failed to log inspection.' });
    }
  };

  const handleAcknowledgeInspection = async (inspId: string) => {
    const res = await acknowledgeInspection(inspId);
    if (res.success) {
      setFeedbackMsg({ type: 'success', text: 'Inspection condition mutually acknowledged.' });
      if (selectedAgreement) loadAgreementSubData(selectedAgreement.id);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgreement || !currentUser) return;

    const isLandlord = currentUser.id === selectedAgreement.landlordId;
    const revieweeId = isLandlord ? selectedAgreement.tenantId : selectedAgreement.landlordId;

    const res = await submitTenancyReview(
      {
        agreementId: selectedAgreement.id,
        reviewerId: currentUser.id,
        revieweeId,
        reviewerRole: isLandlord ? 'landlord' : 'tenant',
        communicationRating: revComm,
        maintenanceRating: revMaint,
        propertyCareRating: revCare,
        agreementClarityRating: revClarity,
        reviewTitle: revTitle.trim(),
        reviewContent: revContent.trim(),
      },
      currentUser,
    );

    if (res.success) {
      setFeedbackMsg({ type: 'success', text: 'Verified tenancy review published.' });
      setShowReviewForm(false);
      setRevTitle('');
      setRevContent('');
      loadAgreementSubData(selectedAgreement.id);
    } else {
      setFeedbackMsg({ type: 'error', text: res.error || 'Failed to submit review.' });
    }
  };

  const handleFileDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgreement || !currentUser) return;

    const isLandlord = currentUser.id === selectedAgreement.landlordId;
    const respondentId = isLandlord ? selectedAgreement.tenantId : selectedAgreement.landlordId;

    const res = await fileRentalDispute(
      {
        agreementId: selectedAgreement.id,
        initiatorId: currentUser.id,
        respondentId,
        disputeType: dispType,
        disputedAmount: Number(dispAmount),
        title: dispTitle.trim(),
        description: dispDesc.trim(),
        evidenceUrls: [],
      },
      currentUser,
    );

    if (res.success) {
      setFeedbackMsg({
        type: 'success',
        text: `Dispute ${res.dispute?.disputeNumber} filed for mediation review.`,
      });
      setShowDisputeForm(false);
      setDispTitle('');
      setDispDesc('');
      setDispAmount(0);
      loadAgreementSubData(selectedAgreement.id);
    } else {
      setFeedbackMsg({ type: 'error', text: res.error || 'Failed to file dispute.' });
    }
  };

  if (!isOpen) return null;

  const isCurrentLandlord = currentUser?.id === selectedAgreement?.landlordId;

  return (
    <div className="fixed inset-0 z-50 bg-scrim flex items-end sm:items-center justify-center sm:p-6">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rental-trust-modal-title"
        className="bg-surface border border-charcoal-900/10 w-full max-w-5xl rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92dvh] overflow-y-auto sm:overflow-hidden pb-safe text-charcoal-800"
      >
        {/* Top Header */}
        <div className="sticky top-0 z-10 shrink-0 bg-canvas border-b border-charcoal-900/10 px-5 sm:px-6 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="w-5 h-5 text-forest-700 shrink-0" aria-hidden="true" />
              <span className="text-xs uppercase tracking-widest font-semibold text-forest-700">
                Aashvo Rental Trust & Protection
              </span>
            </div>
            <h2
              id="rental-trust-modal-title"
              className="font-serif text-lg sm:text-xl font-bold text-forest-900"
            >
              Rental Trust Portal
            </h2>
            <p className="text-sm text-charcoal-500 max-w-xl mt-1">
              Documented tenancy agreements, transparent payment ledgers, verified condition
              logging, and mutual dispute resolution.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Rental Trust modal"
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full text-charcoal-500 hover:text-charcoal-800 hover:bg-ivory-300 transition-colors duration-200"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Legal Disclaimer Ribbon */}
        <div className="shrink-0 bg-sand-100 border-b border-charcoal-900/10 px-5 sm:px-6 py-2.5 flex items-start gap-2 text-xs text-charcoal-600">
          <Info className="w-4 h-4 text-forest-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong>Legal Notice:</strong> Aashvo provides an auditable digital trust ledger for
            landlords and tenants. Aashvo is not an escrow depository, banking financial
            intermediary, insurer, or judicial court.
          </span>
        </div>

        {/* Maharashtra Section 55 Leave and License Advisory */}
        {(selectedAgreement?.propertyLocality?.toLowerCase().includes('mumbai') ||
          selectedAgreement?.propertyLocality?.toLowerCase().includes('pune') ||
          selectedAgreement?.propertyLocality?.toLowerCase().includes('maharashtra') ||
          selectedAgreement?.termsSummary?.toLowerCase().includes('maharashtra')) && (
          <div className="shrink-0 bg-amber-50 border-b border-amber-200 px-5 sm:px-6 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <strong>
                Maharashtra Statutory Notice (Section 55, Maharashtra Rent Control Act 1999):
              </strong>
              <p className="mt-0.5 text-amber-900 leading-relaxed font-sans">
                Registration of all Leave and License agreements is compulsory under state law.
                Aashvo digital drafts serve as standardized negotiation records and must be formally
                executed and registered via Maharashtra&apos;s official e-filing portal
                (igrmaharashtra.gov.in) or Competent Authority.
              </p>
            </div>
          </div>
        )}

        {/* Load Error Alert */}
        {loadError && (
          <div
            role="alert"
            className="shrink-0 mx-5 sm:mx-6 mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1">
              <h3 className="font-sans tracking-normal font-bold">
                Unable to Load Rental Trust Records
              </h3>
              <p className="text-sm text-red-800 mt-0.5">{loadError}</p>
              <button
                onClick={loadAgreements}
                type="button"
                className="mt-2 min-h-[44px] text-sm font-semibold px-4 py-1 bg-red-100 hover:bg-red-200 rounded-xl transition-colors duration-200 text-red-900"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {/* Global Feedback Alert */}
        {feedbackMsg && (
          <div
            role={feedbackMsg.type === 'success' ? 'status' : 'alert'}
            className={`shrink-0 mx-5 sm:mx-6 mt-4 p-3 rounded-xl flex items-center justify-between text-sm ${
              feedbackMsg.type === 'success'
                ? 'bg-success/10 text-success border border-success/20'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackMsg.type === 'success' ? (
                <CheckCircle className="w-5 h-5 text-success" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-5 h-5 text-danger" aria-hidden="true" />
              )}
              <span>{feedbackMsg.text}</span>
            </div>
            <button
              onClick={() => setFeedbackMsg(null)}
              type="button"
              className="min-h-[44px] px-2 text-sm underline hover:no-underline ml-2 shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Tenancy Selector & Tabs Bar */}
        <div className="shrink-0 bg-surface border-b border-charcoal-900/10 px-5 sm:px-6 pt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          {/* Agreement Switcher */}
          {agreements.length > 0 && (
            <div className="flex items-center gap-2">
              <label
                htmlFor={`${fieldId}-lease`}
                className="text-xs font-semibold text-charcoal-500"
              >
                Lease:
              </label>
              <select
                id={`${fieldId}-lease`}
                value={selectedAgreement?.id}
                onChange={(e) => {
                  const match = agreements.find((a) => a.id === e.target.value);
                  if (match) setSelectedAgreement(match);
                }}
                className="min-h-[44px] min-w-0 max-w-full text-base sm:text-sm font-medium border border-sand-300 rounded-xl px-3 py-1.5 bg-sand-50 focus:outline-none focus:ring-2 focus:ring-forest-600"
              >
                {agreements.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.propertyTitle} ({ag.agreementStatus.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Navigation Tabs */}
          <div
            className="flex items-center gap-1 overflow-x-auto no-scrollbar w-full sm:w-auto"
            role="tablist"
            aria-label="Rental Trust sections"
          >
            {[
              { id: 'agreements', label: 'Agreements', icon: FileText },
              { id: 'payments', label: 'Payment Ledger', icon: CreditCard },
              { id: 'inspections', label: 'Inspections', icon: Camera },
              { id: 'reviews', label: 'Reputation', icon: Star },
              { id: 'disputes', label: 'Disputes', icon: AlertTriangle },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(tab.id as TabType);
                    setFeedbackMsg(null);
                  }}
                  type="button"
                  className={`min-h-[44px] flex items-center gap-2 px-3.5 py-2.5 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors duration-200 ${
                    isActive
                      ? 'border-forest-800 text-forest-900 bg-sand-50/50'
                      : 'border-transparent text-charcoal-500 hover:text-charcoal-800 hover:border-sand-300'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Tab Body */}
        <div className="p-5 sm:p-6 shrink-0 sm:shrink sm:flex-1 sm:overflow-y-auto bg-ivory-100">
          {!currentUser ? (
            <div className="text-center py-16 bg-surface rounded-2xl border border-dashed border-charcoal-900/10 p-8 max-w-md mx-auto">
              <ShieldCheck className="w-12 h-12 text-forest-700 mx-auto mb-3" aria-hidden="true" />
              <h3 className="font-serif text-lg font-bold text-charcoal-800">
                Sign in to view Rental Trust
              </h3>
              <p className="text-sm text-charcoal-500 mt-1 mb-6 leading-relaxed">
                Tenancy agreements, verified payment receipts, inspection checklists, and deposit
                dispute resolution are tied to your verified account.
              </p>
              <button
                onClick={() => {
                  onClose();
                  openAuthModal('signin');
                }}
                type="button"
                className="min-h-[44px] px-6 py-2.5 bg-forest-700 hover:bg-forest-800 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors duration-200"
              >
                Sign In or Register
              </button>
            </div>
          ) : isLoading ? (
            <div role="status" className="text-center py-16">
              <Clock className="w-8 h-8 text-forest-600 mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm text-charcoal-500">Loading verified tenancy records...</p>
            </div>
          ) : !selectedAgreement ? (
            <div className="text-center py-16 bg-surface rounded-xl border border-dashed border-charcoal-900/10 p-8">
              <FileText className="w-12 h-12 text-sand-400 mx-auto mb-3" aria-hidden="true" />
              <h3 className="font-serif text-lg font-bold text-charcoal-800">
                No Active Tenancy Agreements
              </h3>
              <p className="text-sm text-charcoal-500 max-w-md mx-auto mt-1 mb-4">
                Tenancy agreements are established when an inquiry is approved between a verified
                host and tenant.
              </p>
            </div>
          ) : (
            <>
              {/* ========================================================= */}
              {/* TAB 1: AGREEMENTS (FEATURE D) */}
              {/* ========================================================= */}
              {activeTab === 'agreements' && (
                <div className="space-y-6">
                  <div className="bg-surface border border-charcoal-900/10 rounded-2xl p-6 shadow-soft">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-charcoal-900/10 pb-4 mb-4">
                      <div>
                        <span className="text-xs uppercase tracking-wider font-semibold px-2.5 py-0.5 rounded-full bg-success/10 text-success">
                          {selectedAgreement.agreementStatus.toUpperCase()} LEASE
                        </span>
                        <h3 className="text-xl font-serif font-bold text-charcoal-900 mt-2">
                          {selectedAgreement.propertyTitle}
                        </h3>
                        <p className="text-sm text-charcoal-500">
                          {selectedAgreement.propertyLocality}
                        </p>
                      </div>
                      {selectedAgreement.documentUrl && (
                        <a
                          href={selectedAgreement.documentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-sand-100 hover:bg-sand-200 text-forest-900 rounded-xl text-sm font-semibold border border-charcoal-900/10 transition-colors duration-200"
                        >
                          <FileText className="w-4 h-4 text-forest-700" aria-hidden="true" />
                          View Draft Agreement PDF
                        </a>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                      <div className="p-3 bg-sand-50 rounded-xl">
                        <span className="text-xs text-charcoal-500 block">Monthly Rent</span>
                        <span className="font-serif text-lg font-bold text-forest-900">
                          {formatINR(selectedAgreement.monthlyRent)}/mo
                        </span>
                      </div>
                      <div className="p-3 bg-sand-50 rounded-xl">
                        <span className="text-xs text-charcoal-500 block">Security Deposit</span>
                        <span className="font-serif text-lg font-bold text-charcoal-800">
                          {formatINR(selectedAgreement.securityDeposit)}
                        </span>
                      </div>
                      <div className="p-3 bg-sand-50 rounded-xl">
                        <span className="text-xs text-charcoal-500 block">Commencement</span>
                        <span className="text-sm font-semibold text-charcoal-800">
                          {selectedAgreement.startDate}
                        </span>
                      </div>
                      <div className="p-3 bg-sand-50 rounded-xl">
                        <span className="text-xs text-charcoal-500 block">Expiration</span>
                        <span className="text-sm font-semibold text-charcoal-800">
                          {selectedAgreement.endDate}
                        </span>
                      </div>
                    </div>

                    <div className="border-t border-charcoal-900/10 pt-4">
                      <h4 className="text-sm font-bold text-charcoal-700 mb-2">
                        Parties to Tenancy
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                        <div className="p-3 bg-surface border border-charcoal-900/10 rounded-xl">
                          <span className="text-xs text-forest-700 font-semibold block">
                            Landlord / Owner
                          </span>
                          <p className="font-bold text-charcoal-800">
                            {selectedAgreement.landlordName}
                          </p>
                          <p className="text-sm text-charcoal-500">
                            {selectedAgreement.landlordEmail || 'Verified Host'}
                          </p>
                        </div>
                        <div className="p-3 bg-surface border border-charcoal-900/10 rounded-xl">
                          <span className="text-xs text-forest-700 font-semibold block">
                            Resident Tenant
                          </span>
                          <p className="font-bold text-charcoal-800">
                            {selectedAgreement.tenantName}
                          </p>
                          <p className="text-sm text-charcoal-500">
                            {selectedAgreement.tenantEmail || 'Verified Tenant'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {selectedAgreement.termsSummary && (
                      <div className="mt-4 p-3 bg-sand-50 rounded-xl text-xs text-charcoal-700">
                        <strong className="block text-charcoal-900 mb-1">
                          Key Contractual Terms:
                        </strong>
                        {selectedAgreement.termsSummary}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB 2: PAYMENT LEDGER & DEPOSIT (FEATURES A & C) */}
              {/* ========================================================= */}
              {activeTab === 'payments' && (
                <div className="space-y-6">
                  {/* Financial Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-surface border border-charcoal-900/10 rounded-2xl p-4">
                      <span className="text-xs text-charcoal-500 block">
                        Total Confirmed Rent Paid
                      </span>
                      <span className="font-serif text-2xl font-bold text-forest-900">
                        {formatINR(
                          payments
                            .filter(
                              (p) =>
                                p.paymentCategory === 'rent' &&
                                p.verificationStatus === 'confirmed_by_landlord',
                            )
                            .reduce((sum, p) => sum + p.amount, 0),
                        )}
                      </span>
                    </div>
                    <div className="bg-surface border border-charcoal-900/10 rounded-2xl p-4">
                      <span className="text-xs text-charcoal-500 block">
                        Agreed Security Deposit Held
                      </span>
                      <span className="font-serif text-2xl font-bold text-charcoal-800">
                        {formatINR(selectedAgreement.securityDeposit)}
                      </span>
                      <span className="text-caption text-charcoal-500 block mt-1">
                        Directly held by owner
                      </span>
                    </div>
                    <div className="bg-surface border border-charcoal-900/10 rounded-2xl p-4">
                      <span className="text-xs text-charcoal-500 block">Pending Confirmations</span>
                      <span className="font-serif text-2xl font-bold text-amber-700">
                        {
                          payments.filter((p) => p.verificationStatus === 'pending_confirmation')
                            .length
                        }{' '}
                        records
                      </span>
                    </div>
                  </div>

                  {/* Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-serif font-bold text-lg text-charcoal-800">
                      Payment History
                    </h3>
                    <button
                      type="button"
                      aria-expanded={showPaymentForm}
                      aria-controls={`${fieldId}-payment-form`}
                      onClick={() => setShowPaymentForm(!showPaymentForm)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors duration-200"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      Record Payment Proof
                    </button>
                  </div>

                  {/* Record Payment Form Modal / Drawer */}
                  {showPaymentForm && (
                    <form
                      id={`${fieldId}-payment-form`}
                      onSubmit={handleRecordPayment}
                      className="bg-surface border border-forest-200 rounded-2xl p-5 shadow-soft space-y-4"
                    >
                      <div className="flex items-center justify-between border-b border-charcoal-900/10 pb-2">
                        <h4 className="font-bold text-sm text-forest-900">
                          Record Rent or Deposit Payment
                        </h4>
                        <button
                          type="button"
                          onClick={() => setShowPaymentForm(false)}
                          aria-label="Close payment form"
                          className="w-11 h-11 -mr-2 shrink-0 inline-flex items-center justify-center rounded-full text-charcoal-500 hover:text-charcoal-800 hover:bg-ivory-300 transition-colors duration-200"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label
                            htmlFor={`${fieldId}-amount`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Amount (₹)
                          </label>
                          <input
                            id={`${fieldId}-amount`}
                            type="number"
                            required
                            min="1"
                            value={paymentAmount || ''}
                            onChange={(e) => setPaymentAmount(Number(e.target.value))}
                            placeholder="e.g. 22000"
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`${fieldId}-category`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Category
                          </label>
                          <select
                            id={`${fieldId}-category`}
                            value={paymentCategory}
                            onChange={(e) => setPaymentCategory(e.target.value as PaymentCategory)}
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          >
                            <option value="rent">Monthly Rent</option>
                            <option value="security_deposit">Security Deposit</option>
                            <option value="utility">Utilities (Electricity/Water)</option>
                            <option value="maintenance">Maintenance Charge</option>
                            <option value="move_out_settlement">Move-out Settlement</option>
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`${fieldId}-reference-utr`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Reference / UTR
                          </label>
                          <input
                            id={`${fieldId}-reference-utr`}
                            type="text"
                            value={paymentRef}
                            onChange={(e) => setPaymentRef(e.target.value)}
                            placeholder="UPI / IMPS reference"
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor={`${fieldId}-notes-context`}
                          className="text-xs font-semibold text-charcoal-700 block mb-1"
                        >
                          Notes / Context
                        </label>
                        <input
                          id={`${fieldId}-notes-context`}
                          type="text"
                          value={paymentNotes}
                          onChange={(e) => setPaymentNotes(e.target.value)}
                          placeholder="e.g. Paid via GooglePay for August 2026 rent"
                          className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowPaymentForm(false)}
                          className="min-h-[44px] px-4 py-2 border border-charcoal-900/10 rounded-xl text-sm font-semibold text-charcoal-600 hover:bg-sand-100"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="min-h-[44px] px-5 py-2 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-sm font-semibold"
                        >
                          Submit for Confirmation
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Payment Table */}
                  <div className="bg-surface border border-charcoal-900/10 rounded-2xl overflow-x-auto shadow-soft">
                    {payments.length === 0 ? (
                      <div className="p-8 text-center text-sm text-charcoal-500">
                        No payments recorded yet for this tenancy.
                      </div>
                    ) : (
                      <table className="w-full min-w-[40rem] text-left text-sm">
                        <thead className="bg-sand-50 border-b border-charcoal-900/10 text-xs font-semibold text-charcoal-600">
                          <tr>
                            <th scope="col" className="p-3.5">
                              Date
                            </th>
                            <th scope="col" className="p-3.5">
                              Category
                            </th>
                            <th scope="col" className="p-3.5">
                              Amount
                            </th>
                            <th scope="col" className="p-3.5">
                              Reference
                            </th>
                            <th scope="col" className="p-3.5">
                              Verification
                            </th>
                            <th scope="col" className="p-3.5 text-right">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-sand-100">
                          {payments.map((p) => (
                            <tr key={p.id} className="hover:bg-sand-50/50">
                              <td className="p-3.5 text-xs text-charcoal-600">{p.paymentDate}</td>
                              <td className="p-3.5">
                                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-sand-100 text-charcoal-800">
                                  {p.paymentCategory.replace('_', ' ').toUpperCase()}
                                </span>
                              </td>
                              <td className="p-3.5 font-bold font-serif text-forest-900">
                                {formatINR(p.amount)}
                              </td>
                              <td className="p-3.5 text-xs font-mono text-charcoal-500">
                                {p.transactionReference || 'N/A'}
                              </td>
                              <td className="p-3.5">
                                {p.verificationStatus === 'confirmed_by_landlord' ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-success bg-success/10 px-2 py-0.5 rounded-full border border-success/20">
                                    <CheckCircle
                                      className="w-3 h-3 text-success"
                                      aria-hidden="true"
                                    />
                                    Confirmed by Owner
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                                    <Clock className="w-3 h-3 text-amber-700" aria-hidden="true" />
                                    Pending Confirmation
                                  </span>
                                )}
                              </td>
                              <td className="p-3.5 text-right">
                                {isCurrentLandlord &&
                                p.verificationStatus === 'pending_confirmation' ? (
                                  <button
                                    onClick={() => handleConfirmPayment(p.id)}
                                    className="min-h-[44px] px-3 py-1 bg-success hover:bg-success/90 text-white text-sm font-semibold rounded-xl shadow-sm"
                                  >
                                    Confirm Receipt
                                  </button>
                                ) : (
                                  <span className="text-xs text-charcoal-400">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB 3: CONDITION INSPECTIONS (FEATURE E) */}
              {/* ========================================================= */}
              {activeTab === 'inspections' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif font-bold text-lg text-charcoal-800">
                        Property Condition Inspection Logs
                      </h3>
                      <p className="text-sm text-charcoal-500">
                        Timestamped room-by-room condition logs preventing deposit disputes at
                        move-out.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedAgreement && (
                        <button
                          onClick={() => setShowMoveInChecklist(true)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-sand-200 hover:bg-sand-300 text-forest-900 rounded-xl text-sm font-semibold shadow-xs transition-colors duration-200"
                        >
                          <ClipboardCheck className="w-4 h-4 text-forest-800" aria-hidden="true" />
                          Move-In Checklist
                        </button>
                      )}
                      <button
                        type="button"
                        aria-expanded={showInspectionForm}
                        aria-controls={`${fieldId}-inspection-form`}
                        onClick={() => setShowInspectionForm(!showInspectionForm)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors duration-200"
                      >
                        <Camera className="w-4 h-4" aria-hidden="true" />
                        Log Condition
                      </button>
                    </div>
                  </div>

                  {showInspectionForm && (
                    <form
                      id={`${fieldId}-inspection-form`}
                      onSubmit={handleRecordInspection}
                      className="bg-surface border border-forest-200 rounded-2xl p-5 shadow-soft space-y-4"
                    >
                      <h4 className="font-bold text-sm text-forest-900 border-b border-charcoal-900/10 pb-2">
                        Log Move-In / Move-Out Room Condition
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor={`${fieldId}-room-or-area`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Room or Area
                          </label>
                          <input
                            id={`${fieldId}-room-or-area`}
                            type="text"
                            required
                            value={inspRoom}
                            onChange={(e) => setInspRoom(e.target.value)}
                            placeholder="e.g. Master Bedroom, Modular Kitchen"
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`${fieldId}-condition-rating`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Condition Rating
                          </label>
                          <select
                            id={`${fieldId}-condition-rating`}
                            value={inspRating}
                            onChange={(e) => setInspRating(e.target.value as ConditionRating)}
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          >
                            <option value="pristine">Pristine (Flawless, New)</option>
                            <option value="good">Good (Clean, Normal Wear)</option>
                            <option value="fair">Fair (Minor Scuffs/Marks)</option>
                            <option value="damaged">Damaged (Requires Repair)</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor={`${fieldId}-notes-existing-defects`}
                          className="text-xs font-semibold text-charcoal-700 block mb-1"
                        >
                          Notes & Existing Defects
                        </label>
                        <textarea
                          id={`${fieldId}-notes-existing-defects`}
                          rows={2}
                          value={inspNotes}
                          onChange={(e) => setInspNotes(e.target.value)}
                          placeholder="Note any pre-existing scratches, paint marks, or appliance states..."
                          className="w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowInspectionForm(false)}
                          className="min-h-[44px] px-4 py-2 border border-charcoal-900/10 rounded-xl text-sm font-semibold text-charcoal-600 hover:bg-sand-100"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="min-h-[44px] px-5 py-2 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-sm font-semibold"
                        >
                          Save Inspection Entry
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {inspections.length === 0 ? (
                      <div className="col-span-2 p-8 text-center bg-surface rounded-xl border border-charcoal-900/10 text-sm text-charcoal-500">
                        No property condition inspections logged yet.
                      </div>
                    ) : (
                      inspections.map((item) => (
                        <div
                          key={item.id}
                          className="bg-surface border border-charcoal-900/10 rounded-2xl p-4 shadow-soft flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-xs uppercase font-semibold text-forest-700">
                                {item.inspectionType.replace('_', ' ').toUpperCase()}
                              </span>
                              <span
                                className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                                  item.conditionRating === 'pristine'
                                    ? 'bg-success/10 text-success'
                                    : item.conditionRating === 'good'
                                      ? 'bg-forest-100 text-forest-800'
                                      : item.conditionRating === 'fair'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {item.conditionRating.toUpperCase()}
                              </span>
                            </div>
                            <h4 className="font-serif font-bold text-base text-charcoal-900">
                              {item.roomName}
                            </h4>
                            <p className="text-xs text-charcoal-500 mb-2">
                              Logged on {item.inspectionDate} by {item.conductedByName}
                            </p>
                            {item.damageNotes && (
                              <p className="text-xs text-charcoal-700 bg-sand-50 p-2.5 rounded-lg border border-charcoal-900/10 mb-3">
                                {item.damageNotes}
                              </p>
                            )}
                            {item.photoUrls.length > 0 && (
                              <div className="flex gap-2 overflow-x-auto pb-2">
                                {item.photoUrls.map((url, i) => (
                                  <img
                                    key={i}
                                    src={url}
                                    alt={`Inspection of ${item.roomName}`}
                                    className="w-16 h-16 object-cover rounded-lg border border-charcoal-900/10"
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="border-t border-charcoal-900/10 pt-3 mt-3 flex items-center justify-between text-xs">
                            {item.acknowledgedByCounterparty ? (
                              <span className="inline-flex items-center gap-1 text-success font-semibold">
                                <CheckCircle
                                  className="w-3.5 h-3.5 text-success"
                                  aria-hidden="true"
                                />
                                Mutually Acknowledged
                              </span>
                            ) : (
                              <button
                                onClick={() => handleAcknowledgeInspection(item.id)}
                                className="min-h-[44px] px-3 py-1 bg-sand-200 hover:bg-sand-300 text-charcoal-800 font-semibold rounded-xl text-sm transition-colors duration-200"
                              >
                                Acknowledge Log
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB 4: VERIFIED REVIEWS (FEATURE B) */}
              {/* ========================================================= */}
              {activeTab === 'reviews' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif font-bold text-lg text-charcoal-800">
                        Two-Sided Verified Tenancy Reviews
                      </h3>
                      <p className="text-sm text-charcoal-500">
                        Reviews can only be submitted by counterparties following genuine tenancy
                        agreements.
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-expanded={showReviewForm}
                      aria-controls={`${fieldId}-review-form`}
                      onClick={() => setShowReviewForm(!showReviewForm)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors duration-200"
                    >
                      <Star className="w-4 h-4 text-sand-300" aria-hidden="true" />
                      Write Tenancy Review
                    </button>
                  </div>

                  {showReviewForm && (
                    <form
                      id={`${fieldId}-review-form`}
                      onSubmit={handleSubmitReview}
                      className="bg-surface border border-forest-200 rounded-2xl p-5 shadow-soft space-y-4"
                    >
                      <h4 className="font-bold text-sm text-forest-900 border-b border-charcoal-900/10 pb-2">
                        Write Verified Tenancy Review for{' '}
                        {isCurrentLandlord
                          ? selectedAgreement.tenantName
                          : selectedAgreement.landlordName}
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <label
                            htmlFor={`${fieldId}-communication`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Communication
                          </label>
                          <select
                            id={`${fieldId}-communication`}
                            value={revComm}
                            onChange={(e) => setRevComm(Number(e.target.value))}
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          >
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {n} Stars
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`${fieldId}-maintenance-care`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Maintenance / Care
                          </label>
                          <select
                            id={`${fieldId}-maintenance-care`}
                            value={revMaint}
                            onChange={(e) => setRevMaint(Number(e.target.value))}
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          >
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {n} Stars
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`${fieldId}-property-care`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Property Care
                          </label>
                          <select
                            id={`${fieldId}-property-care`}
                            value={revCare}
                            onChange={(e) => setRevCare(Number(e.target.value))}
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          >
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {n} Stars
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`${fieldId}-terms-clarity`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Terms Clarity
                          </label>
                          <select
                            id={`${fieldId}-terms-clarity`}
                            value={revClarity}
                            onChange={(e) => setRevClarity(Number(e.target.value))}
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          >
                            {[5, 4, 3, 2, 1].map((n) => (
                              <option key={n} value={n}>
                                {n} Stars
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor={`${fieldId}-headline`}
                          className="text-xs font-semibold text-charcoal-700 block mb-1"
                        >
                          Headline
                        </label>
                        <input
                          id={`${fieldId}-headline`}
                          type="text"
                          required
                          value={revTitle}
                          onChange={(e) => setRevTitle(e.target.value)}
                          placeholder="e.g. Transparent and respectful landlord experience"
                          className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`${fieldId}-detailed-review`}
                          className="text-xs font-semibold text-charcoal-700 block mb-1"
                        >
                          Detailed Review
                        </label>
                        <textarea
                          id={`${fieldId}-detailed-review`}
                          rows={3}
                          required
                          value={revContent}
                          onChange={(e) => setRevContent(e.target.value)}
                          placeholder="Describe the tenancy experience, promptness of maintenance, and deposit settlement clarity..."
                          className="w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowReviewForm(false)}
                          className="min-h-[44px] px-4 py-2 border border-charcoal-900/10 rounded-xl text-sm font-semibold text-charcoal-600 hover:bg-sand-100"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="min-h-[44px] px-5 py-2 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-sm font-semibold"
                        >
                          Publish Verified Review
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-4">
                    {reviews.length === 0 ? (
                      <div className="p-8 text-center bg-surface rounded-xl border border-charcoal-900/10 text-sm text-charcoal-500">
                        No reviews published yet for this tenancy.
                      </div>
                    ) : (
                      reviews.map((r) => (
                        <div
                          key={r.id}
                          className="bg-surface border border-charcoal-900/10 rounded-2xl p-5 shadow-soft"
                        >
                          <div className="flex items-start justify-between">
                            <div>
                              <div className="flex items-center gap-1.5 mb-1">
                                <span className="font-bold text-forest-900 font-serif text-lg">
                                  {r.overallRating.toFixed(1)}
                                </span>
                                <div className="flex text-amber-700">
                                  {[...Array(5)].map((_, i) => (
                                    <Star
                                      key={i}
                                      className={`w-4 h-4 ${i < Math.round(r.overallRating) ? 'fill-current' : 'text-sand-300'}`}
                                      aria-hidden="true"
                                    />
                                  ))}
                                </div>
                                <span className="text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-sand-100 text-charcoal-700 ml-2">
                                  By {r.reviewerRole.toUpperCase()}
                                </span>
                              </div>
                              <h4 className="font-bold text-charcoal-900 text-base">
                                {r.reviewTitle}
                              </h4>
                              <p className="text-sm text-charcoal-500">
                                Verified review by {r.reviewerName} on{' '}
                                {new Date(r.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                          <p className="text-sm text-charcoal-700 mt-3 bg-sand-50/50 p-3 rounded-lg border border-charcoal-900/10">
                            {r.reviewContent}
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-charcoal-600 mt-3 pt-3 border-t border-charcoal-900/10">
                            <span>
                              Communication: <strong>{r.communicationRating}/5</strong>
                            </span>
                            <span>
                              Maintenance: <strong>{r.maintenanceRating}/5</strong>
                            </span>
                            <span>
                              Property Care: <strong>{r.propertyCareRating}/5</strong>
                            </span>
                            <span>
                              Agreement Clarity: <strong>{r.agreementClarityRating}/5</strong>
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* TAB 5: DISPUTE MEDIATION (FEATURE F) */}
              {/* ========================================================= */}
              {activeTab === 'disputes' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif font-bold text-lg text-charcoal-800">
                        Rental Dispute Mediation
                      </h3>
                      <p className="text-sm text-charcoal-500">
                        Structured mediation for deposit deductions, repairs, and agreement
                        disagreements.
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-expanded={showDisputeForm}
                      aria-controls={`${fieldId}-dispute-form`}
                      onClick={() => setShowDisputeForm(!showDisputeForm)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 bg-danger hover:bg-red-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors duration-200"
                    >
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                      File Dispute
                    </button>
                  </div>

                  {showDisputeForm && (
                    <form
                      id={`${fieldId}-dispute-form`}
                      onSubmit={handleFileDispute}
                      className="bg-surface border border-red-200 rounded-2xl p-5 shadow-soft space-y-4"
                    >
                      <h4 className="font-bold text-sm text-red-900 border-b border-charcoal-900/10 pb-2">
                        Initiate Community Mediation Case
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor={`${fieldId}-dispute-category`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Dispute Category
                          </label>
                          <select
                            id={`${fieldId}-dispute-category`}
                            value={dispType}
                            onChange={(e) => setDispType(e.target.value as DisputeType)}
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          >
                            <option value="security_deposit">Security Deposit Withholding</option>
                            <option value="unauthorized_deduction">
                              Unauthorized Repair Deductions
                            </option>
                            <option value="repair_maintenance">Unresolved Critical Repairs</option>
                            <option value="agreement_terms">
                              Disagreement on Notice / Agreement Terms
                            </option>
                            <option value="property_damage">Alleged Property Damage</option>
                            <option value="privacy_unauthorized_entry">
                              Unauthorized Landlord Entry / Privacy
                            </option>
                            <option value="misrepresentation">Listing Misrepresentation</option>
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`${fieldId}-disputed-amount-if`}
                            className="text-xs font-semibold text-charcoal-700 block mb-1"
                          >
                            Disputed Amount (₹ if applicable)
                          </label>
                          <input
                            id={`${fieldId}-disputed-amount-if`}
                            type="number"
                            min="0"
                            value={dispAmount || ''}
                            onChange={(e) => setDispAmount(Number(e.target.value))}
                            placeholder="e.g. 15000"
                            className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor={`${fieldId}-dispute-title`}
                          className="text-xs font-semibold text-charcoal-700 block mb-1"
                        >
                          Dispute Title
                        </label>
                        <input
                          id={`${fieldId}-dispute-title`}
                          type="text"
                          required
                          value={dispTitle}
                          onChange={(e) => setDispTitle(e.target.value)}
                          placeholder="e.g. Full deposit not refunded after move-out"
                          className="min-h-[44px] w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`${fieldId}-statement-of-facts`}
                          className="text-xs font-semibold text-charcoal-700 block mb-1"
                        >
                          Statement of Facts & Evidence
                        </label>
                        <textarea
                          id={`${fieldId}-statement-of-facts`}
                          rows={4}
                          required
                          value={dispDesc}
                          onChange={(e) => setDispDesc(e.target.value)}
                          placeholder="Detail the timeline, prior communication, and references to move-in/out inspection logs..."
                          className="w-full text-base sm:text-sm border border-sand-300 rounded-xl p-2 focus:ring-2 focus:ring-forest-600 focus:outline-none"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowDisputeForm(false)}
                          className="min-h-[44px] px-4 py-2 border border-charcoal-900/10 rounded-xl text-sm font-semibold text-charcoal-600 hover:bg-sand-100"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="min-h-[44px] px-5 py-2 bg-danger hover:bg-red-700 text-white rounded-xl text-sm font-semibold"
                        >
                          Submit Dispute for Mediation
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-4">
                    {disputes.length === 0 ? (
                      <div className="p-8 text-center bg-surface rounded-xl border border-charcoal-900/10 text-sm text-charcoal-500">
                        No active or resolved disputes on record for this tenancy.
                      </div>
                    ) : (
                      disputes.map((d) => (
                        <div
                          key={d.id}
                          className="bg-surface border border-charcoal-900/10 rounded-2xl p-5 shadow-soft"
                        >
                          <div className="flex items-start justify-between">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <span className="font-mono text-xs font-bold text-red-800 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                                  {d.disputeNumber}
                                </span>
                                <span className="text-xs uppercase font-semibold px-2 py-0.5 rounded bg-sand-100 text-charcoal-700">
                                  {d.status.replace('_', ' ').toUpperCase()}
                                </span>
                              </div>
                              <h4 className="font-bold text-charcoal-900 text-base">{d.title}</h4>
                              <p className="text-sm text-charcoal-500">
                                Filed by {d.initiatorName} on{' '}
                                {new Date(d.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                            {d.disputedAmount > 0 && (
                              <div className="text-right">
                                <span className="text-xs text-charcoal-400 block">
                                  Disputed Sum
                                </span>
                                <span className="font-serif font-bold text-lg text-red-700">
                                  {formatINR(d.disputedAmount)}
                                </span>
                              </div>
                            )}
                          </div>
                          <p className="text-sm text-charcoal-700 mt-3 bg-sand-50 p-3 rounded-lg border border-charcoal-900/10">
                            {d.description}
                          </p>
                          {d.resolutionSummary && (
                            <div className="mt-3 p-3 bg-success/10 border border-success/20 rounded-lg text-xs text-success">
                              <strong>Mediation Outcome:</strong> {d.resolutionSummary}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="shrink-0 bg-surface border-t border-charcoal-900/10 py-3 px-5 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-charcoal-500">
          <span>Protected by Aashvo Row Level Security & Encryption</span>
          <button
            onClick={onClose}
            type="button"
            className="min-h-[44px] px-5 py-2 bg-sand-200 hover:bg-sand-300 text-charcoal-800 text-sm rounded-xl font-semibold transition-colors duration-200"
          >
            Close Portal
          </button>
        </div>

        {showMoveInChecklist && selectedAgreement && (
          <MoveInChecklistModal
            isOpen={showMoveInChecklist}
            onClose={() => setShowMoveInChecklist(false)}
            agreement={selectedAgreement}
            onChecklistSaved={() => {
              setShowMoveInChecklist(false);
              loadAgreementSubData(selectedAgreement.id);
            }}
          />
        )}
      </div>
    </div>
  );
};
