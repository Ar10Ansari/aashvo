import React, { useEffect, useState } from 'react';
import { Activity, Database, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  fetchAiMetricsOverview,
  triggerAiKnowledgeIngest,
  type AiMetricsWithExtras,
} from '../../services/aiService';

interface AiOpsDashboardPanelProps {
  onNotify: (message: string) => void;
}

export const AiOpsDashboardPanel: React.FC<AiOpsDashboardPanelProps> = ({ onNotify }) => {
  const [metrics, setMetrics] = useState<AiMetricsWithExtras | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isIngesting, setIsIngesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAiMetricsOverview();
      setMetrics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch AI telemetry metrics.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadMetrics();
  }, []);

  const handleSyncKnowledge = async () => {
    setIsIngesting(true);
    try {
      const res = await triggerAiKnowledgeIngest();
      onNotify(
        `Knowledge sync complete: ${res.indexedChunks} indexed, ${res.skippedUnchanged} unchanged (${res.embeddingModel}).`,
      );
      await loadMetrics();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Knowledge ingestion failed.');
    } finally {
      setIsIngesting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-ivory-50 border border-charcoal-200/70">
        <div>
          <h3 className="text-sm font-bold text-charcoal-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-forest-800" />
            <span>AI Observability, Cost &amp; Safety Telemetry (Last 24h)</span>
          </h3>
          <p className="text-caption text-charcoal-500">
            Tracks Gemini / fallback usage, pgvector chunk count, prompt injection defense blocks,
            and pending HITL approvals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSyncKnowledge()}
            disabled={isIngesting}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-forest-900 hover:bg-forest-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5 text-sand-300" />
            <span>{isIngesting ? 'Syncing...' : 'Sync Knowledge Index'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadMetrics()}
            disabled={isLoading}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-charcoal-200 hover:bg-ivory-100 text-xs font-semibold text-charcoal-700 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {metrics && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-charcoal-200 bg-white p-3.5">
              <span className="text-caption text-charcoal-500 block">Requests (24h)</span>
              <span className="text-xl font-bold text-charcoal-900">
                {metrics.totalRequests24h}
              </span>
            </div>
            <div className="rounded-2xl border border-charcoal-200 bg-white p-3.5">
              <span className="text-caption text-charcoal-500 block">Avg / p95 Latency</span>
              <span className="text-xl font-bold text-charcoal-900">
                {metrics.avgLatencyMs}ms / {metrics.p95LatencyMs}ms
              </span>
            </div>
            <div className="rounded-2xl border border-charcoal-200 bg-white p-3.5">
              <span className="text-caption text-charcoal-500 block">Estimated Cost</span>
              <span className="text-xl font-bold text-forest-800">
                ${metrics.totalEstimatedCostUsd.toFixed(4)}
              </span>
            </div>
            <div className="rounded-2xl border border-charcoal-200 bg-white p-3.5">
              <span className="text-caption text-charcoal-500 block">
                Injection Blocks / Pending HITL
              </span>
              <span className="text-xl font-bold text-amber-700">
                {metrics.injectionBlockedCount} / {metrics.pendingApprovalCount}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-charcoal-200 bg-white p-4 space-y-2 text-xs">
              <span className="font-bold text-charcoal-900 block">By AI Capability</span>
              {metrics.byFeature.length === 0 ? (
                <p className="text-charcoal-500 text-caption">
                  No AI events recorded in the last 24 hours.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {metrics.byFeature.map((row) => (
                    <div
                      key={row.feature}
                      className="flex items-center justify-between py-1.5 border-b border-charcoal-100 last:border-0"
                    >
                      <span className="font-semibold text-charcoal-800">{row.feature}</span>
                      <span className="text-charcoal-600">
                        {row.requests} reqs · {row.avgLatencyMs}ms avg · ${row.costUsd.toFixed(4)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-charcoal-200 bg-white p-4 space-y-2 text-xs">
              <span className="font-bold text-charcoal-900 block">Index &amp; Service Posture</span>
              <p className="text-charcoal-600">
                Indexed pgvector chunks: <strong>{metrics.indexedChunks ?? 0}</strong>
              </p>
              <p className="text-charcoal-600">
                Fallback rate: <strong>{Math.round(metrics.fallbackRate * 100)}%</strong>
              </p>
              <p className="text-charcoal-600">
                FastAPI AI Sidecar:{' '}
                <strong>
                  {metrics.aiSidecarReachable ? 'Connected' : 'Postgres Fallback Mode'}
                </strong>
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
