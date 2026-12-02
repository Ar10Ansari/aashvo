import React from 'react';
import { useApp } from '../../context/AppContext';
import { CheckCircle2 } from 'lucide-react';

export const Toast: React.FC = () => {
  const { toast } = useApp();

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 bg-charcoal-900/95 backdrop-blur-md text-white px-4 sm:px-5 py-3.5 rounded-2xl shadow-2xl border border-charcoal-700 flex items-center space-x-3 text-sm"
    >
      <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
      <span className="font-medium text-ivory-100">{toast}</span>
    </div>
  );
};
