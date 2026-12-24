import React from 'react';
import {
  Clock,
  Receipt,
  UserCheck,
  CheckCircle2,
  ShieldCheck,
  ChevronRight,
  Calculator,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ScrollReveal } from '../motion/MotionPrimitives';

export const TrustFeatures: React.FC = () => {
  const { setIsRentalTrustOpen, setIsCalculatorOpen } = useApp();

  const pillars = [
    {
      icon: Receipt,
      title: 'Itemized Cost Breakdown',
      body: 'See the exact monthly rent, security deposit, society maintenance, and electricity per-unit cost upfront.',
      badge: 'Full deposit refund terms disclosed',
    },
    {
      icon: Clock,
      title: 'Verified Freshness Badges',
      body: 'Every listing displays when availability was last re-confirmed. Inactive listings are paused automatically.',
      badge: 'No calls for already-rented places',
    },
    {
      icon: UserCheck,
      title: 'Direct Provider Identity',
      body: 'Direct home owners and room-seeking flatmates are marked with ₹0 brokerage fees.',
      badge: 'Zero pushy telecallers or broker spam',
    },
  ];

  return (
    <section className="py-16 sm:py-24 bg-surface border-y border-charcoal-900/10">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <ScrollReveal>
          <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-16">
            <span className="text-caption font-semibold uppercase tracking-[0.14em] text-forest-700 block">
              Trust & Transparency
            </span>
            <h2 className="font-serif text-title font-semibold text-ink mt-3 mb-3">
              No broker markups. No phantom listings.
            </h2>
            <p className="text-base text-charcoal-500 leading-relaxed">
              Every listing on Aashvo includes itemized costs, confirmed availability, and direct
              contact options.
            </p>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {pillars.map((item, idx) => {
            const Icon = item.icon;
            return (
              <ScrollReveal key={item.title} delay={idx * 0.06}>
                <div className="h-full p-6 sm:p-8 rounded-2xl bg-ivory-100 border border-charcoal-900/10 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-3 mb-3 sm:block sm:mb-0">
                      <div className="w-11 h-11 shrink-0 rounded-xl bg-forest-800/[0.08] text-forest-800 flex items-center justify-center sm:mb-5">
                        <Icon className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
                      </div>
                      <h3 className="font-serif text-xl font-semibold text-ink sm:mb-3">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-base text-charcoal-500 leading-relaxed mb-4 sm:mb-6">
                      {item.body}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-forest-900 pt-4 border-t border-charcoal-900/10">
                    <CheckCircle2 className="w-4 h-4 text-forest-700 shrink-0" aria-hidden="true" />
                    <span>{item.badge}</span>
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>

        {/* Full-width Rental Trust & Rent Split Portal Banner */}
        <ScrollReveal delay={0.1}>
          <div className="on-dark mt-8 sm:mt-12 relative overflow-hidden p-6 sm:p-10 rounded-3xl bg-forest-800 text-ivory-50 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-28 -right-20 w-80 h-80 rounded-full bg-sand-400/15 blur-3xl"
            />
            <div className="max-w-xl relative z-10">
              <div className="flex items-center gap-2 text-sand-300 text-sm font-semibold mb-3">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Rental Trust Infrastructure</span>
              </div>
              <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-ivory-50 mb-3 leading-snug">
                Auditable Tenancy Agreements & Move-in Condition Logs
              </h3>
              <p className="text-base text-ivory-200 leading-relaxed">
                Protect your deposit and stay. Access mutual digital leases, rent payment ledgers,
                room-by-room condition logs, verified two-sided reviews, and community dispute
                resolution.
              </p>
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full lg:w-auto shrink-0">
              <button
                type="button"
                onClick={() => setIsCalculatorOpen(true)}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 bg-white/10 hover:bg-white/15 text-ivory-50 border border-white/10 rounded-full font-medium text-sm press-scale transition-[background-color,transform] duration-200 ease-apple"
              >
                <Calculator className="w-4 h-4 text-sand-300" aria-hidden="true" />
                <span>Rent Split Calculator</span>
              </button>

              <button
                type="button"
                onClick={() => setIsRentalTrustOpen(true)}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 bg-sand-300 hover:bg-sand-200 text-forest-950 rounded-full font-semibold text-sm press-scale transition-[background-color,transform] duration-200 ease-apple"
              >
                <span>Open Rental Trust Portal</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
};
