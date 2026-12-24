import React, { useEffect, useRef } from 'react';
import { AlertCircle, Loader2, SearchX, X } from 'lucide-react';
import { useDialog } from '../hooks/useDialog';
import { routeStatusCopy } from './routeStatusCopy';
import type { RouteLookup } from './useRouteLookup';

interface RouteStatusDialogProps {
  lookup: RouteLookup;
  onClose: () => void;
  onRetry: () => void;
  /** Leaves for the results the missing page belongs to. */
  onBrowse: () => void;
}

const BUTTON =
  'min-h-[44px] px-5 text-sm font-semibold rounded-xl transition-colors duration-200 ease-apple';
const PRIMARY = `${BUTTON} text-ivory-50 bg-forest-800 hover:bg-forest-900`;
const SECONDARY = `${BUTTON} text-ink bg-charcoal-900/5 hover:bg-charcoal-900/10`;

/**
 * Stands in for a listing or profile that was opened by its address while it loads, and
 * says so plainly when there is nothing at that address or it could not be loaded.
 */
export const RouteStatusDialog: React.FC<RouteStatusDialogProps> = ({
  lookup,
  onClose,
  onRetry,
  onBrowse,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  useDialog(panelRef, { onClose });
  const { status } = lookup;
  const copy = routeStatusCopy(lookup.route.kind, status);

  // The panel is already focused when the answer arrives, so a changed title would not be
  // read out: focus moves to the button that matters, and the title is announced below.
  useEffect(() => {
    if (status !== 'loading') primaryRef.current?.focus();
  }, [status]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-5">
      <div
        ref={panelRef}
        role={status === 'error' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby="route-status-title"
        aria-describedby="route-status-body"
        aria-busy={status === 'loading'}
        className="relative p-8 bg-surface rounded-3xl shadow-card border border-charcoal-900/10 max-w-sm w-full text-center"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-2 right-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-charcoal-500 hover:text-ink"
          aria-label="Close"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
        {status === 'loading' ? (
          <Loader2
            className="w-8 h-8 mx-auto text-forest-700 motion-safe:animate-spin mb-4"
            aria-hidden="true"
          />
        ) : (
          <div
            className={`w-12 h-12 mx-auto mb-4 rounded-full flex items-center justify-center ${
              status === 'error'
                ? 'bg-danger/10 text-danger'
                : 'bg-charcoal-900/5 text-charcoal-500'
            }`}
          >
            {status === 'error' ? (
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            ) : (
              <SearchX className="w-6 h-6" aria-hidden="true" />
            )}
          </div>
        )}
        <h2 id="route-status-title" className="text-lg font-semibold text-ink mb-2">
          {copy.title}
        </h2>
        <p
          id="route-status-body"
          className={status === 'loading' ? 'sr-only' : 'text-sm text-charcoal-500 mb-6'}
        >
          {copy.body}
        </p>
        <span className="sr-only" role="status">
          {status === 'loading' ? '' : copy.title}
        </span>
        {status !== 'loading' && (
          <div className="flex gap-2 justify-center">
            <button
              ref={primaryRef}
              type="button"
              onClick={status === 'error' ? onRetry : onBrowse}
              className={PRIMARY}
            >
              {status === 'error' ? 'Try Again' : copy.browse}
            </button>
            {status === 'error' && (
              <button type="button" onClick={onClose} className={SECONDARY}>
                Close
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
