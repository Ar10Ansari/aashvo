import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PlugZap,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { ConnectionState } from '@tensorpass/aiconnect';
import type { ApprovalAnswer, ApprovalRequest } from '@tensorpass/aiconnect/approval';
import { useApp } from '../../context/AppContext';
import {
  tensorpassService,
  type AssistantListingCard,
  type AssistantTurnMessage,
} from '../../services/tensorpassService';
import { formatINR } from '../../utils/formatters';
import { toOptimizedImageUrl } from '../../utils/mediaUrl';
import { APPLE_EASE } from '../motion/MotionPrimitives';
import { TurnstileWidget } from '../security/TurnstileWidget';

const QUICK_STARTERS = [
  'Family stays with home-cooked meals included',
  'Zero-brokerage private room under ₹20,000',
  'How does Aashvo protect address privacy?',
  'Check my saved listings',
];

interface AashvoAiConnectDrawerProps {
  /** Controlled open state. When set, the host renders the launcher (see App.tsx). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const AashvoAiConnectDrawer: React.FC<AashvoAiConnectDrawerProps> = ({
  open,
  onOpenChange,
}) => {
  const {
    properties,
    currentUser,
    setSelectedProperty,
    comparedPropertyIds,
    toggleCompareProperty,
    setIsCompareModalOpen,
    showToast,
  } = useApp();

  const shouldReduceMotion = useReducedMotion();
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;
  const setIsOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );
  const [connState, setConnState] = useState<ConnectionState>(() => tensorpassService.getState());
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantTurnMessage[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [activeTools, setActiveTools] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [pendingApproval, setPendingApproval] = useState<{
    request: ApprovalRequest;
    resolve: (ans: ApprovalAnswer) => void;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = tensorpassService.subscribe((next) => setConnState(next));
    return unsub;
  }, []);

  useEffect(() => {
    tensorpassService.notifyAuthChanged();
  }, [currentUser?.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streamingText, pendingApproval]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !pendingApproval) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, pendingApproval, setIsOpen]);

  const handleStop = () => {
    abortRef.current?.abort();
    setIsRunning(false);
    setStreamingText('');
  };

  const handleOpenListing = (card: AssistantListingCard) => {
    const found = properties.find((p) => p.id === card.id);
    if (found) {
      setSelectedProperty(found);
      setIsOpen(false);
    } else if (showToast) {
      showToast('Open listing details from the verified grid or refresh inventory.');
    }
  };

  const handleCompareToggle = (cardId: string) => {
    if (!properties.some((p) => p.id === cardId)) {
      if (showToast) showToast('Property must be loaded in active inventory to compare.');
      return;
    }
    toggleCompareProperty(cardId);
  };

  const submitQuery = async (rawText: string) => {
    const clean = rawText.trim();
    if (clean.length < 2 || isRunning) return;

    const userMsg: AssistantTurnMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: clean,
      mode: connState.status === 'connected' ? 'tensorpass_mcp' : 'aashvo_grounded_ai',
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setStreamingText('');
    setActiveTools([]);
    setIsRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const assistantMsg = await tensorpassService.runTurn({
        userQuery: clean,
        history: nextHistory,
        properties,
        turnstileToken: !currentUser ? turnstileToken : null,
        signal: controller.signal,
        onTextDelta: (delta) => setStreamingText((prev) => prev + delta),
        onToolCall: (toolName) =>
          setActiveTools((prev) => (prev.includes(toolName) ? prev : [...prev, toolName])),
        onRequestApproval: (request) =>
          new Promise<ApprovalAnswer>((resolve) => {
            setPendingApproval({ request, resolve });
          }),
      });
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const errText =
        err instanceof Error
          ? err.message
          : 'Assistant encountered an error processing your request. Please retry.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'error',
          content: errText,
          mode: connState.status === 'connected' ? 'tensorpass_mcp' : 'aashvo_grounded_ai',
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsRunning(false);
      setStreamingText('');
      setActiveTools([]);
      abortRef.current = null;
    }
  };

  const resolveApproval = (answer: ApprovalAnswer) => {
    if (!pendingApproval) return;
    pendingApproval.resolve(answer);
    setPendingApproval(null);
  };

  return (
    <>
      {/* Floating Concierge Launcher (standalone only; App.tsx renders it when controlled) */}
      {!isControlled && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          data-testid="open-ai-concierge-btn"
          aria-label="Open AASHVO AI Concierge"
          className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-forest-900 hover:bg-forest-950 text-white px-4 py-3 text-xs font-semibold shadow-xl border border-sand-300/25 transition-all hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-forest-700"
        >
          <Sparkles className="w-4 h-4 text-sand-300" />
          <span>AASHVO AI</span>
        </button>
      )}

      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-charcoal-950/45 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="AASHVO AI Concierge powered by TensorPass Connect"
          >
            <motion.aside
              initial={shouldReduceMotion ? false : { x: '100%' }}
              animate={{ x: 0 }}
              exit={shouldReduceMotion ? undefined : { x: '100%' }}
              transition={{ duration: 0.25, ease: APPLE_EASE }}
              className="relative w-full sm:max-w-lg h-full bg-[#FAF8F3] shadow-2xl border-l border-charcoal-200 flex flex-col"
            >
              {/* Header */}
              <div className="px-4 sm:px-5 py-3.5 bg-white border-b border-charcoal-200/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-forest-900 text-sand-200 flex items-center justify-center shrink-0">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-serif font-bold text-base text-charcoal-900 truncate">
                      AASHVO AI Concierge
                    </h2>
                    <div className="flex items-center gap-1.5 text-[11px] text-charcoal-500">
                      <span
                        className={`inline-block w-2 h-2 rounded-full ${
                          connState.status === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span className="truncate">
                        {connState.status === 'connected'
                          ? `TensorPass Connected (${connState.providerName})`
                          : 'AASHVO Grounded Search'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {connState.status !== 'connected' && (
                    <button
                      type="button"
                      onClick={() => void tensorpassService.connectWallet()}
                      disabled={
                        connState.status === 'connecting' || connState.status === 'signingIn'
                      }
                      className="min-h-[36px] px-2.5 py-1 rounded-xl border border-forest-800/25 bg-forest-50 hover:bg-forest-100 text-forest-900 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <PlugZap className="w-3.5 h-3.5" />
                      <span>
                        {connState.status === 'connecting' ? 'Connecting...' : 'Connect Wallet'}
                      </span>
                    </button>
                  )}

                  {comparedPropertyIds.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        setIsCompareModalOpen(true);
                      }}
                      className="min-h-[36px] px-2.5 py-1 rounded-xl bg-ivory-200 hover:bg-ivory-300 text-charcoal-800 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Scale className="w-3.5 h-3.5" />
                      <span>Compare ({comparedPropertyIds.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    aria-label="Close AI Concierge"
                    className="min-w-[40px] min-h-[40px] rounded-xl text-charcoal-600 hover:text-charcoal-900 hover:bg-ivory-200 flex items-center justify-center"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* TensorPass Wallet Sign-In Strip when wallet absent */}
              {(connState.status === 'noWallet' || connState.status === 'error') && (
                <div className="px-4 py-2 bg-ivory-100 border-b border-charcoal-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-charcoal-700">
                  <span>Using grounded AASHVO catalog tools. Optional AI sign-in:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void tensorpassService.signInProvider('tensorpass')}
                      className="px-2.5 py-1 rounded-lg bg-white border border-charcoal-200 font-semibold hover:bg-ivory-50"
                    >
                      TensorPass
                    </button>
                    <button
                      type="button"
                      onClick={() => void tensorpassService.signInProvider('openrouter')}
                      className="px-2.5 py-1 rounded-lg bg-white border border-charcoal-200 font-semibold hover:bg-ivory-50"
                    >
                      OpenRouter
                    </button>
                  </div>
                </div>
              )}

              {/* Message Feed */}
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 && (
                  <div className="rounded-2xl bg-white border border-charcoal-200/80 p-4 space-y-3 shadow-2xs">
                    <div className="flex items-center gap-2 text-forest-900 font-semibold text-xs">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      <span>Verified Data Only · Explicit Inquiry Confirmation</span>
                    </div>
                    <p className="text-xs text-charcoal-600 leading-relaxed">
                      Ask about zero-brokerage flats, genuine resident Family Stays (with exact meal
                      status), flatmate matching criteria, or Rental Trust rules. Inquiries always
                      ask for your explicit approval first.
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_STARTERS.map((starter) => (
                        <button
                          key={starter}
                          type="button"
                          onClick={() => void submitQuery(starter)}
                          className="text-left text-[11px] px-3 py-1.5 rounded-xl bg-ivory-100 hover:bg-forest-50 text-charcoal-800 hover:text-forest-900 border border-charcoal-200/80 transition-colors"
                        >
                          {starter}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-forest-900 text-white'
                          : msg.role === 'error'
                            ? 'bg-rose-50 border border-rose-200 text-rose-900'
                            : 'bg-white border border-charcoal-200/80 text-charcoal-800 shadow-2xs'
                      }`}
                    >
                      {msg.role === 'error' && (
                        <div className="flex items-center gap-1.5 font-semibold mb-1 text-rose-800">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Request failed</span>
                        </div>
                      )}
                      <p className="whitespace-pre-line">{msg.content}</p>

                      {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-charcoal-100 flex flex-wrap gap-1">
                          {msg.toolsUsed.map((tool) => (
                            <span
                              key={tool}
                              className="px-2 py-0.5 rounded-full bg-ivory-100 text-[10px] font-medium text-charcoal-600"
                            >
                              {tool}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Grounded Listing Cards */}
                    {msg.listings && msg.listings.length > 0 && (
                      <div className="w-full mt-2 space-y-2">
                        {msg.listings.map((card) => {
                          const isCompared = comparedPropertyIds.includes(card.id);
                          return (
                            <div
                              key={card.id}
                              className="rounded-xl bg-white border border-charcoal-200/90 p-2.5 flex items-center gap-3 shadow-2xs"
                            >
                              {card.primaryPhotoUrl && (
                                <img
                                  src={toOptimizedImageUrl(card.primaryPhotoUrl, {
                                    width: 240,
                                    quality: 75,
                                  })}
                                  alt={card.title}
                                  className="w-16 h-16 rounded-lg object-cover shrink-0 bg-ivory-200"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-xs text-charcoal-900 truncate">
                                  {card.title}
                                </p>
                                <p className="text-[11px] text-charcoal-500 truncate">
                                  {card.locality}, {card.city} · {formatINR(card.rentAmount)}/mo
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  {card.familyLivesOnProperty && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-semibold">
                                      Family Stay ({card.mealsOffered ?? 'none'})
                                    </span>
                                  )}
                                  {card.brokerageFee === 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-forest-50 text-forest-800 text-[10px] font-semibold">
                                      ₹0 Brokerage
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-col gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenListing(card)}
                                  className="px-2.5 py-1 rounded-lg bg-forest-900 hover:bg-forest-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                                >
                                  <span>View</span>
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCompareToggle(card.id)}
                                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold border ${
                                    isCompared
                                      ? 'bg-forest-100 border-forest-600 text-forest-900'
                                      : 'bg-ivory-50 border-charcoal-200 text-charcoal-700'
                                  }`}
                                >
                                  {isCompared ? 'Compared' : 'Compare'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Grounded Citations */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="w-full mt-1.5 space-y-1">
                        {msg.citations.slice(0, 3).map((cit) => (
                          <div
                            key={cit.chunkId}
                            className="rounded-lg bg-ivory-100/90 border border-charcoal-200/70 px-2.5 py-1.5 text-[11px] text-charcoal-700"
                          >
                            <span className="font-semibold text-charcoal-900">{cit.title}: </span>
                            <span>{cit.snippet}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {/* Streaming Preview */}
                {isRunning && (
                  <div className="rounded-2xl bg-white border border-charcoal-200/80 p-3 text-xs text-charcoal-700 space-y-1.5 shadow-2xs">
                    <div className="flex items-center gap-2 text-forest-800 font-semibold">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        {activeTools.length > 0
                          ? `Running verified tool: ${activeTools[activeTools.length - 1]}`
                          : 'Checking verified AASHVO data...'}
                      </span>
                    </div>
                    {streamingText && (
                      <p className="whitespace-pre-line text-charcoal-800">{streamingText}</p>
                    )}
                  </div>
                )}

                {/* Explicit Inquiry Confirmation Gate Card */}
                {pendingApproval && (
                  <div
                    role="alertdialog"
                    aria-label="Confirm inquiry submission"
                    className="rounded-2xl border-2 border-forest-700 bg-white p-4 space-y-3 shadow-lg"
                  >
                    <div className="flex items-center gap-2 text-forest-900 font-semibold text-xs">
                      <CheckCircle2 className="w-4 h-4 text-forest-700" />
                      <span>
                        Confirm Action:{' '}
                        {pendingApproval.request.tool.title ?? pendingApproval.request.call.name}
                      </span>
                    </div>
                    <pre className="text-[11px] bg-ivory-100 rounded-xl p-2.5 overflow-x-auto text-charcoal-800">
                      {JSON.stringify(pendingApproval.request.call.arguments, null, 2)}
                    </pre>
                    <p className="text-[11px] text-charcoal-600">
                      Only send inquiries you intend to pursue. Never send token deposits online
                      before visiting safely.
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => resolveApproval('decline')}
                        className="px-3 py-1.5 rounded-xl border border-charcoal-300 text-xs font-semibold text-charcoal-700 hover:bg-ivory-100"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveApproval('approve')}
                        className="px-4 py-1.5 rounded-xl bg-forest-900 hover:bg-forest-950 text-white text-xs font-semibold"
                      >
                        Confirm &amp; Send
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Input Footer */}
              <div className="p-3 sm:p-4 bg-white border-t border-charcoal-200/80 space-y-2">
                {!currentUser && (
                  <TurnstileWidget action="ai_search" onTokenChange={setTurnstileToken} />
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitQuery(input);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask about rooms, Family Stays, flatmates, or policies..."
                    aria-label="Message AASHVO AI Concierge"
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-charcoal-200 bg-ivory-50 text-xs sm:text-sm text-charcoal-900 placeholder:text-charcoal-400 focus:outline-none focus:ring-2 focus:ring-forest-700"
                  />
                  {isRunning ? (
                    <button
                      type="button"
                      onClick={handleStop}
                      aria-label="Stop assistant response"
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-800 text-white flex items-center justify-center shrink-0"
                    >
                      <Square className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={input.trim().length < 2}
                      aria-label="Send message to AASHVO AI Concierge"
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-forest-900 hover:bg-forest-950 disabled:opacity-50 text-white flex items-center justify-center shrink-0"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  )}
                </form>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
