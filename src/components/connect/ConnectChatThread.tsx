import React, { useState, useEffect, useId, useRef } from 'react';
import type { ConnectMatchItem, ConnectMessageItem } from '@aashvo/contracts';
import {
  ArrowLeft,
  Send,
  MoreVertical,
  Ban,
  Flag,
  ShieldCheck,
  Check,
  CheckCheck,
  User,
  Info,
  UserX,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { connectService } from '../../services/connectService';
import { useDialog } from '../../hooks/useDialog';
import { motion, useReducedMotion } from 'framer-motion';
import { APPLE_EASE } from '../motion/MotionPrimitives';

interface ConfirmShellProps {
  /** id of the heading inside `children`; it names the dialog. */
  titleId: string;
  onClose: () => void;
  role?: 'dialog' | 'alertdialog';
  /** Left-aligned and wider, for the report form. */
  wide?: boolean;
  children: React.ReactNode;
}

/** Shell for the unmatch, block and report dialogs: a bottom sheet on phones. */
const ConfirmShell: React.FC<ConfirmShellProps> = ({
  titleId,
  onClose,
  role = 'dialog',
  wide = false,
  children,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  useDialog(panelRef, { onClose });

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-scrim backdrop-blur-sm">
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: APPLE_EASE }}
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-charcoal-900/10 pb-safe ${
          wide ? 'max-w-md text-left' : 'max-w-sm text-center'
        }`}
      >
        <div className="p-6">{children}</div>
      </motion.div>
    </div>
  );
};

interface ConnectChatThreadProps {
  match: ConnectMatchItem;
  messages: ConnectMessageItem[];
  currentUserId?: string;
  onSendMessage: (content: string) => Promise<void>;
  onBack: () => void;
  onBlockUser: (targetUserId: string, reason?: string) => Promise<void>;
  onReportUser: (targetUserId: string, reason: string, details?: string) => Promise<void>;
  onUnmatch?: (matchId: string, reason?: string) => Promise<void>;
}

export const ConnectChatThread: React.FC<ConnectChatThreadProps> = ({
  match,
  messages,
  currentUserId,
  onSendMessage,
  onBack,
  onBlockUser,
  onReportUser,
  onUnmatch,
}) => {
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showUnmatchConfirm, setShowUnmatchConfirm] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate communication');
  const [reportDetails, setReportDetails] = useState('');
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);
  const [icebreakers, setIcebreakers] = useState<string[]>([]);
  const [tradeoffs, setTradeoffs] = useState<string[]>([]);
  const [showInsights, setShowInsights] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const dialogId = useId();
  const { partner } = match;
  const hasAdvancePaymentWarning =
    /(?:upi|paytm|gpay|phonepe|token\s+money|advance\s+deposit|transfer\s+before\s+visit|booking\s+amount)/i.test(
      inputText,
    );

  useEffect(() => {
    let active = true;
    connectService
      .getCandidateInsights(partner.userId)
      .then((res) => {
        if (!active) return;
        setIcebreakers(res.icebreakers ?? []);
        setTradeoffs(res.tradeoffs ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [partner.userId]);

  // Auto-scroll to bottom on message updates
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = inputText.trim();
    if (!clean || isSending) return;

    setIsSending(true);
    try {
      await onSendMessage(clean);
      setInputText('');
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleConfirmUnmatch = async () => {
    if (!onUnmatch) return;
    setIsActionSubmitting(true);
    try {
      await onUnmatch(match.id, 'Unmatched by user');
      setShowUnmatchConfirm(false);
      onBack();
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleConfirmBlock = async () => {
    setIsActionSubmitting(true);
    try {
      await onBlockUser(partner.userId, 'Blocked by flatmate match');
      setShowBlockConfirm(false);
      onBack();
    } finally {
      setIsActionSubmitting(false);
    }
  };

  const handleSubmitReport = async () => {
    setIsActionSubmitting(true);
    try {
      await onReportUser(partner.userId, reportReason, reportDetails);
      setShowReportDialog(false);
      setReportDetails('');
    } finally {
      setIsActionSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-[420px] sm:h-[620px] bg-white rounded-3xl border border-charcoal-900/10 overflow-hidden shadow-soft">
      {/* Thread Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-charcoal-100 bg-ivory-100/70 z-10">
        <div className="flex items-center space-x-3 min-w-0">
          <button
            onClick={onBack}
            className="-ml-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-ivory-300 text-charcoal-600 transition-colors"
            aria-label="Back to matches list"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {/* Partner Avatar */}
          <div className="relative flex-shrink-0">
            <div className="w-10 h-10 rounded-full overflow-hidden bg-forest-100 border border-charcoal-200">
              {partner.avatarUrl ? (
                <img
                  src={partner.avatarUrl}
                  alt={partner.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-forest-700">
                  <User className="w-5 h-5 opacity-60" />
                </div>
              )}
            </div>
            {partner.verified && (
              <span className="absolute -bottom-0.5 -right-0.5 bg-white rounded-full p-0.5 shadow-sm">
                <ShieldCheck className="w-3.5 h-3.5 text-forest-600 fill-forest-50" />
              </span>
            )}
          </div>

          {/* Partner Title */}
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <span className="font-bold text-sm text-charcoal-900 truncate">
                {partner.displayName}
              </span>
              <span className="text-caption font-extrabold text-forest-800 bg-forest-50 px-1.5 rounded-full border border-forest-100">
                {partner.compatibilityScore}%
              </span>
            </div>
            <p className="text-caption text-charcoal-500 truncate">
              {partner.occupation} • {partner.locality || partner.city}
            </p>
          </div>
        </div>

        {/* Options Menu. Escape closes the menu first, not the dialog around it. */}
        <div
          className="relative"
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || !menuOpen) return;
            e.preventDefault();
            setMenuOpen(false);
          }}
        >
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="-mr-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-ivory-300 text-charcoal-600 transition-colors"
            aria-haspopup="true"
            aria-expanded={menuOpen}
            aria-label="Safety and options"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1 w-52 bg-white rounded-2xl shadow-lg border border-charcoal-900/10 py-1.5 z-20">
              {onUnmatch && (
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    setShowUnmatchConfirm(true);
                  }}
                  className="w-full min-h-[44px] text-left px-3.5 py-2 text-sm text-charcoal-700 hover:bg-ivory-100 flex items-center space-x-2"
                >
                  <UserX className="w-4 h-4 text-charcoal-500" />
                  <span>Unmatch</span>
                </button>
              )}
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setShowReportDialog(true);
                }}
                className="w-full min-h-[44px] text-left px-3.5 py-2 text-sm text-charcoal-700 hover:bg-ivory-100 flex items-center space-x-2"
              >
                <Flag className="w-4 h-4 text-sand-700" />
                <span>Report Flatmate</span>
              </button>
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setShowBlockConfirm(true);
                }}
                className="w-full min-h-[44px] text-left px-3.5 py-2 text-sm text-danger hover:bg-danger/5 flex items-center space-x-2"
              >
                <Ban className="w-4 h-4 text-danger" />
                <span>Block Flatmate</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Safety Notice Banner + Match Insights Toggle */}
      <div className="bg-sand-50/70 border-b border-sand-200/50 px-4 py-2 flex items-center justify-between gap-2 text-caption text-charcoal-600">
        <div className="flex items-center space-x-2 min-w-0">
          <Info className="w-3.5 h-3.5 text-forest-700 flex-shrink-0" />
          <span className="truncate">
            Keep conversations on Aashvo. Never pay deposits before in-person visits.
          </span>
        </div>
        {(icebreakers.length > 0 || tradeoffs.length > 0) && (
          <button
            type="button"
            onClick={() => setShowInsights((prev) => !prev)}
            aria-expanded={showInsights}
            className="relative inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-charcoal-200 text-forest-800 font-semibold shrink-0 hover:bg-forest-50 transition-colors after:absolute after:-inset-y-3 after:inset-x-0 after:content-['']"
          >
            <Sparkles className="w-3 h-3" />
            <span>{showInsights ? 'Hide Tips' : 'Icebreakers'}</span>
          </button>
        )}
      </div>

      {showInsights && (
        <div className="bg-white border-b border-charcoal-200/70 px-4 py-2.5 space-y-2 text-caption">
          {tradeoffs.length > 0 && (
            <div className="text-charcoal-800 bg-sand-50 border border-sand-200 rounded-xl px-2.5 py-1.5">
              <span className="font-semibold">Lifestyle check: </span>
              <span>{tradeoffs.join(' · ')}</span>
            </div>
          )}
          {icebreakers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {icebreakers.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    setInputText(prompt);
                    setShowInsights(false);
                  }}
                  className="min-h-[44px] text-left px-3 py-2 rounded-xl bg-ivory-100 hover:bg-forest-50 text-charcoal-700 hover:text-forest-900 border border-charcoal-200/80 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 p-4 overflow-y-auto overscroll-contain space-y-3 bg-ivory-100">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 text-charcoal-500">
            <p className="text-sm font-semibold text-charcoal-700">No messages yet</p>
            <p className="text-caption mt-1 max-w-xs">
              Say hello to {partner.displayName}! Ask about target move-in dates or sharing a flat.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = currentUserId
              ? msg.senderId === currentUserId
              : msg.senderId !== partner.userId;
            const timeStr = new Date(msg.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[78%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                    isMe
                      ? 'bg-forest-700 text-white rounded-br-none'
                      : 'bg-white text-charcoal-800 border border-charcoal-200/60 rounded-bl-none'
                  }`}
                >
                  <p className="break-words">{msg.content}</p>
                </div>
                <div className="flex items-center space-x-1 mt-1 px-1 text-caption text-charcoal-400">
                  <span>{timeStr}</span>
                  {isMe && (
                    <span>
                      {msg.readAt ? (
                        <CheckCheck className="w-3 h-3 text-forest-600 inline" />
                      ) : (
                        <Check className="w-3 h-3 text-charcoal-400 inline" />
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {hasAdvancePaymentWarning && (
        <div
          role="alert"
          className="px-4 py-2 bg-danger/5 border-t border-danger/30 flex items-center gap-2 text-caption text-charcoal-900"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-danger shrink-0" />
          <span>
            Scam protection: Avoid sharing UPI handles or transferring advance/token money before
            seeing the flat in person.
          </span>
        </div>
      )}

      {/* Message Input Box */}
      <form
        onSubmit={handleSend}
        className="p-3 border-t border-charcoal-200/80 bg-white flex items-center space-x-2"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${partner.displayName}...`}
          maxLength={1000}
          aria-label={`Message ${partner.displayName}`}
          className="flex-1 min-w-0 min-h-[44px] px-4 py-2.5 rounded-full border border-charcoal-300 text-base sm:text-sm focus:border-forest-600"
        />
        <button
          type="submit"
          disabled={!inputText.trim() || isSending}
          className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center transition-colors ${
            inputText.trim() && !isSending
              ? 'bg-forest-700 text-white hover:bg-forest-800 shadow-sm active:scale-95'
              : 'bg-charcoal-100 text-charcoal-300 cursor-not-allowed'
          }`}
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* Unmatch Confirmation Modal */}
      {showUnmatchConfirm && (
        <ConfirmShell
          titleId={`${dialogId}-unmatch`}
          onClose={() => !isActionSubmitting && setShowUnmatchConfirm(false)}
        >
          <div className="w-12 h-12 rounded-full bg-sand-100 text-forest-700 flex items-center justify-center mx-auto mb-3">
            <UserX className="w-6 h-6" />
          </div>
          <h3
            id={`${dialogId}-unmatch`}
            className="font-serif text-xl font-bold text-charcoal-900 mb-1"
          >
            Unmatch with {partner.displayName}?
          </h3>
          <p className="text-sm text-charcoal-600 mb-5 leading-relaxed">
            This will remove the match and archive your conversation. You can always discover new
            verified flatmates on Connect.
          </p>
          <div className="flex space-x-2">
            <button
              onClick={() => setShowUnmatchConfirm(false)}
              disabled={isActionSubmitting}
              className="flex-1 min-h-[44px] py-2 text-sm font-semibold rounded-full border border-charcoal-300 text-charcoal-700 hover:bg-ivory-200 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirmUnmatch}
              disabled={isActionSubmitting}
              className="flex-1 min-h-[44px] py-2 text-sm font-semibold rounded-full bg-forest-700 text-white hover:bg-forest-800 shadow-sm transition-colors"
            >
              {isActionSubmitting ? 'Unmatching...' : 'Unmatch'}
            </button>
          </div>
        </ConfirmShell>
      )}

      {/* Safety Modal: Block User */}
      {showBlockConfirm && (
        <ConfirmShell
          role="alertdialog"
          titleId={`${dialogId}-block`}
          onClose={() => !isActionSubmitting && setShowBlockConfirm(false)}
        >
          <div className="w-12 h-12 rounded-full bg-danger/10 text-danger flex items-center justify-center mx-auto mb-3">
            <Ban className="w-6 h-6" />
          </div>
          <h3
            id={`${dialogId}-block`}
            className="font-serif text-xl font-bold text-charcoal-900 mb-1"
          >
            Block {partner.displayName}?
          </h3>
          <p className="text-sm text-charcoal-600 mb-5 leading-relaxed">
            This will immediately unmatch you, archive this conversation, and prevent either of you
            from discovering each other in Aashvo Connect.
          </p>
          <div className="flex space-x-2">
            <button
              onClick={() => setShowBlockConfirm(false)}
              disabled={isActionSubmitting}
              className="flex-1 min-h-[44px] py-2 text-sm font-semibold rounded-full border border-charcoal-300 text-charcoal-700 hover:bg-ivory-200 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirmBlock}
              disabled={isActionSubmitting}
              className="flex-1 min-h-[44px] py-2 text-sm font-semibold rounded-full bg-danger text-white hover:bg-danger/90 shadow-sm transition-colors"
            >
              {isActionSubmitting ? 'Blocking...' : 'Block User'}
            </button>
          </div>
        </ConfirmShell>
      )}

      {/* Safety Modal: Report User */}
      {showReportDialog && (
        <ConfirmShell
          wide
          titleId={`${dialogId}-report`}
          onClose={() => !isActionSubmitting && setShowReportDialog(false)}
        >
          <div className="flex items-center space-x-2 mb-3">
            <Flag className="w-5 h-5 text-sand-700" />
            <h3
              id={`${dialogId}-report`}
              className="font-serif text-xl font-bold text-charcoal-900"
            >
              Report {partner.displayName}
            </h3>
          </div>
          <p className="text-sm text-charcoal-600 mb-4">
            Our safety team reviews all reports against community standards.
          </p>

          <label
            htmlFor={`${dialogId}-reason`}
            className="block text-sm font-semibold text-charcoal-700 mb-1"
          >
            Reason
          </label>
          <select
            id={`${dialogId}-reason`}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-300 bg-white text-base sm:text-sm text-charcoal-800 mb-3 focus:border-forest-600"
          >
            <option value="Inappropriate communication">Inappropriate communication</option>
            <option value="Scam or payment fraud">Scam or payment fraud</option>
            <option value="Misleading flatmate details">Misleading flatmate details</option>
            <option value="Harassment or abuse">Harassment or abuse</option>
            <option value="Other concern">Other concern</option>
          </select>

          <label
            htmlFor={`${dialogId}-details`}
            className="block text-sm font-semibold text-charcoal-700 mb-1"
          >
            Details (Optional)
          </label>
          <textarea
            id={`${dialogId}-details`}
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Describe what occurred..."
            rows={3}
            maxLength={500}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-charcoal-300 bg-white text-base sm:text-sm text-charcoal-800 mb-4 focus:border-forest-600"
          />

          <div className="flex justify-end space-x-2">
            <button
              onClick={() => setShowReportDialog(false)}
              disabled={isActionSubmitting}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-full border border-charcoal-300 text-charcoal-700 hover:bg-ivory-200 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmitReport}
              disabled={isActionSubmitting}
              className="min-h-[44px] px-5 py-2 text-sm font-semibold rounded-full bg-forest-700 text-white hover:bg-forest-800 shadow-sm transition-colors"
            >
              {isActionSubmitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </ConfirmShell>
      )}
    </div>
  );
};
