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
    <section id="our-founders" className="py-16 sm:py-24 bg-[#FAF8F5] border-t border-charcoal-900/[0.06] scroll-mt-20">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <ScrollReveal>
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700 block">
              Leadership
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-charcoal-900 mt-2.5 tracking-[-0.025em]">
              Our Founders
            </h2>
            <p className="text-sm text-charcoal-600 mt-3 leading-relaxed font-sans">
              Built by people who experienced the friction of finding safe, affordable, and dignified shared living in India&apos;s cities.
            </p>
          </div>
        </ScrollReveal>

        {/* Founders Cards Grid (Single crisp Apple gallery container, zero fake stock portraits) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
          {FOUNDERS.map((founder, idx) => (
            <ScrollReveal key={founder.name} delay={idx * 0.07}>
              <div className="h-full bg-white rounded-[28px] p-7 sm:p-9 border border-charcoal-900/[0.06] shadow-soft hover:shadow-apple transition-shadow duration-300 flex flex-col justify-between">
                <div>
                  {/* Monogram & Title Header */}
                  <div className="flex items-center space-x-4 mb-5">
                    <div className="w-13 h-13 rounded-2xl bg-forest-800 text-sand-300 font-serif text-lg font-semibold flex items-center justify-center flex-shrink-0 px-3.5 py-2.5 shadow-2xs">
                      {founder.initials}
                    </div>
                    <div>
                      <h3 className="font-serif text-xl font-semibold text-charcoal-900 leading-snug tracking-[-0.015em]">
                        {founder.name}
                      </h3>
                      <p className="text-xs font-semibold text-forest-700 mt-0.5">
                        {founder.role}
                      </p>
                    </div>
                  </div>

                  {/* Specialities tag */}
                  <div className="mb-3.5">
                    <span className="text-[11px] font-medium text-charcoal-700 bg-ivory-200/80 px-3 py-1 rounded-full inline-block">
                      {founder.specialities}
                    </span>
                  </div>

                  {/* Scannable Short Bio */}
                  <p className="text-charcoal-600 text-sm leading-relaxed">
                    {founder.bio}
                  </p>
                </div>

                {/* Minimal Bottom Anchor */}
                <div className="mt-7 pt-4 border-t border-charcoal-900/[0.07] flex items-center justify-between text-[11px] font-medium text-charcoal-500">
                  <span>Aashvo Founding Team</span>
                  <span>Pan-India Affordable Living</span>
                </div>
              </div>
            </ScrollReveal>
          ))}
        </div>

        {/* Shared Mission Statement Card */}
        <ScrollReveal delay={0.1}>
          <div className="mt-8 sm:mt-10 relative overflow-hidden bg-[#102219] text-ivory-100 rounded-[32px] p-7 sm:p-10 border border-white/[0.08] text-center shadow-apple">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full bg-sand-400/12 blur-3xl"
            />
            <div className="relative z-10 flex items-center justify-center space-x-2 text-sand-300 text-[11px] font-semibold uppercase tracking-[0.14em] mb-2.5">
              <Target className="w-3.5 h-3.5" />
              <span>Our Shared Mission</span>
            </div>
            <p className="relative z-10 font-serif text-lg sm:text-xl text-white font-medium max-w-2xl mx-auto leading-relaxed">
              Making urban shared living affordable, communal, and transparent for students and working professionals across India.
            </p>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
};
