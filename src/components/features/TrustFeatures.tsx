import React from 'react';
import { Clock, Receipt, UserCheck, CheckCircle2, ShieldCheck, ChevronRight, Calculator } from 'lucide-react';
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
    <section className="py-12 sm:py-24 lg:py-28 bg-white border-y border-charcoal-900/[0.06]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <ScrollReveal>
          <div className="text-center max-w-2xl mx-auto mb-7 sm:mb-16">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-forest-700 block">
              Trust & Transparency
            </span>
            <h2 className="font-serif text-[1.7rem] sm:text-4xl lg:text-[2.6rem] font-semibold text-charcoal-900 mt-2 sm:mt-3 mb-2 sm:mb-3 tracking-[-0.025em] leading-[1.12]">
              No broker markups. No phantom listings.
            </h2>
            <p className="text-sm text-charcoal-600 leading-relaxed font-sans">
              Every listing on Aashvo includes itemized costs, confirmed availability, and direct contact options.
            </p>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-6 lg:gap-7">
          {pillars.map((item, idx) => {
            const Icon = item.icon;
            return (
              <ScrollReveal key={item.title} delay={idx * 0.06}>
                <div className="h-full p-5 sm:p-8 rounded-[28px] bg-[#FAF8F5] border border-charcoal-900/[0.06] hover:bg-white hover:shadow-apple transition-[background-color,box-shadow,border-color] duration-300 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-3 mb-2 sm:block sm:mb-0">
                      <div className="w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-xl sm:rounded-2xl bg-forest-800/8 text-forest-800 flex items-center justify-center sm:mb-5">
                        <Icon className="w-[18px] h-[18px] sm:w-5 sm:h-5" strokeWidth={1.8} />
                      </div>
                      <h3 className="font-serif text-lg sm:text-xl font-semibold text-charcoal-900 sm:mb-2.5 tracking-[-0.015em]">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-sm text-charcoal-600 leading-relaxed mb-3 sm:mb-6">
                      {item.body}
                    </p>
                  </div>
                  <div className="flex items-center space-x-2 text-xs font-semibold text-forest-900 pt-3 sm:pt-4 border-t border-charcoal-900/[0.07]">
                    <CheckCircle2 className="w-4 h-4 text-forest-700 shrink-0" />
                    <span>{item.badge}</span>
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>

        {/* Full-width Rental Trust & Rent Split Portal Banner */}
        <ScrollReveal delay={0.1}>
          <div className="mt-5 sm:mt-12 relative overflow-hidden p-5 sm:p-10 rounded-[28px] sm:rounded-[32px] bg-[#102219] text-white flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 sm:gap-7 shadow-apple border border-white/[0.08]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-28 -right-20 w-80 h-80 rounded-full bg-sand-400/15 blur-3xl"
            />
            <div className="max-w-xl relative z-10">
              <div className="flex items-center space-x-2 text-sand-300 text-xs font-semibold uppercase tracking-[0.14em] mb-2 sm:mb-2.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Rental Trust Infrastructure</span>
              </div>
              <h3 className="font-serif text-xl sm:text-[1.75rem] font-semibold text-white mb-2 sm:mb-2.5 leading-snug tracking-[-0.02em]">
                Auditable Tenancy Agreements & Move-in Condition Logs
              </h3>
              <p className="text-sm text-ivory-200/85 leading-relaxed font-sans">
                Protect your deposit and stay. Access mutual digital leases, rent payment ledgers, room-by-room condition logs, verified two-sided reviews, and community dispute resolution.
              </p>
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full lg:w-auto shrink-0">
              <button
                type="button"
                onClick={() => setIsCalculatorOpen(true)}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3 bg-white/[0.08] hover:bg-white/[0.14] text-ivory-50 border border-white/[0.12] rounded-full font-medium text-xs sm:text-sm press-scale transition-[background-color,transform] duration-200"
              >
                <Calculator className="w-4 h-4 text-sand-300" />
                <span>Rent Split Calculator</span>
              </button>

              <button
                type="button"
                onClick={() => setIsRentalTrustOpen(true)}
                className="group min-h-[46px] inline-flex items-center justify-center gap-2.5 pl-5 pr-2.5 py-2.5 bg-sand-300 hover:bg-sand-200 text-forest-950 rounded-full font-semibold text-sm shadow-sm press-scale transition-all"
              >
                <span>Open Rental Trust Portal</span>
                <span className="w-8 h-8 rounded-full bg-forest-950/10 flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
                  <ChevronRight className="w-4 h-4 text-forest-950" />
                </span>
              </button>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
};
