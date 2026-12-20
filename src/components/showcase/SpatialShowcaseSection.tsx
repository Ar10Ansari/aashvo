import React, { lazy, Suspense, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Users,
  UtensilsCrossed,
  Building2,
  ArrowRight,
  Compass,
  Sparkles,
  Calculator,
  Rotate3d,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { APPLE_EASE, ScrollReveal } from '../motion/MotionPrimitives';
import type { CameraPreset, LivingSpaceMode } from './SpatialLivingCanvas3D';

const SpatialLivingCanvas3D = lazy(() => import('./SpatialLivingCanvas3D'));

interface ModeMetadata {
  id: LivingSpaceMode;
  label: string;
  eyebrow: string;
  title: string;
  description: string;
  highlights: { label: string; value: string }[];
  actionLabel: string;
  icon: React.FC<{ className?: string }>;
}

const LIVING_MODES: ModeMetadata[] = [
  {
    id: 'flatmates',
    label: 'Co-Living Suite',
    eyebrow: 'Matched by lifestyle & schedule',
    title: 'Shared 2BHK & 3BHK Suites Built Around Compatibility',
    description:
      'Dual sunlit suites connected by a serene shared lounge. Compare food habits, sleep routines, cleanliness expectations, and split monthly utilities transparently.',
    highlights: [
      { label: 'Brokerage', value: '₹0 Direct' },
      { label: 'Match Axis', value: '5 Dimensions' },
      { label: 'Utilities', value: 'Auto-Split' },
    ],
    actionLabel: 'Browse Flatmates',
    icon: Users,
  },
  {
    id: 'family_stays',
    label: 'Family Stays',
    eyebrow: 'Resident homeowner hospitality',
    title: 'Warm Private Rooms Inside Verified Family Homes',
    description:
      'Only full-time resident families host under this wing. Every meal preference — included or optional home-cooked tiffins — is itemized upfront with zero hidden surcharge.',
    highlights: [
      { label: 'Hosting', value: 'Resident Family' },
      { label: 'Meal Plans', value: 'Upfront Clear' },
      { label: 'Extra Fees', value: '₹0 Markup' },
    ],
    actionLabel: 'Explore Family Stays',
    icon: UtensilsCrossed,
  },
  {
    id: 'entire_flats',
    label: 'Entire Flats',
    eyebrow: 'Privacy-masked direct leases',
    title: 'Independent Studios & Apartments With Audited Costs',
    description:
      'Full independence without broker markups. Inspect itemized move-in deposits, digital tenancy logs, and verified floor availability before ever visiting in person.',
    highlights: [
      { label: 'Agreement', value: 'Digital Ledger' },
      { label: 'Move-In Log', value: 'Audited' },
      { label: 'Privacy', value: 'Masked Pre-Visit' },
    ],
    actionLabel: 'View Entire Flats',
    icon: Building2,
  },
];

const PavilionFallbackVisual: React.FC<{ mode: LivingSpaceMode }> = ({ mode }) => (
  <div className="w-full h-full min-h-[300px] sm:min-h-[380px] lg:min-h-[440px] flex flex-col items-center justify-center p-8 text-center">
    <div className="w-14 h-14 rounded-2xl bg-forest-800/8 text-forest-800 flex items-center justify-center mb-4">
      <Compass className="w-7 h-7" />
    </div>
    <p className="font-serif text-xl font-semibold text-charcoal-900">
      {mode === 'flatmates'
        ? 'Curated Co-Living Architecture'
        : mode === 'family_stays'
        ? 'Warm Resident Family Wing'
        : 'Independent Residence Pavilion'}
    </p>
    <p className="text-xs text-charcoal-600 mt-1.5 max-w-xs leading-relaxed">
      Interactive architectural preview ready — switch spaces below to inspect specifications.
    </p>
  </div>
);

export const SpatialShowcaseSection: React.FC = () => {
  const { setActiveTab, setIsCalculatorOpen, openConnectModal } = useApp();
  const [livingMode, setLivingMode] = useState<LivingSpaceMode>('flatmates');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometric');
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  const currentMeta = LIVING_MODES.find((m) => m.id === livingMode) || LIVING_MODES[0];

  const handlePrimaryExplore = () => {
    setActiveTab(livingMode);
    const target = document.getElementById('discovery-section');
    if (target) target.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section
      aria-label="Interactive 3D living architecture showcase"
      className="py-14 sm:py-20 lg:py-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
    >
      <ScrollReveal>
        <div className="bg-[#FAF8F5] rounded-[32px] border border-charcoal-900/[0.06] shadow-apple overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left: Expansive 3D Gallery Stage — Zero overlapping corner badge clutter */}
            <div className="lg:col-span-7 relative bg-[radial-gradient(circle_at_50%_42%,#FFFFFF_0%,#F1EDE4_68%,#E8E2D4_100%)] min-h-[320px] sm:min-h-[400px] lg:min-h-[500px] flex flex-col justify-between overflow-hidden lg:border-r border-charcoal-900/[0.06]">
              {/* Subtle Radial Spotlight Rim */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.65)_0%,transparent_60%)]"
              />

              {/* WebGL / Fallback Stage */}
              <div className="relative z-10 flex-1 w-full h-full">
                {webglUnavailable ? (
                  <PavilionFallbackVisual mode={livingMode} />
                ) : (
                  <Suspense fallback={<PavilionFallbackVisual mode={livingMode} />}>
                    <SpatialLivingCanvas3D
                      mode={livingMode}
                      preset={cameraPreset}
                      onWebGLUnavailable={() => setWebglUnavailable(true)}
                    />
                  </Suspense>
                )}
              </div>

              {/* Single Centered Apple Frosted Camera Control Pill */}
              <div className="relative z-20 px-4 pb-5 pt-1 flex flex-wrap items-center justify-center gap-3 pointer-events-none">
                <div className="pointer-events-auto inline-flex items-center p-1 bg-white/80 backdrop-blur-2xl rounded-full border border-white/80 shadow-dock">
                  {(
                    [
                      { id: 'isometric', label: '3D Orbit' },
                      { id: 'front', label: 'Facade' },
                      { id: 'aerial', label: 'Aerial' },
                    ] as { id: CameraPreset; label: string }[]
                  ).map((cam) => {
                    const activeCam = cameraPreset === cam.id;
                    return (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setCameraPreset(cam.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-200 whitespace-nowrap ${
                          activeCam
                            ? 'bg-forest-800 text-ivory-50 shadow-2xs'
                            : 'text-charcoal-700 hover:text-charcoal-900'
                        }`}
                      >
                        {cam.label}
                      </button>
                    );
                  })}
                </div>

                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-charcoal-600/90 bg-white/60 backdrop-blur-md px-3 py-1.5 rounded-full">
                  <Rotate3d className="w-3.5 h-3.5 text-forest-700" />
                  <span>Drag to orbit</span>
                </span>
              </div>
            </div>

            {/* Right: Restrained Editorial Narrative & Apple Keynote Spec Strip */}
            <div className="lg:col-span-5 bg-white p-6 sm:p-9 lg:p-11 flex flex-col justify-between">
              <div>
                {/* Minimal Editorial Kicker */}
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700 mb-4">
                  <span className="w-1.5 h-1.5 rounded-full bg-forest-600" aria-hidden="true" />
                  <span>Interactive 3D Pavilion</span>
                </div>

                {/* Apple Segmented Living Mode Switcher — crisp single track across phones & desktops */}
                <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto p-1 bg-ivory-200/80 rounded-full mb-7 gap-0.5 sm:gap-1">
                  {LIVING_MODES.map((m) => {
                    const Icon = m.icon;
                    const active = livingMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setLivingMode(m.id)}
                        className={`relative min-h-[40px] px-2 sm:px-3.5 py-2 rounded-full text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors duration-200 z-10 whitespace-nowrap press-scale ${
                          active ? 'text-ivory-50' : 'text-charcoal-700 hover:text-charcoal-900'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="spatialModePill"
                            transition={
                              shouldReduceMotion
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 400, damping: 34 }
                            }
                            className="absolute inset-0 rounded-full bg-forest-800 -z-10 shadow-xs"
                          />
                        )}
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 hidden sm:inline ${
                            active ? 'text-sand-300' : 'text-forest-700'
                          }`}
                        />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Mode Narrative */}
                <motion.div
                  key={currentMeta.id}
                  initial={shouldReduceMotion ? undefined : { opacity: 0.4, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: APPLE_EASE }}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-charcoal-500 mb-2">
                    {currentMeta.eyebrow}
                  </p>

                  <h2 className="font-serif text-2xl sm:text-[1.75rem] font-semibold text-charcoal-900 leading-[1.18] tracking-[-0.02em] mb-3.5">
                    {currentMeta.title}
                  </h2>

                  <p className="text-sm text-charcoal-600 leading-relaxed font-sans mb-7">
                    {currentMeta.description}
                  </p>
                </motion.div>

                {/* Crisp Hairline Keynote Specs Strip (Replaces heavy 3-card border boxes) */}
                <div className="grid grid-cols-3 divide-x divide-charcoal-900/[0.08] py-4 border-y border-charcoal-900/[0.08] mb-8">
                  {currentMeta.highlights.map((item, i) => (
                    <div
                      key={item.label}
                      className={`${i === 0 ? 'pr-3' : i === 1 ? 'px-3' : 'pl-3'} min-w-0`}
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-charcoal-500 block truncate">
                        {item.label}
                      </span>
                      <span className="text-xs sm:text-[13px] font-semibold text-charcoal-900 mt-1 block truncate">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Authoritative Primary CTA + Clean Ghost Utility Links */}
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handlePrimaryExplore}
                  className="w-full min-h-[48px] bg-forest-800 hover:bg-forest-900 text-ivory-50 font-medium px-6 py-3 rounded-full shadow-sm transition-[background-color,transform] duration-200 flex items-center justify-between press-scale group"
                >
                  <span className="text-sm">{currentMeta.actionLabel}</span>
                  <span className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center group-hover:translate-x-0.5 transition-transform duration-200">
                    <ArrowRight className="w-4 h-4 text-sand-300" />
                  </span>
                </button>

                <div className="flex items-center justify-center gap-6 pt-1 text-xs font-medium text-charcoal-700">
                  <button
                    type="button"
                    onClick={() => openConnectModal('discover')}
                    className="min-h-[40px] inline-flex items-center gap-1.5 hover:text-forest-900 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-forest-700" />
                    <span>Match Deck</span>
                  </button>
                  <span className="h-3.5 w-px bg-charcoal-900/15" aria-hidden="true" />
                  <button
                    type="button"
                    onClick={() => setIsCalculatorOpen(true)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 hover:text-forest-900 transition-colors"
                  >
                    <Calculator className="w-3.5 h-3.5 text-forest-700" />
                    <span>Split Calculator</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
};
