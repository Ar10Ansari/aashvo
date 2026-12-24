import React, { useId, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { APPLE_EASE } from '../motion/MotionPrimitives';
import type { ConnectMatchItem } from '@aashvo/contracts';
import { Sparkles, MessageSquare, ArrowRight, X, ShieldCheck } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';

interface ConnectMatchModalProps {
  match: ConnectMatchItem;
  onClose: () => void;
  onStartChat: (match: ConnectMatchItem) => void;
}

export const ConnectMatchModal: React.FC<ConnectMatchModalProps> = ({
  match,
  onClose,
  onStartChat,
}) => {
  const { partner } = match;
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const reduceMotion = useReducedMotion();
  useDialog(panelRef, { onClose });

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-scrim backdrop-blur-sm">
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: APPLE_EASE }}
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-charcoal-900/10 pb-safe"
      >
        <div className="text-center p-6 sm:p-8">
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-2 right-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-charcoal-500 hover:text-charcoal-900 rounded-full hover:bg-charcoal-100 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Top Badge */}
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-forest-50 border border-forest-200/80 text-forest-800 text-xs font-bold mb-5">
            <Sparkles aria-hidden="true" className="w-3.5 h-3.5 text-forest-600" />
            <span>Mutual Flatmate Interest</span>
          </div>

          {/* Title & Description */}
          <h2
            id={titleId}
            className="font-serif text-3xl font-bold text-forest-900 tracking-tight mb-2"
          >
            It's a Mutual Match!
          </h2>
          <p className="text-sm text-charcoal-600 max-w-xs mx-auto mb-6 leading-relaxed">
            You and <span className="font-semibold text-charcoal-900">{partner.displayName}</span>{' '}
            both expressed interest in teaming up for shared living.
          </p>

          {/* Overlapping Avatars Graphic */}
          <div className="flex items-center justify-center -space-x-4 mb-6">
            <div className="w-20 h-20 rounded-full border-4 border-white shadow-md bg-forest-100 flex items-center justify-center overflow-hidden z-10">
              <span className="font-serif font-bold text-2xl text-forest-800">You</span>
            </div>
            <div className="w-20 h-20 rounded-full border-4 border-white shadow-md bg-sand-100 flex items-center justify-center overflow-hidden z-20">
              {partner.avatarUrl ? (
                <img
                  src={partner.avatarUrl}
                  alt={partner.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-serif font-bold text-2xl text-charcoal-700">
                  {partner.displayName.charAt(0)}
                </span>
              )}
            </div>
          </div>

          {/* Compatibility & Details Pill */}
          <div className="bg-ivory-100/90 border border-charcoal-200/70 rounded-2xl p-4 mb-6 text-left">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-1.5">
                <span className="font-bold text-sm text-charcoal-900">{partner.displayName}</span>
                {partner.verified && (
                  <span title="Verified Member">
                    <ShieldCheck className="w-4 h-4 text-forest-600" />
                  </span>
                )}
              </div>
              <span className="text-xs font-extrabold text-forest-800 bg-forest-100/80 px-2 py-0.5 rounded-full">
                {partner.compatibilityScore}% Compatibility
              </span>
            </div>
            <p className="text-xs text-charcoal-600">{partner.occupation}</p>
            <div className="flex items-center justify-between text-xs text-charcoal-500 mt-2 pt-2 border-t border-charcoal-200/50">
              <span>Location: {partner.locality || partner.city}</span>
              <span>Budget: ₹{partner.budgetMax.toLocaleString('en-IN')}/mo</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col space-y-2.5">
            <button
              type="button"
              onClick={() => onStartChat(match)}
              className="w-full py-3 rounded-full bg-forest-700 text-white font-semibold text-sm hover:bg-forest-800 shadow-md flex items-center justify-center space-x-2 transition-colors"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Send a Message</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="w-full min-h-[44px] py-2.5 rounded-full border border-charcoal-200 text-charcoal-600 font-medium text-sm hover:bg-ivory-200 transition-colors"
            >
              Keep Swiping
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
