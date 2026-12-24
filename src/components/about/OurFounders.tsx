import React from 'react';
import { Reveal, Stagger, StaggerItem, TextReveal } from '../motion';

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

const MISSION =
  'Making urban shared living affordable, communal, and transparent for students and working professionals across India.';

export const OurFounders: React.FC = () => {
  return (
    <section
      id="our-founders"
      className="py-20 sm:py-28 lg:py-32 bg-ivory-100 border-t border-charcoal-900/10 scroll-mt-16"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Section Header: eyebrow + title on the left, lead on the right */}
        <div className="grid lg:grid-cols-12 gap-x-10 gap-y-5 items-end mb-10 sm:mb-14">
          <div className="lg:col-span-6">
            <Reveal y={12} duration={0.6}>
              <span className="eyebrow">Leadership</span>
            </Reveal>
            <TextReveal
              as="h2"
              text="Our Founders"
              className="font-serif text-title font-semibold text-ink mt-4"
            />
          </div>
          <Reveal delay={0.15} className="lg:col-span-6">
            <p className="text-lead text-charcoal-500 max-w-xl lg:ml-auto">
              Built by people who experienced the friction of finding safe, affordable, and
              dignified shared living in India&apos;s cities.
            </p>
          </Reveal>
        </div>

        {/* Founders Cards Grid (Single crisp Apple gallery container, zero fake stock portraits) */}
        <Stagger gap={0.14} className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {FOUNDERS.map((founder) => (
            <StaggerItem key={founder.name} y={32} className="h-full">
              <div className="group relative overflow-hidden h-full bg-surface rounded-3xl p-6 sm:p-10 border border-charcoal-900/[0.08] shadow-soft hover:shadow-lift hover:-translate-y-1 transition-[transform,box-shadow] duration-500 ease-apple flex flex-col justify-between">
                {/* Oversized monogram as a quiet watermark; the real one sits in the header */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute -top-3 right-5 sm:right-8 font-serif italic font-semibold text-[8rem] sm:text-[10rem] leading-none text-forest-800/[0.06] transition-transform duration-700 ease-apple group-hover:-translate-y-1"
                >
                  {founder.initials.charAt(0)}
                </span>
                <div className="relative">
                  {/* Monogram & Title Header */}
                  <div className="flex items-center gap-4 sm:gap-5 mb-6">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-forest-800 text-sand-300 font-serif text-lg sm:text-xl font-semibold flex items-center justify-center shrink-0 shadow-card">
                      {founder.initials}
                    </div>
                    <div>
                      <h3 className="font-serif text-xl sm:text-2xl font-semibold text-ink leading-snug">
                        {founder.name}
                      </h3>
                      <p className="text-sm font-semibold text-forest-700 mt-1">{founder.role}</p>
                    </div>
                  </div>

                  {/* Specialities tag */}
                  <div className="mb-4">
                    <span className="text-sm font-medium text-charcoal-700 bg-ivory-200 px-3 py-1 rounded-full inline-block">
                      {founder.specialities}
                    </span>
                  </div>

                  {/* Scannable Short Bio */}
                  <p className="text-charcoal-500 text-base sm:text-lg leading-relaxed">
                    {founder.bio}
                  </p>
                </div>

                {/* Minimal Bottom Anchor */}
                <div className="relative mt-8 pt-5 border-t border-charcoal-900/10 hidden sm:flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-footnote font-medium text-charcoal-500">
                  <span>Aashvo Founding Team</span>
                  <span>Pan-India Affordable Living</span>
                </div>
              </div>
            </StaggerItem>
          ))}
        </Stagger>

        {/* Shared mission: plain serif type on the section itself, no card */}
        <div className="max-w-4xl mx-auto text-center pt-20 sm:pt-28 lg:pt-32 pb-2 sm:pb-4">
          <Reveal y={12} duration={0.6}>
            <span className="eyebrow">Our Shared Mission</span>
          </Reveal>
          <TextReveal
            as="p"
            by="word"
            stagger={0.045}
            text={MISSION}
            className="font-serif text-title text-ink font-medium mt-5 sm:mt-6 text-balance"
          />
        </div>
      </div>
    </section>
  );
};
