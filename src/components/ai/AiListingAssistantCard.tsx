import React, { useState } from 'react';
import type { AiListingAnalyzeResponse, AiListingDraftPayload } from '@aashvo/contracts';
import { AlertCircle, Check, Sparkles, X } from 'lucide-react';
import { analyzeListingWithAi, decideAiListingProposal } from '../../services/aiService';

interface AiListingAssistantCardProps {
  cityHint: string;
  localityHint: string;
  imageUrls: string[];
  onApproveDraft: (draft: AiListingDraftPayload) => void;
  onNotify: (msg: string) => void;
}

export const AiListingAssistantCard: React.FC<AiListingAssistantCardProps> = ({
  cityHint,
  localityHint,
  imageUrls,
  onApproveDraft,
  onNotify,
}) => {
  const [notes, setNotes] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDeciding, setIsDeciding] = useState(false);
  const [proposal, setProposal] = useState<AiListingAnalyzeResponse | null>(null);

  const handleAnalyze = async () => {
    if (notes.trim().length < 10) {
      onNotify('Enter at least 10 characters describing your room or property first.');
      return;
    }
    setIsAnalyzing(true);
    try {
      const safeUrls = imageUrls.filter((u) => u.startsWith('https://')).slice(0, 4);
      const res = await analyzeListingWithAi({
        rawNotes: notes.trim(),
        cityHint: cityHint || undefined,
        localityHint: localityHint || undefined,
        imageUrls: safeUrls,
      });
      setProposal(res);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDecision = async (decision: 'approve' | 'reject') => {
    if (!proposal) return;
    setIsDeciding(true);
    try {
      if (proposal.proposalId) {
        await decideAiListingProposal(proposal.proposalId, { decision });
      }
      if (decision === 'approve') {
        onApproveDraft(proposal.extracted);
        onNotify('Approved AI draft applied to your listing form.');
      } else {
        onNotify('AI draft rejected. Form values were not changed.');
      }
      setProposal(null);
    } catch (err) {
      if (decision === 'approve') {
        onApproveDraft(proposal.extracted);
        onNotify('Draft applied to form (review before final submission).');
        setProposal(null);
      } else {
        onNotify(err instanceof Error ? err.message : 'Could not update AI proposal state.');
      }
    } finally {
      setIsDeciding(false);
    }
  };

  return (
    <div className="rounded-2xl border border-forest-200 bg-forest-50/50 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-forest-800 shrink-0" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-forest-900">
              AI Listing Intelligence (Human-Approved Draft)
            </h3>
            <p className="text-caption text-charcoal-600">
              Paste rough notes about rent, room type, meals, and amenities. Nothing is applied
              until you approve.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Fully furnished private room in DLF Phase 4, rent 18500, deposit 20000, WiFi, AC, power backup..."
          aria-label="Rough property notes for AI extraction"
          className="flex-1 rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-xs text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-forest-700"
        />
        <button
          type="button"
          onClick={() => void handleAnalyze()}
          disabled={isAnalyzing || notes.trim().length < 10}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 disabled:opacity-50 text-white text-xs font-semibold shrink-0 self-start sm:self-stretch"
        >
          {isAnalyzing ? 'Extracting...' : 'Generate Draft'}
        </button>
      </div>

      {proposal && (
        <div className="rounded-xl bg-white border border-charcoal-200 p-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-charcoal-900">Proposed Draft Preview</span>
            <span className="text-caption text-charcoal-500">
              {proposal.model} · Confidence {Math.round(proposal.confidenceScore * 100)}%
            </span>
          </div>
          <p className="text-caption text-charcoal-600">{proposal.diffSummary}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-caption bg-ivory-50 p-2.5 rounded-lg border border-charcoal-100">
            <div>
              <span className="font-semibold text-charcoal-700">Title: </span>
              <span>{proposal.extracted.title || '—'}</span>
            </div>
            <div>
              <span className="font-semibold text-charcoal-700">Monthly Rent: </span>
              <span>
                {proposal.extracted.rentAmount
                  ? `₹${proposal.extracted.rentAmount}`
                  : 'Not extracted'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-charcoal-700">Category / Room: </span>
              <span>
                {proposal.extracted.category || 'flats_rooms'} ·{' '}
                {proposal.extracted.roomType || 'private_room'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-charcoal-700">Amenities: </span>
              <span>{proposal.extracted.amenities?.join(', ') || 'None detected'}</span>
            </div>
          </div>

          {proposal.extracted.complianceWarnings.length > 0 && (
            <div className="flex items-start gap-1.5 text-caption text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div>{proposal.extracted.complianceWarnings.join(' ')}</div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => void handleDecision('approve')}
              className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Approve &amp; Apply Draft</span>
            </button>
            <button
              type="button"
              disabled={isDeciding}
              onClick={() => void handleDecision('reject')}
              className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-charcoal-100 hover:bg-charcoal-200 text-charcoal-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reject Draft</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
