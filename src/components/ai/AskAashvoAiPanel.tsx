import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { AiCitation, AiSearchResponse } from '@aashvo/contracts';
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { searchAashvoAi } from '../../services/aiService';
import type { MealsOffered, Property, RoomType } from '../../types';
import { TurnstileWidget, isTurnstileClientEnabled } from '../security/TurnstileWidget';
import { Stagger, StaggerItem } from '../motion';

interface AskAashvoAiPanelProps {
  properties: Property[];
  activeTab: string;
  city?: string;
  maxRent?: number;
  mealsOffered?: MealsOffered | 'all';
  roomType?: RoomType | 'all';
  onSelectProperty: (property: Property) => void;
}

const SAMPLE_PROMPTS = [
  'Private room with zero brokerage under 18000',
  'Family stay with home-cooked meals included',
  'How does Aashvo protect exact address privacy?',
];

export const AskAashvoAiPanel: React.FC<AskAashvoAiPanelProps> = ({
  properties,
  activeTab,
  city,
  maxRent,
  mealsOffered,
  roomType,
  onSelectProperty,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [result, setResult] = useState<AiSearchResponse | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  // The human check is mounted by the first question, not on page load.
  const [verificationRequested, setVerificationRequested] = useState(false);
  const [awaitingVerification, setAwaitingVerification] = useState(false);
  const pendingQueryRef = useRef<string | null>(null);
  const uid = useId();

  const runSearch = async (text: string, token: string | null = turnstileToken) => {
    const clean = text.trim();
    if (clean.length < 2) return;
    pendingQueryRef.current = null;
    setAwaitingVerification(false);
    setIsOpen(true);
    setIsSearching(true);
    try {
      const response = await searchAashvoAi(
        {
          query: clean,
          city: city || undefined,
          category: activeTab === 'family_stays' ? 'family_stays' : undefined,
          roomType:
            activeTab === 'entire_flats'
              ? 'entire_flat'
              : roomType && roomType !== 'all'
                ? roomType
                : undefined,
          maxRent: maxRent && maxRent > 0 ? maxRent : undefined,
          mealsOffered: mealsOffered && mealsOffered !== 'all' ? mealsOffered : undefined,
          includePolicies: true,
          topK: 5,
        },
        properties,
        token,
      );
      setResult(response);
    } finally {
      setIsSearching(false);
    }
  };
  const runSearchRef = useRef(runSearch);
  useEffect(() => {
    runSearchRef.current = runSearch;
  });

  // First question with the check enabled: mount it and answer as soon as it passes.
  // Asking again while it is still pending sends the question without waiting.
  const ask = (text: string) => {
    if (text.trim().length < 2) return;
    if (isTurnstileClientEnabled() && !turnstileToken && !verificationRequested) {
      pendingQueryRef.current = text;
      setVerificationRequested(true);
      setAwaitingVerification(true);
      return;
    }
    void runSearch(text);
  };

  // Stable identity: the widget re-renders its challenge whenever this callback changes.
  const handleTokenChange = useCallback((token: string | null) => {
    setTurnstileToken(token);
    if (token && pendingQueryRef.current) void runSearchRef.current(pendingQueryRef.current, token);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    ask(query);
  };

  const handleCitationClick = (citation: AiCitation) => {
    if (citation.sourceType !== 'property_listing') return;
    const match = properties.find((p) => p.id === citation.sourceId);
    if (match) {
      onSelectProperty(match);
    }
  };

  return (
    <div className="h-full rounded-3xl border border-charcoal-900/10 bg-surface shadow-card overflow-hidden">
      <div className="p-6 sm:p-8 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-forest-800 text-sand-300 shadow-soft">
              <Sparkles aria-hidden="true" className="w-5 h-5" />
            </span>
            <div>
              <p className="eyebrow mb-1">Assistant</p>
              <h3 className="font-serif text-2xl font-semibold text-ink">Ask Aashvo AI</h3>
              <p className="mt-1 text-sm text-charcoal-500">
                Ask about verified listings and our zero-brokerage safety policies.
              </p>
            </div>
          </div>

          {/* The toggle exists only once there is an answer to show or hide */}
          {result && (
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-expanded={isOpen}
              aria-controls={`${uid}-answer`}
              className="min-h-[44px] px-3 rounded-xl hover:bg-ivory-200 text-footnote font-semibold text-charcoal-800 inline-flex items-center gap-1 shrink-0"
            >
              <span>{isOpen ? 'Hide answer' : 'Show answer'}</span>
              {isOpen ? (
                <ChevronUp aria-hidden="true" className="w-4 h-4" />
              ) : (
                <ChevronDown aria-hidden="true" className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <label htmlFor={`${uid}-question`} className="sr-only">
              Ask Aashvo AI property or policy question
            </label>
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-charcoal-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              id={`${uid}-question`}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Quiet furnished room under 18k with WiFi"
              className="w-full min-h-[44px] pl-11 pr-4 rounded-xl border border-charcoal-900/10 bg-canvas text-base sm:text-sm text-ink"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching || query.trim().length < 2}
            className="min-h-[44px] px-5 rounded-xl bg-forest-800 hover:bg-forest-900 disabled:opacity-50 text-ivory-50 text-sm font-semibold inline-flex items-center justify-center gap-2 press-scale shrink-0"
          >
            <Bot aria-hidden="true" className="w-4 h-4" />
            <span>{isSearching ? 'Searching...' : 'Ask AI'}</span>
          </button>
        </form>

        {verificationRequested && (
          <>
            {awaitingVerification && (
              <p role="status" className="text-footnote text-charcoal-500">
                One quick check before your first answer. Your question is sent as soon as it
                passes.
              </p>
            )}
            <TurnstileWidget action="ai_search" onTokenChange={handleTokenChange} />
          </>
        )}

        <Stagger className="flex flex-wrap gap-2">
          {SAMPLE_PROMPTS.map((sample) => (
            <StaggerItem key={sample} y={12}>
              <button
                type="button"
                disabled={isSearching}
                onClick={() => {
                  setQuery(sample);
                  ask(sample);
                }}
                className="min-h-[44px] px-4 rounded-full text-footnote font-medium text-left text-charcoal-800 bg-ivory-100 border border-charcoal-900/10 hover:border-forest-700/40 hover:bg-forest-50 hover:text-forest-900 transition-colors duration-200"
              >
                {sample}
              </button>
            </StaggerItem>
          ))}
        </Stagger>
      </div>

      {isSearching && !result && (
        <div
          role="status"
          aria-label="Searching for an answer"
          className="border-t border-charcoal-900/10 p-6 sm:p-8"
        >
          <div aria-hidden="true" className="space-y-2.5">
            <div className="h-3 w-1/3 rounded bg-ivory-200" />
            <div className="h-3 w-full rounded bg-ivory-200" />
            <div className="h-3 w-4/5 rounded bg-ivory-200" />
          </div>
        </div>
      )}

      {/* Stays mounted while collapsed so the toggle's aria-controls always points at it */}
      {result && (
        <div
          id={`${uid}-answer`}
          hidden={!isOpen}
          aria-busy={isSearching}
          className={`border-t border-charcoal-900/10 p-6 sm:p-8 space-y-3 ${isSearching ? 'opacity-60' : ''}`}
        >
          {/* No model name or latency here: those are diagnostics, not answers */}
          {result.injectionBlocked ? (
            <p className="inline-flex items-center gap-1.5 text-footnote font-semibold text-danger">
              <AlertTriangle aria-hidden="true" className="w-4 h-4" />
              Safety Filter Triggered
            </p>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-footnote font-medium text-success">
              <ShieldCheck aria-hidden="true" className="w-4 h-4" />
              Grounded · {Math.round(result.confidenceScore * 100)}%
            </p>
          )}

          <p className="text-base text-charcoal-800 whitespace-pre-line leading-relaxed">
            {result.answer}
          </p>

          {result.citations.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <span className="text-footnote font-semibold text-charcoal-500 block">
                Verified citations ({result.citations.length})
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {result.citations.map((cit) => {
                  const isProperty = cit.sourceType === 'property_listing';
                  const matchedInMemory =
                    isProperty && properties.some((p) => p.id === cit.sourceId);
                  return (
                    <div
                      key={cit.chunkId}
                      className="rounded-xl border border-charcoal-900/10 bg-canvas p-4 text-sm flex flex-col justify-between gap-1.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-charcoal-900 truncate">
                            {cit.title}
                          </span>
                          <span className="text-caption text-charcoal-500 shrink-0">
                            {isProperty ? 'Listing' : 'Policy'}
                          </span>
                        </div>
                        <p className="text-footnote text-charcoal-500 mt-1 line-clamp-2">
                          {cit.snippet}
                        </p>
                      </div>
                      {matchedInMemory && (
                        <button
                          type="button"
                          onClick={() => handleCitationClick(cit)}
                          className="self-start min-h-[44px] text-footnote font-semibold text-forest-800 hover:text-forest-900 inline-flex items-center gap-1"
                        >
                          <span>Inspect Listing</span>
                          <ExternalLink aria-hidden="true" className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
