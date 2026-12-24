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
import { Magnetic, Parallax, Reveal, Stagger, StaggerItem, TextReveal } from '../motion';

const TRUST_POINTS = ['Digital leases', 'Rent ledgers', 'Condition logs', 'Two-sided reviews'];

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
    <section className="py-20 sm:py-28 lg:py-32 bg-canvas border-t border-charcoal-900/10">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid lg:grid-cols-12 gap-x-10 gap-y-5 items-end mb-10 sm:mb-14">
          <div className="lg:col-span-7">
            <Reveal y={12} duration={0.6}>
              <span className="eyebrow">Trust & Transparency</span>
            </Reveal>
            <TextReveal
              as="h2"
              text={['No broker markups.', 'No phantom listings.']}
              lineClassNames={['', 'italic text-forest-700']}
              className="font-serif text-title font-semibold text-ink mt-4 text-balance"
            />
          </div>
          <Reveal delay={0.15} className="lg:col-span-5">
            <p className="text-lead text-charcoal-500 max-w-xl">
              Every listing on Aashvo includes itemized costs, confirmed availability, and direct
              contact options.
            </p>
          </Reveal>
        </div>

        <Stagger gap={0.12} className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {pillars.map((item, idx) => {
            const Icon = item.icon;
            return (
              <StaggerItem key={item.title} y={32} className="h-full">
                <div className="group h-full p-6 sm:p-8 rounded-3xl bg-surface border border-charcoal-900/[0.08] shadow-soft hover:shadow-lift hover:-translate-y-1 transition-[transform,box-shadow] duration-500 ease-apple flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-5 sm:mb-7">
                      <div className="w-12 h-12 shrink-0 rounded-2xl bg-forest-800 text-sand-300 flex items-center justify-center transition-transform duration-500 ease-apple group-hover:scale-105 group-hover:-rotate-3">
                        <Icon className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
                      </div>
                      <span
                        aria-hidden="true"
                        className="font-serif italic text-2xl text-charcoal-900/20 tabular-nums"
                      >
                        {`0${idx + 1}`}
                      </span>
                    </div>
                    <h3 className="font-serif text-xl sm:text-2xl font-semibold text-ink mb-3">
                      {item.title}
                    </h3>
                    <p className="text-base text-charcoal-500 leading-relaxed mb-4 sm:mb-6">
                      {item.body}
                    </p>
                  </div>
                  <div className="pt-5 border-t border-charcoal-900/10">
                    <span className="inline-flex items-center gap-2 rounded-full bg-forest-800/[0.06] px-3 py-1.5 text-footnote font-semibold text-forest-900">
                      <CheckCircle2
                        className="w-4 h-4 text-forest-700 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{item.badge}</span>
                    </span>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </Stagger>

        {/* Full-width Rental Trust & Rent Split Portal Banner */}
        <Reveal y={40} duration={0.9}>
          <div className="on-dark mt-6 sm:mt-8 relative isolate overflow-hidden rounded-[2rem] bg-forest-800 bg-scene-light text-ivory-50 shadow-apple px-6 py-10 sm:px-12 sm:py-16 lg:px-16 lg:py-20 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <Parallax
              speed={0.9}
              range={160}
              className="pointer-events-none absolute -z-10 -top-40 -right-24 w-96 h-96"
            >
              <div
                aria-hidden="true"
                className="w-full h-full rounded-full bg-sand-400/25 blur-3xl"
              />
            </Parallax>
            <Parallax
              speed={-0.6}
              range={120}
              className="pointer-events-none absolute -z-10 -bottom-48 -left-24 w-96 h-96"
            >
              <div
                aria-hidden="true"
                className="w-full h-full rounded-full bg-forest-400/30 blur-3xl"
              />
            </Parallax>
            <div className="lg:col-span-7">
              <div className="flex items-center gap-2 text-sand-300 text-caption font-semibold uppercase tracking-[0.14em] mb-4">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Rental Trust Infrastructure</span>
              </div>
              <TextReveal
                as="h3"
                by="word"
                text="Auditable Tenancy Agreements & Move-in Condition Logs"
                className="font-serif text-title-sm font-semibold text-ivory-50 mb-4 text-balance"
              />
              <p className="text-base sm:text-lg text-ivory-200 leading-relaxed max-w-xl">
                Protect your deposit and stay. Access mutual digital leases, rent payment ledgers,
                room-by-room condition logs, verified two-sided reviews, and community dispute
                resolution.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Magnetic className="w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setIsRentalTrustOpen(true)}
                    className="group w-full min-h-[52px] inline-flex items-center justify-center gap-2 pl-6 pr-2 bg-sand-300 hover:bg-sand-200 text-forest-950 rounded-full font-semibold text-sm press-scale transition-[background-color,transform] duration-200 ease-apple"
                  >
                    <span>Open Rental Trust Portal</span>
                    <span className="w-9 h-9 rounded-full bg-forest-950/10 flex items-center justify-center transition-transform duration-300 ease-apple group-hover:translate-x-0.5">
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </button>
                </Magnetic>
                <button
                  type="button"
                  onClick={() => setIsCalculatorOpen(true)}
                  className="min-h-[52px] inline-flex items-center justify-center gap-2 px-6 bg-white/10 hover:bg-white/15 text-ivory-50 border border-white/15 rounded-full font-medium text-sm press-scale transition-[background-color,transform] duration-200 ease-apple"
                >
                  <Calculator className="w-4 h-4 text-sand-300" aria-hidden="true" />
                  <span>Rent Split Calculator</span>
                </button>
              </div>
            </div>
            <Stagger
              gap={0.1}
              delay={0.25}
              className="lg:col-span-5 rounded-3xl border border-white/10 bg-white/[0.04] p-2"
            >
              {TRUST_POINTS.map((point, idx) => (
                <StaggerItem
                  key={point}
                  y={16}
                  className="border-b border-white/10 last:border-b-0"
                >
                  <div className="flex items-center gap-4 px-4 py-4">
                    <span
                      aria-hidden="true"
                      className="font-serif italic text-sm text-sand-300 tabular-nums w-6"
                    >
                      {`0${idx + 1}`}
                    </span>
                    <span className="font-serif text-lg sm:text-xl text-ivory-50">{point}</span>
                    <CheckCircle2 className="w-5 h-5 text-sand-300 ml-auto" aria-hidden="true" />
                  </div>
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
