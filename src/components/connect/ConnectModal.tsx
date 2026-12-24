import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { APPLE_EASE } from '../motion/MotionPrimitives';
import { useApp } from '../../context/AppContext';
import { useDialog } from '../../hooks/useDialog';
import { connectService } from '../../services/connectService';
import { ConnectSwipeDeck } from './ConnectSwipeDeck';
import { ConnectMatchesList } from './ConnectMatchesList';
import { ConnectChatThread } from './ConnectChatThread';
import { ConnectMatchModal } from './ConnectMatchModal';
import { ConnectProfileSettings } from './ConnectProfileSettings';
import type {
  ConnectCandidateView,
  ConnectMatchItem,
  ConnectMessageItem,
  FlatmateIntention,
  ConnectDiscoverFilters,
} from '@aashvo/contracts';
import { X, Sparkles, MessageSquare, Sliders } from 'lucide-react';

interface ConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'discover' | 'matches' | 'chat' | 'settings';
}

export const ConnectModal: React.FC<ConnectModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'discover',
}) => {
  const {
    currentUser,
    marketplaceProfiles,
    profileCompletion,
    openOnboardingModal,
    openAuthModal,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'discover' | 'matches' | 'chat' | 'settings'>(
    initialTab,
  );

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);
  const [candidates, setCandidates] = useState<ConnectCandidateView[]>([]);
  const [matches, setMatches] = useState<ConnectMatchItem[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<ConnectMatchItem | null>(null);
  const [messages, setMessages] = useState<ConnectMessageItem[]>([]);
  const [celebratedMatch, setCelebratedMatch] = useState<ConnectMatchItem | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [discoveryHidden, setDiscoveryHidden] = useState(false);
  const [isLoadingDeck, setIsLoadingDeck] = useState(true);
  const [isLoadingMatches, setIsLoadingMatches] = useState(false);
  const [selectedIntentionFilter, setSelectedIntentionFilter] = useState<FlatmateIntention | 'all'>(
    'all',
  );
  const [filters, setFilters] = useState<ConnectDiscoverFilters>({
    sortBy: 'compatibility',
  });

  // Load candidates
  const loadCandidates = useCallback(
    async (customFilters?: ConnectDiscoverFilters) => {
      setIsLoadingDeck(true);
      try {
        const activeFilters = customFilters || filters;
        const params: ConnectDiscoverFilters = {
          ...activeFilters,
          intention: activeFilters.intention,
        };
        const data = await connectService.getCandidates(params);
        setCandidates(data);
      } catch {
        // Handled in service fallback
      } finally {
        setIsLoadingDeck(false);
      }
    },
    [filters],
  );

  const handleSelectIntentionFilter = (filter: FlatmateIntention | 'all') => {
    setSelectedIntentionFilter(filter);
    const nextFilters: ConnectDiscoverFilters = {
      ...filters,
      intention: filter === 'all' ? undefined : filter,
    };
    setFilters(nextFilters);
    loadCandidates(nextFilters);
  };

  const handleApplyFilters = (newFilters: ConnectDiscoverFilters) => {
    setFilters(newFilters);
    setSelectedIntentionFilter(newFilters.intention || 'all');
    loadCandidates(newFilters);
  };

  const handleResetFilters = () => {
    const defaultFilters: ConnectDiscoverFilters = {
      sortBy: 'compatibility',
    };
    setSelectedIntentionFilter('all');
    setFilters(defaultFilters);
    loadCandidates(defaultFilters);
  };

  // Load matches
  const loadMatches = useCallback(async () => {
    if (!currentUser) {
      setMatches([]);
      return;
    }
    setIsLoadingMatches(true);
    try {
      const data = await connectService.getMatches();
      setMatches(data);
    } catch {
      setMatches([]);
    } finally {
      setIsLoadingMatches(false);
    }
  }, [currentUser]);

  // Initial load when modal opens
  useEffect(() => {
    if (isOpen) {
      loadCandidates();
      loadMatches();
    }
  }, [isOpen, loadCandidates, loadMatches]);

  // Load messages when a match is opened
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (activeTab === 'chat' && selectedMatch) {
      const fetchThread = async () => {
        try {
          const msgs = await connectService.getMessages(selectedMatch.id);
          setMessages(msgs);
        } catch {
          // Ignored
        }
      };

      fetchThread();
      timer = setInterval(fetchThread, 4000);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [activeTab, selectedMatch]);

  // Handle Swipe
  const handleSwipe = async (targetUserId: string, action: 'like' | 'pass') => {
    const res = await connectService.swipe(targetUserId, action);
    setCanUndo(true);

    if (res.matched && res.match) {
      setCelebratedMatch(res.match);
      setMatches((prev) => [res.match!, ...prev.filter((m) => m.id !== res.match!.id)]);
    }

    return res;
  };

  // Handle Undo
  const handleUndo = async () => {
    await connectService.undo();
    setCanUndo(false);
  };

  // Handle Sending a Message
  const handleSendMessage = async (content: string) => {
    if (!selectedMatch) return;
    const newMsg = await connectService.sendMessage(selectedMatch.id, content);
    setMessages((prev) => [...prev, newMsg]);
    loadMatches(); // Update snippet
  };

  // Handle Unmatching a Match
  const handleUnmatch = async (matchId: string, reason?: string) => {
    await connectService.unmatch(matchId, reason);
    setMatches((prev) => prev.filter((m) => m.id !== matchId));
    setSelectedMatch(null);
    setActiveTab('matches');
  };

  // Handle Blocking a User
  const handleBlockUser = async (targetUserId: string, reason?: string) => {
    await connectService.blockUser(targetUserId, reason);
    setMatches((prev) => prev.filter((m) => m.partner.userId !== targetUserId));
    setCandidates((prev) => prev.filter((c) => c.userId !== targetUserId));
    setSelectedMatch(null);
    setActiveTab('matches');
  };

  // Handle Reporting a User
  const handleReportUser = async (targetUserId: string, reason: string, details?: string) => {
    await connectService.reportUser(targetUserId, reason, details);
  };

  // Handle Visibility Toggle
  const handleToggleVisibility = async (hidden: boolean) => {
    const res = await connectService.updateVisibility(hidden);
    setDiscoveryHidden(res.discoveryHidden);
  };

  // Navigate to Chat with Match
  const handleStartChatFromMatch = (match: ConnectMatchItem) => {
    setCelebratedMatch(null);
    setSelectedMatch(match);
    setActiveTab('chat');
  };

  const panelRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  useDialog(panelRef, { open: isOpen, onClose });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-scrim backdrop-blur-sm">
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: APPLE_EASE }}
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Aashvo Connect"
        className="relative w-full max-w-2xl bg-canvas rounded-t-3xl sm:rounded-3xl shadow-2xl border border-charcoal-900/10 overflow-hidden flex flex-col h-[92dvh] sm:h-[94dvh] sm:max-h-[820px] pb-safe"
      >
        {/* Modal Top Header */}
        <div className="bg-white px-3 sm:px-6 py-3 sm:py-3.5 border-b border-charcoal-200/80 flex items-center justify-between flex-shrink-0 flex-wrap gap-2 sm:gap-0">
          <div className="flex items-center space-x-2 sm:space-x-3">
            <div className="flex items-baseline space-x-1.5">
              <span className="font-serif text-lg sm:text-2xl font-bold tracking-tight text-forest-700">
                aashvo connect
              </span>
              <span aria-hidden="true" className="w-2 h-2 rounded-full bg-sand-400 inline-block" />
            </div>
            <span className="hidden md:inline-block text-caption font-semibold text-charcoal-500 bg-ivory-200 px-2.5 py-0.5 rounded-full border border-charcoal-200/50">
              Co-Living Match
            </span>
          </div>

          {/* Tab Navigation Controls */}
          <div className="order-3 w-full sm:order-none sm:w-auto flex items-center bg-ivory-200/90 p-1 rounded-2xl border border-charcoal-900/10 max-w-full">
            <button
              type="button"
              onClick={() => {
                setActiveTab('discover');
                setSelectedMatch(null);
              }}
              aria-pressed={activeTab === 'discover'}
              className={`flex-1 sm:flex-none min-h-[44px] flex items-center justify-center space-x-1.5 px-3.5 sm:px-3 rounded-xl text-sm sm:text-xs font-semibold transition-colors ${
                activeTab === 'discover'
                  ? 'bg-forest-700 text-white shadow-sm'
                  : 'text-charcoal-600 hover:text-charcoal-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Discover</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('matches');
                setSelectedMatch(null);
              }}
              aria-pressed={activeTab === 'matches' || activeTab === 'chat'}
              className={`flex-1 sm:flex-none min-h-[44px] flex items-center justify-center space-x-1.5 px-3.5 sm:px-3 rounded-xl text-sm sm:text-xs font-semibold transition-colors ${
                activeTab === 'matches' || activeTab === 'chat'
                  ? 'bg-forest-700 text-white shadow-sm'
                  : 'text-charcoal-600 hover:text-charcoal-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Matches</span>
              {matches.length > 0 && (
                <span
                  className={`text-caption px-1.5 rounded-full font-bold ${
                    activeTab === 'matches' || activeTab === 'chat'
                      ? 'bg-white text-forest-800'
                      : 'bg-forest-700 text-white'
                  }`}
                >
                  {matches.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('settings');
                setSelectedMatch(null);
              }}
              title="Visibility & Standards"
              aria-label="Visibility & Standards"
              aria-pressed={activeTab === 'settings'}
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${
                activeTab === 'settings'
                  ? 'bg-forest-700 text-white shadow-sm'
                  : 'text-charcoal-600 hover:text-charcoal-900'
              }`}
            >
              <Sliders className="w-4 h-4" />
            </button>
          </div>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="order-2 sm:order-none min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-charcoal-600 hover:text-charcoal-900 hover:bg-charcoal-100 transition-colors"
            aria-label="Close Connect"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Main Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {activeTab === 'discover' && (
            <ConnectSwipeDeck
              candidates={candidates}
              onSwipe={handleSwipe}
              onUndo={handleUndo}
              canUndo={canUndo}
              onRefresh={() => loadCandidates()}
              isLoading={isLoadingDeck}
              selectedIntention={selectedIntentionFilter}
              onSelectIntention={handleSelectIntentionFilter}
              filters={filters}
              onApplyFilters={handleApplyFilters}
              onResetFilters={handleResetFilters}
              currentUser={currentUser}
              marketplaceProfiles={marketplaceProfiles}
              profileCompletion={profileCompletion}
              onOpenOnboarding={openOnboardingModal}
              onOpenAuth={openAuthModal}
            />
          )}

          {activeTab === 'matches' && (
            <ConnectMatchesList
              matches={matches}
              onSelectMatch={(match) => {
                setSelectedMatch(match);
                setActiveTab('chat');
              }}
              onGoToDiscover={() => setActiveTab('discover')}
              isLoading={isLoadingMatches}
            />
          )}

          {activeTab === 'chat' && selectedMatch && (
            <ConnectChatThread
              match={selectedMatch}
              messages={messages}
              currentUserId={currentUser?.id}
              onSendMessage={handleSendMessage}
              onBack={() => {
                setSelectedMatch(null);
                setActiveTab('matches');
              }}
              onBlockUser={handleBlockUser}
              onReportUser={handleReportUser}
              onUnmatch={handleUnmatch}
            />
          )}

          {activeTab === 'settings' && (
            <ConnectProfileSettings
              discoveryHidden={discoveryHidden}
              onToggleVisibility={handleToggleVisibility}
              currentUser={currentUser}
            />
          )}
        </div>

        {/* Mutual Match Celebration Popup */}
        {celebratedMatch && (
          <ConnectMatchModal
            match={celebratedMatch}
            onClose={() => setCelebratedMatch(null)}
            onStartChat={handleStartChatFromMatch}
          />
        )}
      </motion.div>
    </div>
  );
};
