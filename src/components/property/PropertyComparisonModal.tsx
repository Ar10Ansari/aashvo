import React, { useEffect, useRef } from 'react';
import { Property } from '../../types';
import { useDialog } from '../../hooks/useDialog';
import {
  formatINR,
  formatRoomType,
  getFreshnessInfo,
  getProviderBadge,
} from '../../utils/formatters';
import { X, Scale, CheckCircle2, Trash2, ArrowUpRight } from 'lucide-react';

interface PropertyComparisonModalProps {
  isOpen: boolean;
  properties: Property[];
  onClose: () => void;
  onRemoveProperty: (propertyId: string) => void;
  onSelectProperty: (property: Property) => void;
}

export const PropertyComparisonModal: React.FC<PropertyComparisonModalProps> = ({
  isOpen,
  properties,
  onClose,
  onRemoveProperty,
  onSelectProperty,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  // Set only while a press that began on the scrim is in progress (see onClick below).
  const pressStartedOnScrim = useRef(false);
  const isShowing = isOpen && properties.length > 0;
  useDialog(panelRef, { open: isShowing, onClose });

  // Removing the last listing must really close the modal. Otherwise the parent still
  // thinks it is open and the next Compare click on a card would reopen it.
  useEffect(() => {
    if (isOpen && properties.length === 0) onClose();
  }, [isOpen, properties.length, onClose]);

  if (!isShowing) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6 bg-scrim"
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
        role="dialog"
        aria-modal="true"
        aria-labelledby="compare-modal-title"
        className="bg-ivory-100 rounded-t-3xl sm:rounded-3xl sm:max-w-5xl w-full max-h-[92dvh] sm:max-h-[90dvh] shadow-2xl border border-charcoal-900/10 flex flex-col overflow-hidden pb-safe"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-canvas border-b border-charcoal-900/10 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="hidden sm:flex w-10 h-10 rounded-xl bg-forest-800 text-sand-300 items-center justify-center shrink-0">
              <Scale className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="compare-modal-title"
                className="font-serif font-bold text-lg sm:text-xl text-forest-900"
              >
                Side-by-Side Cost & Trust Comparison
              </h2>
              <p className="text-sm text-charcoal-500">
                Comparing {properties.length} verified listing{properties.length > 1 ? 's' : ''}{' '}
                with itemized monthly and move-in costs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            className="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-full text-charcoal-500 hover:text-charcoal-800 hover:bg-ivory-300 transition-colors duration-200"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Comparison grid: one column on phones, three from md */}
        <div className="p-4 sm:p-6 overflow-y-auto bg-surface">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {properties.map((prop) => {
              const totalMoveIn = prop.rent + prop.deposit + prop.maintenance + prop.brokerageFee;
              const monthlyTotal = prop.rent + prop.maintenance;
              const freshness = getFreshnessInfo(prop.lastVerifiedDate);
              const provider = getProviderBadge(prop.providerType, prop.brokerageFee);

              return (
                <div
                  key={prop.id}
                  className="rounded-2xl border border-charcoal-900/10 bg-ivory-50 p-4 flex flex-col justify-between shadow-soft"
                >
                  <div>
                    {/* Thumbnail & Title */}
                    <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-ivory-300 mb-3">
                      <img src={prop.images[0]} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => onRemoveProperty(prop.id)}
                        aria-label={`Remove ${prop.title} from comparison`}
                        className="absolute top-2 right-2 w-11 h-11 inline-flex items-center justify-center rounded-full bg-surface/90 text-charcoal-800 hover:text-danger shadow-soft transition-colors duration-200"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <h3 className="font-serif text-base font-bold text-charcoal-900 line-clamp-2 mb-1">
                      {prop.title}
                    </h3>
                    <p className="text-sm text-charcoal-500 mb-3">
                      {prop.locality}, {prop.city} • {formatRoomType(prop.roomType)}
                    </p>

                    {/* Cost Matrix */}
                    <dl className="space-y-2 text-sm border-t border-charcoal-900/10 pt-3 tabular-nums">
                      <div className="flex justify-between">
                        <dt className="text-charcoal-600">Monthly Rent</dt>
                        <dd className="font-bold text-forest-900">{formatINR(prop.rent)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-charcoal-600">Maintenance</dt>
                        <dd className="font-semibold text-charcoal-800">
                          {formatINR(prop.maintenance)}
                        </dd>
                      </div>
                      <div className="flex justify-between bg-forest-50 px-2 py-1 rounded-lg">
                        <dt className="font-semibold text-forest-900">Recurring Monthly</dt>
                        <dd className="font-bold text-forest-900">{formatINR(monthlyTotal)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-charcoal-600">Security Deposit</dt>
                        <dd className="font-semibold text-charcoal-800">
                          {formatINR(prop.deposit)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-charcoal-600">Brokerage Fee</dt>
                        <dd
                          className={`font-bold ${prop.brokerageFee === 0 ? 'text-success' : 'text-charcoal-900'}`}
                        >
                          {prop.brokerageFee === 0 ? '₹0 (Zero)' : formatINR(prop.brokerageFee)}
                        </dd>
                      </div>
                      <div className="flex justify-between border-t border-charcoal-900/10 pt-2">
                        <dt className="font-bold text-charcoal-900">Estimated Move-in</dt>
                        <dd className="font-serif font-bold text-base text-forest-900">
                          {formatINR(totalMoveIn)}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-charcoal-600">Electricity Rate</dt>
                        <dd className="font-medium text-charcoal-800">
                          ₹{prop.electricityPerUnit} / unit
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-charcoal-600">Provider</dt>
                        <dd className="font-medium text-charcoal-800 truncate max-w-[140px]">
                          {provider.label}
                        </dd>
                      </div>
                      <div className="flex justify-between items-center">
                        <dt className="text-charcoal-600">Verified</dt>
                        <dd className="inline-flex items-center space-x-1 text-success font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{freshness.label}</span>
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectProperty(prop);
                    }}
                    className="mt-4 w-full min-h-[44px] bg-forest-700 hover:bg-forest-800 text-white rounded-xl py-2.5 px-4 text-sm font-semibold flex items-center justify-center space-x-1.5 transition-colors duration-200"
                  >
                    <span>Inspect Full Breakdown</span>
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
