import React, { useEffect, useRef, useState } from 'react';
import { X, ShieldCheck, Lock, FileText, AlertTriangle, CheckCircle2 } from 'lucide-react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export type LegalTab = 'privacy' | 'terms' | 'safety';

interface LegalInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: LegalTab;
}

export const LegalInfoModal: React.FC<LegalInfoModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'privacy',
}) => {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);

  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  // Move focus into the dialog when it opens and hand it back to the opener when it closes.
  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => {
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      // Keep Tab and Shift+Tab inside the dialog while it is open.
      const dialog = dialogRef.current;
      if (e.key !== 'Tab' || !dialog) return;
      const focusable = dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const outside = !dialog.contains(active);
      if (e.shiftKey && (active === first || active === dialog || outside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || outside)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-charcoal-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-modal-title"
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="focus:outline-none bg-[#FBF9F5] rounded-3xl max-w-2xl w-full max-h-[88dvh] shadow-2xl border border-charcoal-200/80 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#F5F3ED] border-b border-charcoal-200/70 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-forest-800 text-sand-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 id="legal-modal-title" className="font-serif font-bold text-lg sm:text-xl text-forest-900">
                Aashvo Trust, Privacy & Terms
              </h2>
              <p className="text-xs text-charcoal-600">
                How Aashvo protects home privacy, address boundaries, and zero-advance safety
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal information modal"
            className="min-w-[44px] min-h-[44px] p-2 rounded-full text-charcoal-600 hover:text-charcoal-900 hover:bg-charcoal-100 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-2 sm:px-6 pt-2.5 bg-white border-b border-charcoal-100 grid grid-cols-3 sm:flex sm:gap-2">
          {(
            [
              { id: 'privacy', label: 'Privacy & Masking', icon: Lock },
              { id: 'terms', label: 'Terms of Service', icon: FileText },
              { id: 'safety', label: 'Zero-Advance Safety', icon: AlertTriangle },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-1.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-semibold flex items-center justify-center space-x-1 sm:space-x-1.5 border-b-2 transition-colors leading-tight text-center ${
                  active
                    ? 'border-forest-700 text-forest-900'
                    : 'border-transparent text-charcoal-600 hover:text-charcoal-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-7 overflow-y-auto space-y-4 text-xs sm:text-sm text-charcoal-700 leading-relaxed bg-white">
          {activeTab === 'privacy' && (
            <>
              <h3 className="font-serif text-lg font-bold text-charcoal-900">
                Strict Address & Contact Privacy Architecture
              </h3>
              <p>
                Aashvo is engineered to protect resident families, flatmates, and direct homeowners from unsolicited brokers and unscheduled walk-ins.
              </p>
              <div className="space-y-2.5">
                {[
                  {
                    title: 'Approximate Locality First',
                    desc: 'Public listings display only general landmark context (e.g., "Near Galleria Market, DLF Phase 4"). House numbers, tower names, and unit doors remain masked until mutual confirmation.',
                  },
                  {
                    title: 'Protected Contact Details',
                    desc: 'Phone numbers stay masked (+91 ***** *XXXX) during browsing. Contact exchange occurs inside verified inquiries and scheduled visits.',
                  },
                  {
                    title: 'Encrypted Private Documents',
                    desc: 'Rental agreements and identity verification files uploaded for trust checks are access-restricted to authorized counterparties and time-capped downloads.',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="p-3.5 rounded-2xl bg-ivory-100 border border-charcoal-200/60 flex items-start space-x-3"
                  >
                    <CheckCircle2 className="w-4 h-4 text-forest-700 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-charcoal-900 mb-0.5">{item.title}</strong>
                      <span className="text-xs text-charcoal-700">{item.desc}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <h3 className="font-serif text-lg font-bold text-charcoal-900">
                Marketplace Participation & Transparency Terms
              </h3>
              <ul className="space-y-2.5 list-disc pl-5 text-xs sm:text-sm text-charcoal-700">
                <li>
                  <strong>Direct Owner Zero-Brokerage Rule:</strong> Owners listing under direct-owner categories may not collect hidden finder or brokerage fees from seekers.
                </li>
                <li>
                  <strong>Family Stay Residency Requirement:</strong> Only families permanently residing in the home may publish under Family Stays. Commercial PG operators and third-party agents are prohibited from misrepresenting listings as family homes.
                </li>
                <li>
                  <strong>Upfront Itemized Disclosure:</strong> Monthly rent, refundable security deposit, monthly maintenance dues, electricity unit rates, and optional meal fees must all be itemized prior to scheduling a visit.
                </li>
                <li>
                  <strong>Age Eligibility:</strong> Flatmate matching via Aashvo Connect requires participants to be verified adults (18+ years old).
                </li>
              </ul>
            </>
          )}

          {activeTab === 'safety' && (
            <>
              <h3 className="font-serif text-lg font-bold text-charcoal-900">
                Zero Advance Token Payment Rule
              </h3>
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm">
                <strong>Important Consumer Protection:</strong> Never send token money, gate-pass fees, visiting card charges, or security deposits before physically inspecting the property and signing a transparent agreement.
              </div>
              <p className="text-xs sm:text-sm">
                Use Aashvo&apos;s built-in <strong>Schedule Visit</strong> workflow to confirm appointments first, document room condition inside <strong>Rental Trust & Move-In Checklists</strong>, and report suspicious listings immediately via the Report button on any listing card.
              </p>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#F5F3ED] border-t border-charcoal-200/70 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 bg-forest-700 hover:bg-forest-800 text-white rounded-full text-xs font-semibold transition-all press-scale"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
