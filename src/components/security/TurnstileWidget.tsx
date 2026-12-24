import React, { useEffect, useId, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';

interface TurnstileApi {
  render: (
    container: HTMLElement | string,
    options: {
      sitekey: string;
      action?: string;
      theme?: 'auto' | 'light' | 'dark';
      size?: 'normal' | 'compact' | 'flexible';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: (errorCode?: string) => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptLoaderPromise: Promise<void> | null = null;

export function getTurnstileSiteKey(): string {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_TURNSTILE_SITE_KEY) {
    return String(import.meta.env.VITE_TURNSTILE_SITE_KEY).trim();
  }
  return '';
}

export function isTurnstileClientEnabled(): boolean {
  return getTurnstileSiteKey().length > 0;
}

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve();
  }
  if (window.turnstile) {
    return Promise.resolve();
  }
  if (scriptLoaderPromise) {
    return scriptLoaderPromise;
  }

  scriptLoaderPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]`,
    );
    if (existing) {
      if (window.turnstile) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Cloudflare Turnstile')),
        {
          once: true,
        },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoaderPromise = null;
      reject(new Error('Failed to load Cloudflare Turnstile verification script'));
    };
    document.head.appendChild(script);
  });

  return scriptLoaderPromise;
}

export interface TurnstileWidgetProps {
  action: string;
  onTokenChange: (token: string | null) => void;
  className?: string;
}

export const TurnstileWidget: React.FC<TurnstileWidgetProps> = ({
  action,
  onTokenChange,
  className = '',
}) => {
  const siteKey = getTurnstileSiteKey();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const fallbackId = useId();
  const [status, setStatus] = useState<'idle' | 'ready' | 'verified' | 'expired' | 'error'>('idle');

  useEffect(() => {
    if (!siteKey) {
      onTokenChange(null);
      return;
    }

    let cancelled = false;
    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        setStatus('ready');
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          action,
          theme: 'light',
          size: 'flexible',
          callback: (token: string) => {
            if (!cancelled) {
              setStatus('verified');
              onTokenChange(token);
            }
          },
          'expired-callback': () => {
            if (!cancelled) {
              setStatus('expired');
              onTokenChange(null);
            }
          },
          'error-callback': () => {
            if (!cancelled) {
              setStatus('error');
              onTokenChange(null);
            }
          },
        });
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
          onTokenChange(null);
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore widget cleanup errors on unmount
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, action, onTokenChange]);

  if (!siteKey) {
    return null;
  }

  const handleReset = () => {
    setStatus('ready');
    onTokenChange(null);
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
    }
  };

  return (
    <div className={`rounded-xl border border-charcoal-200/80 bg-ivory-50/70 p-2.5 ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="inline-flex items-center gap-1.5 text-caption font-medium text-charcoal-600">
          <ShieldCheck className="w-3.5 h-3.5 text-forest-700" />
          <span>Human verification</span>
        </span>
        {(status === 'expired' || status === 'error') && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[44px] items-center gap-1 px-2 text-caption font-semibold text-forest-700 hover:underline"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        )}
      </div>
      <div
        id={`turnstile-${fallbackId}`}
        ref={containerRef}
        data-testid={`turnstile-widget-${action}`}
      />
      {status === 'error' && (
        <p className="mt-1 text-caption text-amber-700">
          Security check could not load. Please retry or check network extensions.
        </p>
      )}
    </div>
  );
};
