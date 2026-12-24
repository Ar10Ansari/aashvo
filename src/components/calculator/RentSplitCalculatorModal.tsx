import React, { useState, useMemo, useId, useRef } from 'react';
import {
  X,
  Calculator,
  Users,
  Percent,
  Sliders,
  Plus,
  Trash2,
  Copy,
  Check,
  Share2,
  AlertCircle,
  ShieldAlert,
} from 'lucide-react';
import {
  calculateRentSplit,
  exportBreakdownText,
  serializeCalculatorState,
} from '../../services/rentCalculatorService';
import type { CalculateRentSplitInput, FlatmateRoomConfig } from '@aashvo/contracts';
import { useDialog } from '../../hooks/useDialog';

interface RentSplitCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialRent?: number;
  initialDeposit?: number;
}

export const RentSplitCalculatorModal: React.FC<RentSplitCalculatorModalProps> = ({
  isOpen,
  onClose,
  initialRent = 30000,
  initialDeposit = 60000,
}) => {
  const [splitMethod, setSplitMethod] = useState<'equal' | 'custom' | 'percentage'>('equal');
  const [totalMonthlyRent, setTotalMonthlyRent] = useState<number>(initialRent);
  const [totalDeposit, setTotalDeposit] = useState<number>(initialDeposit);

  // Utilities
  const [showUtilities, setShowUtilities] = useState<boolean>(true);
  const [electricity, setElectricity] = useState<number>(2500);
  const [water, setWater] = useState<number>(500);
  const [wifi, setWifi] = useState<number>(1000);
  const [maintenance, setMaintenance] = useState<number>(2000);
  const [housekeeping, setHousekeeping] = useState<number>(0);
  const [other, setOther] = useState<number>(0);

  // Flatmates
  const [flatmates, setFlatmates] = useState<FlatmateRoomConfig[]>([
    { flatmateName: 'You (Room 1)', customRentAmount: 16000, percentageShare: 50 },
    { flatmateName: 'Flatmate 2 (Room 2)', customRentAmount: 14000, percentageShare: 50 },
  ]);

  const [copiedText, setCopiedText] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Compute breakdown
  const input: CalculateRentSplitInput = useMemo(
    () => ({
      splitMethod,
      totalMonthlyRent: Number(totalMonthlyRent) || 0,
      totalDeposit: Number(totalDeposit) || 0,
      utilities: showUtilities
        ? {
            electricity: Number(electricity) || 0,
            water: Number(water) || 0,
            wifi: Number(wifi) || 0,
            maintenance: Number(maintenance) || 0,
            housekeeping: Number(housekeeping) || 0,
            other: Number(other) || 0,
          }
        : {},
      flatmates,
    }),
    [
      splitMethod,
      totalMonthlyRent,
      totalDeposit,
      showUtilities,
      electricity,
      water,
      wifi,
      maintenance,
      housekeeping,
      other,
      flatmates,
    ],
  );

  const summary = useMemo(() => calculateRentSplit(input), [input]);

  const panelRef = useRef<HTMLDivElement>(null);
  const fieldId = useId();
  useDialog(panelRef, { open: isOpen, onClose });

  if (!isOpen) return null;

  const handleAddFlatmate = () => {
    const nextIdx = flatmates.length + 1;
    setFlatmates((prev) => [
      ...prev,
      {
        flatmateName: `Flatmate ${nextIdx}`,
        customRentAmount: 0,
        percentageShare: 0,
      },
    ]);
  };

  const handleRemoveFlatmate = (index: number) => {
    if (flatmates.length <= 1) return;
    setFlatmates((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateFlatmate = (index: number, updates: Partial<FlatmateRoomConfig>) => {
    setFlatmates((prev) => prev.map((fm, i) => (i === index ? { ...fm, ...updates } : fm)));
  };

  const handleCopyText = async () => {
    const text = exportBreakdownText(summary);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleCopyShareLink = async () => {
    const token = serializeCalculatorState(input);
    const url = `${window.location.origin}?split=${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback
    }
  };

  const currency = (val: number) => `₹${Math.round(val).toLocaleString('en-IN')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-scrim">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rent-split-title"
        className="bg-canvas rounded-t-3xl sm:rounded-3xl sm:max-w-4xl w-full max-h-[92dvh] sm:max-h-[90dvh] shadow-2xl border border-charcoal-900/10 flex flex-col overflow-hidden pb-safe"
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 bg-canvas border-b border-charcoal-900/10 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="hidden sm:flex w-10 h-10 shrink-0 rounded-xl bg-forest-800 text-white items-center justify-center shadow-xs">
              <Calculator className="w-5 h-5 text-sand-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="rent-split-title"
                className="font-serif font-bold text-lg sm:text-xl text-forest-900"
              >
                AASHVO Rent & Expense Split Calculator
              </h2>
              <p className="text-sm text-charcoal-500">
                Fair, transparent co-living allocations for rooms, utilities & deposits
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rent split calculator"
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full text-charcoal-500 hover:text-charcoal-800 hover:bg-ivory-300 transition-colors duration-200"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 bg-ivory-100">
          {/* Split Mode Selector */}
          <div
            role="group"
            aria-label="Split method"
            className="grid grid-cols-3 gap-1.5 sm:gap-2 bg-charcoal-100 p-1.5 rounded-2xl"
          >
            <button
              type="button"
              aria-pressed={splitMethod === 'equal'}
              onClick={() => setSplitMethod('equal')}
              className={`min-h-[44px] py-2 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors duration-200 ${
                splitMethod === 'equal'
                  ? 'bg-surface text-forest-900 shadow-soft'
                  : 'text-charcoal-600 hover:text-charcoal-900'
              }`}
            >
              <Users
                className="hidden sm:block w-4 h-4 shrink-0 text-forest-700"
                aria-hidden="true"
              />
              <span>Equal Split</span>
            </button>
            <button
              type="button"
              aria-pressed={splitMethod === 'custom'}
              onClick={() => setSplitMethod('custom')}
              className={`min-h-[44px] py-2 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors duration-200 ${
                splitMethod === 'custom'
                  ? 'bg-surface text-forest-900 shadow-soft'
                  : 'text-charcoal-600 hover:text-charcoal-900'
              }`}
            >
              <Sliders
                className="hidden sm:block w-4 h-4 shrink-0 text-forest-700"
                aria-hidden="true"
              />
              <span>Room Tiers</span>
            </button>
            <button
              type="button"
              aria-pressed={splitMethod === 'percentage'}
              onClick={() => setSplitMethod('percentage')}
              className={`min-h-[44px] py-2 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors duration-200 ${
                splitMethod === 'percentage'
                  ? 'bg-surface text-forest-900 shadow-soft'
                  : 'text-charcoal-600 hover:text-charcoal-900'
              }`}
            >
              <Percent
                className="hidden sm:block w-4 h-4 shrink-0 text-forest-700"
                aria-hidden="true"
              />
              <span>Percentage %</span>
            </button>
          </div>

          {/* Primary Financial Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-surface p-4 rounded-2xl border border-charcoal-900/10 shadow-soft">
              <label
                htmlFor={`${fieldId}-rent`}
                className="block text-sm font-semibold text-charcoal-600 mb-1.5"
              >
                Total Monthly Flat Rent (₹)
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-charcoal-500 font-medium"
                >
                  ₹
                </span>
                <input
                  id={`${fieldId}-rent`}
                  inputMode="numeric"
                  type="number"
                  min="0"
                  step="500"
                  value={totalMonthlyRent}
                  onChange={(e) => setTotalMonthlyRent(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] pl-8 pr-3 py-2 bg-charcoal-50 rounded-xl border border-charcoal-200 text-ink text-base sm:text-sm font-semibold tabular-nums"
                />
              </div>
            </div>

            <div className="bg-surface p-4 rounded-2xl border border-charcoal-900/10 shadow-soft">
              <label
                htmlFor={`${fieldId}-deposit`}
                className="block text-sm font-semibold text-charcoal-600 mb-1.5"
              >
                Total Security Deposit (₹)
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-charcoal-500 font-medium"
                >
                  ₹
                </span>
                <input
                  id={`${fieldId}-deposit`}
                  inputMode="numeric"
                  type="number"
                  min="0"
                  step="1000"
                  value={totalDeposit}
                  onChange={(e) => setTotalDeposit(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] pl-8 pr-3 py-2 bg-charcoal-50 rounded-xl border border-charcoal-200 text-ink text-base sm:text-sm font-semibold tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Utilities Accordion */}
          <div className="bg-surface rounded-2xl border border-charcoal-900/10 p-4 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-x-3 mb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-charcoal-700">Recurring Monthly Utilities</h3>
                <span className="text-xs font-bold text-forest-800 bg-forest-50 px-2 py-0.5 rounded-full tabular-nums">
                  {currency(summary.totalMonthlyUtilities)}/mo
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowUtilities(!showUtilities)}
                aria-expanded={showUtilities}
                aria-controls={`${fieldId}-utilities`}
                className="min-h-[44px] text-sm font-semibold text-forest-700 hover:text-forest-900 transition-colors duration-200"
              >
                {showUtilities ? 'Hide Breakdown' : 'Customize Utilities'}
              </button>
            </div>

            {showUtilities && (
              <div
                id={`${fieldId}-utilities`}
                className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 pt-2"
              >
                <div>
                  <label
                    htmlFor={`${fieldId}-electricity`}
                    className="block text-caption font-medium text-charcoal-500 mb-1"
                  >
                    Electricity
                  </label>
                  <input
                    id={`${fieldId}-electricity`}
                    type="number"
                    min="0"
                    value={electricity}
                    onChange={(e) => setElectricity(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-2.5 py-1.5 text-base sm:text-sm bg-charcoal-50 rounded-xl border border-charcoal-200 text-ink font-medium tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${fieldId}-wifi`}
                    className="block text-caption font-medium text-charcoal-500 mb-1"
                  >
                    Wi-Fi Broadband
                  </label>
                  <input
                    id={`${fieldId}-wifi`}
                    type="number"
                    min="0"
                    value={wifi}
                    onChange={(e) => setWifi(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-2.5 py-1.5 text-base sm:text-sm bg-charcoal-50 rounded-xl border border-charcoal-200 text-ink font-medium tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${fieldId}-water`}
                    className="block text-caption font-medium text-charcoal-500 mb-1"
                  >
                    Water Bill
                  </label>
                  <input
                    id={`${fieldId}-water`}
                    type="number"
                    min="0"
                    value={water}
                    onChange={(e) => setWater(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-2.5 py-1.5 text-base sm:text-sm bg-charcoal-50 rounded-xl border border-charcoal-200 text-ink font-medium tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${fieldId}-maintenance`}
                    className="block text-caption font-medium text-charcoal-500 mb-1"
                  >
                    Maintenance
                  </label>
                  <input
                    id={`${fieldId}-maintenance`}
                    type="number"
                    min="0"
                    value={maintenance}
                    onChange={(e) => setMaintenance(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-2.5 py-1.5 text-base sm:text-sm bg-charcoal-50 rounded-xl border border-charcoal-200 text-ink font-medium tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${fieldId}-housekeeping`}
                    className="block text-caption font-medium text-charcoal-500 mb-1"
                  >
                    Housekeeping
                  </label>
                  <input
                    id={`${fieldId}-housekeeping`}
                    type="number"
                    min="0"
                    value={housekeeping}
                    onChange={(e) => setHousekeeping(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-2.5 py-1.5 text-base sm:text-sm bg-charcoal-50 rounded-xl border border-charcoal-200 text-ink font-medium tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${fieldId}-other`}
                    className="block text-caption font-medium text-charcoal-500 mb-1"
                  >
                    Other / Piped Gas
                  </label>
                  <input
                    id={`${fieldId}-other`}
                    type="number"
                    min="0"
                    value={other}
                    onChange={(e) => setOther(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-2.5 py-1.5 text-base sm:text-sm bg-charcoal-50 rounded-xl border border-charcoal-200 text-ink font-medium tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Flatmates Configuration List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-charcoal-700">
                Flatmates & Room Allocations ({flatmates.length})
              </h3>
              <button
                type="button"
                onClick={handleAddFlatmate}
                className="min-h-[44px] shrink-0 text-sm font-semibold text-forest-800 hover:text-forest-900 flex items-center space-x-1 px-3 bg-forest-50 rounded-xl hover:bg-forest-100 transition-colors duration-200"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Flatmate</span>
              </button>
            </div>

            <div className="space-y-2">
              {flatmates.map((fm, idx) => (
                <div
                  key={idx}
                  className="bg-surface p-3.5 rounded-2xl border border-charcoal-900/10 shadow-soft flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                >
                  {/* Phones: the name takes its own row whenever an amount field follows it. */}
                  <div
                    className={`flex-1 min-w-0 ${splitMethod === 'equal' ? '' : 'basis-full sm:basis-auto'}`}
                  >
                    <input
                      type="text"
                      aria-label={`Flatmate ${idx + 1} name`}
                      value={fm.flatmateName}
                      onChange={(e) => handleUpdateFlatmate(idx, { flatmateName: e.target.value })}
                      placeholder={`Flatmate ${idx + 1}`}
                      className="w-full min-h-[44px] px-3 py-1.5 text-base sm:text-sm font-semibold text-ink bg-charcoal-50 rounded-xl border border-charcoal-200"
                    />
                  </div>

                  {splitMethod === 'custom' && (
                    <div className="flex items-center space-x-2">
                      <label
                        htmlFor={`${fieldId}-room-rent-${idx}`}
                        className="text-sm text-charcoal-500 font-medium"
                      >
                        Room Rent:
                      </label>
                      <div className="relative">
                        <span
                          aria-hidden="true"
                          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-charcoal-500"
                        >
                          ₹
                        </span>
                        <input
                          id={`${fieldId}-room-rent-${idx}`}
                          inputMode="numeric"
                          type="number"
                          min="0"
                          step="500"
                          value={fm.customRentAmount || 0}
                          onChange={(e) =>
                            handleUpdateFlatmate(idx, {
                              customRentAmount: Number(e.target.value) || 0,
                            })
                          }
                          className="w-32 min-h-[44px] pl-6 pr-2.5 py-1 text-base sm:text-sm font-bold text-ink bg-charcoal-50 rounded-xl border border-charcoal-200 tabular-nums"
                        />
                      </div>
                    </div>
                  )}

                  {splitMethod === 'percentage' && (
                    <div className="flex items-center space-x-2">
                      <label
                        htmlFor={`${fieldId}-share-${idx}`}
                        className="text-sm text-charcoal-500 font-medium"
                      >
                        Share:
                      </label>
                      <div className="relative">
                        <input
                          id={`${fieldId}-share-${idx}`}
                          inputMode="decimal"
                          type="number"
                          min="0"
                          max="100"
                          value={fm.percentageShare || 0}
                          onChange={(e) =>
                            handleUpdateFlatmate(idx, {
                              percentageShare: Number(e.target.value) || 0,
                            })
                          }
                          className="w-24 min-h-[44px] pl-2.5 pr-7 py-1 text-base sm:text-sm font-bold text-ink bg-charcoal-50 rounded-xl border border-charcoal-200 tabular-nums"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-charcoal-500"
                        >
                          %
                        </span>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveFlatmate(idx)}
                    disabled={flatmates.length <= 1}
                    className="w-11 h-11 shrink-0 ml-auto inline-flex items-center justify-center rounded-xl text-charcoal-500 hover:text-danger hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-charcoal-500 transition-colors duration-200"
                    title="Remove flatmate"
                    aria-label={`Remove ${fm.flatmateName || `flatmate ${idx + 1}`}`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            {/* Validation Banner */}
            {!summary.isValidAllocation && summary.validationMessage && (
              <div
                role="status"
                className="p-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-sm flex items-center space-x-2"
              >
                <AlertCircle className="w-4 h-4 text-amber-700 flex-shrink-0" aria-hidden="true" />
                <span>{summary.validationMessage}</span>
              </div>
            )}
          </div>

          {/* Allocation Breakdown Results */}
          <div className="bg-forest-600 text-white p-5 rounded-3xl shadow-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/10 gap-2">
              <div>
                <span className="text-footnote text-sand-300 font-semibold">
                  Flat Monthly Total Commitment
                </span>
                <p className="font-serif text-2xl font-bold text-white tabular-nums">
                  {currency(summary.totalMonthlyCommitment)}/month
                </p>
              </div>
              <div className="text-left sm:text-right">
                <span className="text-footnote text-sand-300 font-semibold">
                  Total Flat Deposit
                </span>
                <p className="text-lg font-bold text-sand-200 tabular-nums">
                  {currency(summary.totalDeposit)}
                </p>
              </div>
            </div>

            {/* Per-Flatmate Breakdown Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {summary.allocations.map((alloc, i) => (
                <div
                  key={i}
                  className="bg-white/10 p-3.5 rounded-2xl border border-white/10 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-sand-200 truncate">
                      {alloc.flatmateName}
                    </span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/15 text-white tabular-nums">
                      {alloc.sharePercentage}%
                    </span>
                  </div>
                  <div className="text-sm space-y-1 pt-1 border-t border-white/10 text-white/80 tabular-nums">
                    <div className="flex justify-between">
                      <span>Room Rent:</span>
                      <span className="font-semibold text-white">{currency(alloc.rentShare)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Utilities Share:</span>
                      <span className="font-semibold text-white">
                        {currency(alloc.utilitiesShare)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-sand-300 pt-1 border-t border-white/10">
                      <span>Monthly Total:</span>
                      <span>{currency(alloc.totalMonthlyPayment)}</span>
                    </div>
                    <div className="flex justify-between text-white/70 pt-0.5">
                      <span>Deposit Share:</span>
                      <span className="font-medium text-white">{currency(alloc.depositShare)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Legal Demarcation Notice */}
          <div className="p-3 bg-canvas rounded-xl text-caption text-charcoal-600 flex items-start space-x-2 border border-charcoal-900/10">
            <ShieldAlert
              className="w-4 h-4 text-forest-700 flex-shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p>
              <strong>Notice:</strong> This calculation is for mutual informational alignment only.
              AASHVO does not process financial transactions, act as an escrow agent, or collect
              rent payments. Flatmates coordinate rent disbursement directly with property
              landlords.
            </p>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="px-5 sm:px-6 py-3 bg-canvas border-t border-charcoal-900/10 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center space-x-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleCopyText}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 bg-surface hover:bg-ivory-100 text-forest-900 border border-charcoal-200 text-sm font-bold rounded-xl shadow-soft flex items-center justify-center space-x-1.5 transition-colors duration-200"
            >
              {copiedText ? (
                <>
                  <Check className="w-4 h-4 shrink-0 text-success" aria-hidden="true" />
                  <span>Copied to Clipboard!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0 text-forest-700" aria-hidden="true" />
                  <span>Copy WhatsApp Breakdown</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyShareLink}
              className="sm:flex-none min-h-[44px] px-3.5 py-2 bg-surface hover:bg-ivory-100 text-charcoal-700 border border-charcoal-200 text-sm font-semibold rounded-xl shadow-soft flex items-center justify-center space-x-1.5 transition-colors duration-200"
              title="Copy shareable link"
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-success" aria-hidden="true" />
              ) : (
                <Share2 className="w-4 h-4 text-charcoal-600" aria-hidden="true" />
              )}
              <span>Share</span>
            </button>
            <span className="sr-only" role="status">
              {copiedLink ? 'Share link copied' : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2 bg-forest-800 hover:bg-forest-900 text-white font-semibold text-sm rounded-xl shadow-soft transition-colors duration-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
