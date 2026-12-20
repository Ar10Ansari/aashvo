import React, { useState } from 'react';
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
import { TurnstileWidget } from '../security/TurnstileWidget';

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

  const runSearch = async (text: string) => {
    const clean = text.trim();
    if (clean.length < 2) return;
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
        turnstileToken,
      );
      setResult(response);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(query);
  };

  const handleCitationClick = (citation: AiCitation) => {
    if (citation.sourceType !== 'property_listing') return;
    const match = properties.find((p) => p.id === citation.sourceId);
    if (match) {
      onSelectProperty(match);
    }
  };

  return (
    <div className="mb-6 rounded-2xl border border-charcoal-900/[0.08] bg-white/95 shadow-2xs overflow-hidden">
      <div className="p-3.5 sm:p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-forest-900 text-sand-200">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-charcoal-900">Ask Aashvo AI</h3>
              <p className="text-[11px] text-charcoal-500">
                Grounded hybrid search across verified listings &amp; zero-brokerage safety policies
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-ivory-100 hover:bg-ivory-200 text-xs font-medium text-charcoal-700 inline-flex items-center gap-1 transition-colors"
          >
            <span>{isOpen ? 'Hide' : 'Expand'}</span>
            {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask e.g. 'Quiet furnished room in DLF Phase 2 under 18k with WiFi'..."
              aria-label="Ask Aashvo AI property or policy question"
              className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-xl border border-charcoal-200 bg-ivory-50 text-xs sm:text-sm text-charcoal-900 placeholder:text-charcoal-400 focus:outline-none focus:ring-2 focus:ring-forest-700"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching || query.trim().length < 2}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors press-scale shrink-0"
          >
            <Bot className="w-4 h-4 text-sand-300" />
            <span>{isSearching ? 'Searching...' : 'Ask AI'}</span>
          </button>
        </form>

        <TurnstileWidget action="ai_search" onTokenChange={setTurnstileToken} />

        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                void runSearch(sample);
              }}
              className="text-[11px] px-2.5 py-1 rounded-full bg-ivory-100 hover:bg-forest-50 text-charcoal-700 hover:text-forest-900 border border-charcoal-200/70 transition-colors"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {isOpen && result && (
        <div className="border-t border-charcoal-100 bg-ivory-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {result.injectionBlocked ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
                  <AlertTriangle className="w-3 h-3" />
                  Safety Filter Triggered
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                  <ShieldCheck className="w-3 h-3" />
                  Grounded · {Math.round(result.confidenceScore * 100)}%
                </span>
              )}
              <span className="text-[11px] text-charcoal-500">
                Model: {result.model} · {result.latencyMs}ms
                {result.fallbackUsed ? ' (Safe Fallback)' : ''}
              </span>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-charcoal-800 whitespace-pre-line leading-relaxed">
            {result.answer}
          </p>

          {result.citations.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-500 block">
                Verified Citations ({result.citations.length})
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {result.citations.map((cit) => {
                  const isProperty = cit.sourceType === 'property_listing';
                  const matchedInMemory =
                    isProperty && properties.some((p) => p.id === cit.sourceId);
                  return (
                    <div
                      key={cit.chunkId}
                      className="rounded-xl border border-charcoal-200/80 bg-white p-2.5 text-xs flex flex-col justify-between gap-1.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-charcoal-900 truncate">{cit.title}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-ivory-100 text-charcoal-600 shrink-0">
                            {isProperty ? 'Listing' : 'Policy'}
                          </span>
                        </div>
                        <p className="text-[11px] text-charcoal-600 mt-1 line-clamp-2">{cit.snippet}</p>
                      </div>
                      {matchedInMemory && (
                        <button
                          type="button"
                          onClick={() => handleCitationClick(cit)}
                          className="self-start text-[11px] font-semibold text-forest-800 hover:text-forest-950 inline-flex items-center gap-1"
                        >
                          <span>Inspect Listing</span>
                          <ExternalLink className="w-3 h-3" />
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
