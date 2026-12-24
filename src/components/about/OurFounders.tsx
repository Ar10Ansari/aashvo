import React from 'react';
import { Target } from 'lucide-react';
import { ScrollReveal } from '../motion/MotionPrimitives';

interface Founder {
  name: string;
  role: string;
  initials: string;
  specialities: string;
  bio: string;
}

const FOUNDERS: Founder[] = [
  {
    name: 'Abdul Rehman Ansari',
    role: 'Co-founder & CTO',
    initials: 'AA',
    specialities: 'Technology, Product & Engineering',
    bio: "Leads Aashvo's technology, product direction, and engineering to make finding compatible flatmates and affordable accommodation simpler and more transparent.",
  },
  {
    name: 'Tushar Jaisawl',
    role: 'Co-founder & Head of Marketing',
    initials: 'TJ',
    specialities: 'Brand Strategy, Marketing & Growth',
    bio: "Leads Aashvo's brand positioning, marketing initiatives, and customer acquisition to help more students and professionals discover affordable shared living.",
  },
];

export const OurFounders: React.FC = () => {
  return (
    <section
      id="our-founders"
      className="py-16 sm:py-24 bg-ivory-100 border-t border-charcoal-900/10 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Section Header */}
        <ScrollReveal>
          <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-16">
            <span className="text-caption font-semibold uppercase tracking-[0.14em] text-forest-700 block">
              Leadership
            </span>
            <h2 className="font-serif text-title font-semibold text-ink mt-3">Our Founders</h2>
            <p className="text-base text-charcoal-500 mt-3 leading-relaxed">
              Built by people who experienced the friction of finding safe, affordable, and
              dignified shared living in India&apos;s cities.
            </p>
          </div>
        </ScrollReveal>

        {/* Founders Cards Grid (Single crisp Apple gallery container, zero fake stock portraits) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {FOUNDERS.map((founder, idx) => (
            <ScrollReveal key={founder.name} delay={idx * 0.07}>
              <div className="h-full bg-surface rounded-2xl p-6 sm:p-8 border border-charcoal-900/10 shadow-soft flex flex-col justify-between">
                <div>
                  {/* Monogram & Title Header */}
                  <div className="flex items-center gap-4 mb-5">
                    <div className="w-14 h-14 rounded-2xl bg-forest-800 text-sand-300 font-serif text-lg font-semibold flex items-center justify-center shrink-0">
                      {founder.initials}
                    </div>
                    <div>
                      <h3 className="font-serif text-xl font-semibold text-ink leading-snug">
                        {founder.name}
                      </h3>
                      <p className="text-sm font-semibold text-forest-700 mt-0.5">{founder.role}</p>
                    </div>
                  </div>

                  {/* Specialities tag */}
                  <div className="mb-4">
                    <span className="text-sm font-medium text-charcoal-700 bg-ivory-200 px-3 py-1 rounded-full inline-block">
                      {founder.specialities}
                    </span>
                  </div>

                  {/* Scannable Short Bio */}
                  <p className="text-charcoal-500 text-base leading-relaxed">{founder.bio}</p>
                </div>

                {/* Minimal Bottom Anchor */}
                <div className="mt-8 pt-4 border-t border-charcoal-900/10 hidden sm:flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-footnote font-medium text-charcoal-500">
                  <span>Aashvo Founding Team</span>
                  <span>Pan-India Affordable Living</span>
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>

        {/* Shared Mission Statement Card */}
        <ScrollReveal delay={0.1}>
          <div className="mt-8 sm:mt-12 relative overflow-hidden bg-forest-800 text-ivory-100 rounded-3xl p-6 sm:p-10 text-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-sand-400/10 blur-3xl"
            />
            <div className="relative z-10 flex items-center justify-center gap-2 text-sand-300 text-sm font-semibold mb-3">
              <Target className="w-4 h-4" aria-hidden="true" />
              <span>Our Shared Mission</span>
            </div>
            <p className="relative z-10 font-serif text-xl sm:text-2xl text-ivory-50 font-medium max-w-2xl mx-auto leading-snug">
              Making urban shared living affordable, communal, and transparent for students and
              working professionals across India.
            </p>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
};
