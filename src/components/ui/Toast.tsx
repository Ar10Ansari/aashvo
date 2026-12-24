import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp, type ToastVariant } from '../../context/AppContext';

const EASE_APPLE = [0.22, 1, 0.36, 1] as const;

const ICONS: Record<ToastVariant, { Icon: typeof CheckCircle2; tone: string }> = {
  success: { Icon: CheckCircle2, tone: 'text-forest-300' },
  // The danger token is 3.97:1 on charcoal-900: above the 3:1 an icon needs (WCAG 1.4.11).
  error: { Icon: AlertCircle, tone: 'text-danger' },
  info: { Icon: Info, tone: 'text-sand-300' },
};

const ToastCard: React.FC<{ message: string; variant: ToastVariant; onDismiss: () => void }> = ({
  message,
  variant,
  onDismiss,
}) => {
  const { Icon, tone } = ICONS[variant];
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: EASE_APPLE }}
      role={variant === 'error' ? 'alert' : undefined}
      className="on-dark pointer-events-auto col-start-1 row-start-1 flex items-center gap-3 rounded-2xl border border-charcoal-700 bg-charcoal-900 pl-4 sm:pl-5 pr-1.5 py-1.5 text-sm shadow-lift"
    >
      <Icon aria-hidden="true" className={`w-5 h-5 flex-shrink-0 ${tone}`} />
      <span className="flex-1 py-2 font-medium text-ivory-100">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="flex min-h-[44px] min-w-[44px] flex-shrink-0 items-center justify-center rounded-full text-ivory-100 hover:bg-ivory-50/10 transition-colors duration-200 ease-apple"
      >
        <X aria-hidden="true" className="w-4 h-4" />
      </button>
    </motion.div>
  );
};

export const Toast: React.FC = () => {
  const { toast, toastVariant, dismissToast } = useApp();
  const isError = toastVariant === 'error';

  // The polite region stays mounted for the whole session: screen readers only announce
  // text inserted into a region they already know about, so a region that mounts
  // together with its message is often skipped. It is click-through while empty.
  // Failures are announced at once instead: role="alert" speaks on insertion, so that
  // region mounts with its message and never sits empty in the page.
  return (
    <div className="pointer-events-none fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto sm:right-6 sm:max-w-sm z-70 grid">
      <div role="status" aria-live="polite" aria-atomic="true" className="col-start-1 row-start-1">
        <AnimatePresence mode="wait">
          {toast && !isError && (
            <ToastCard
              key={toast}
              message={toast}
              variant={toastVariant}
              onDismiss={dismissToast}
            />
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence mode="wait">
        {toast && isError && (
          <ToastCard key={toast} message={toast} variant="error" onDismiss={dismissToast} />
        )}
      </AnimatePresence>
    </div>
  );
};
