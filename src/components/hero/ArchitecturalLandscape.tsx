import React from 'react';
import { motion, useMotionValue, useScroll, useSpring, useTransform, useReducedMotion } from 'framer-motion';

export const ArchitecturalLandscape: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const { scrollY } = useScroll();

  // Multi-layer GPU scroll parallax
  const bgHillY = useTransform(scrollY, [0, 500], [0, -16]);
  const midHillY = useTransform(scrollY, [0, 500], [0, -9]);
  const villaY = useTransform(scrollY, [0, 500], [0, -20]);
  const glowScale = useTransform(scrollY, [0, 500], [1, 1.08]);

  // Tactile 3D pointer tilt on pointer-fine desktop/laptop
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const tiltRotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [1.8, -1.8]), {
    stiffness: 110,
    damping: 22,
  });
  const tiltRotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-2.5, 2.5]), {
    stiffness: 110,
    damping: 22,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shouldReduceMotion || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <div
      id="architectural-landscape"
      data-testid="hero-art"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="w-full relative overflow-hidden select-none hero-perspective-stage mt-2 sm:mt-3"
    >
      {/* Seamless warm atmospheric fade into ivory hero canvas */}
      <div className="absolute inset-x-0 top-0 h-10 sm:h-14 bg-gradient-to-b from-[#F5F3ED] via-[#F5F3ED]/65 to-transparent z-20 pointer-events-none" />

      <motion.div
        style={
          shouldReduceMotion
            ? undefined
            : {
                rotateX: tiltRotateX,
                rotateY: tiltRotateY,
                transformStyle: 'preserve-3d',
              }
        }
        className="w-full"
      >
        <svg
          viewBox="0 0 1440 270"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-[146px] sm:h-[195px] md:h-[210px] lg:h-[205px] xl:h-[250px] block object-cover object-bottom"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="skyHorizonGrad" x1="720" y1="0" x2="720" y2="270" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F5F3ED" stopOpacity="0" />
              <stop offset="58%" stopColor="#EBE6DA" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#D7E3DC" stopOpacity="0.65" />
            </linearGradient>

            {/* Diffused atmospheric dawn glow (zero harsh vector circle outlines) */}
            <radialGradient id="ambientSunBloom" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F3DCBA" stopOpacity="0.85" />
              <stop offset="38%" stopColor="#DFBF91" stopOpacity="0.42" />
              <stop offset="72%" stopColor="#D9B98C" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#D9B98C" stopOpacity="0" />
            </radialGradient>

            <linearGradient id="interiorAtriumGlow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFBF0" stopOpacity="0.96" />
              <stop offset="65%" stopColor="#F9DFB2" stopOpacity="0.84" />
              <stop offset="100%" stopColor="#E4B97B" stopOpacity="0.72" />
            </linearGradient>

            <linearGradient id="timberSoffit" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#8E673D" />
              <stop offset="50%" stopColor="#B88E5E" />
              <stop offset="100%" stopColor="#8E673D" />
            </linearGradient>

            <linearGradient id="travertineStone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F3EFE6" />
              <stop offset="100%" stopColor="#DFD5C3" />
            </linearGradient>

            <linearGradient id="pavilionObsidian" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1B3629" />
              <stop offset="100%" stopColor="#0E2017" />
            </linearGradient>

            <linearGradient id="waterReflectBasin" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#173226" />
              <stop offset="45%" stopColor="#234737" />
              <stop offset="100%" stopColor="#11241B" />
            </linearGradient>

            <linearGradient id="waterShimmer" x1="720" y1="184" x2="720" y2="270" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F6DDB5" stopOpacity="0.34" />
              <stop offset="55%" stopColor="#D9B98C" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#D9B98C" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Warm Atmospheric Gradient */}
          <rect width="1440" height="270" fill="url(#skyHorizonGrad)" />

          {/* Soft Golden Horizon Halo */}
          <motion.g style={shouldReduceMotion ? undefined : { scale: glowScale, transformOrigin: '720px 128px' }}>
            <circle cx="720" cy="128" r="190" fill="url(#ambientSunBloom)" className="animate-sun-pulse" />
          </motion.g>

          {/* Far Mountain Ridge */}
          <motion.g style={shouldReduceMotion ? undefined : { y: bgHillY }}>
            <path
              d="M0 176C260 144 460 184 720 150C980 116 1240 168 1440 144V270H0V176Z"
              fill="#3B5B4C"
              fillOpacity="0.18"
            />
          </motion.g>

          {/* Mid-Ground Ridge */}
          <motion.g style={shouldReduceMotion ? undefined : { y: midHillY }}>
            <path
              d="M0 198C330 166 610 206 910 170C1170 139 1350 180 1440 188V270H0V198Z"
              fill="#244737"
              fillOpacity="0.38"
            />
          </motion.g>

          {/* Main Architectural Focal Layer */}
          <motion.g style={shouldReduceMotion ? undefined : { y: villaY }}>
            {/* Sculpted Organic Coastal Cypress & Olive Trees Left */}
            <g id="botanicals-left" opacity="0.92">
              <path d="M350 186 C332 186 324 162 332 140 C338 124 352 118 358 130 C366 116 382 126 382 148 C382 172 370 186 350 186 Z" fill="#1F3E2F" />
              <rect x="352" y="176" width="3" height="26" rx="1.5" fill="#14291F" />
              <path d="M408 192 C394 192 388 176 394 160 C399 148 412 146 418 158 C426 150 436 160 434 176 C432 188 420 192 408 192 Z" fill="#2B503E" />
              <rect x="410" y="182" width="2.5" height="20" rx="1.25" fill="#14291F" />
              <path d="M245 190 C235 190 230 172 238 156 C244 144 256 146 260 158 C268 152 276 164 274 178 C272 188 260 190 245 190 Z" fill="#3B5B4C" opacity="0.65" />
            </g>

            {/* Sculpted Organic Trees Right */}
            <g id="botanicals-right" opacity="0.92">
              <path d="M1070 188 C1054 188 1046 166 1054 146 C1060 130 1074 128 1080 140 C1088 128 1102 138 1100 158 C1098 178 1086 188 1070 188 Z" fill="#1F3E2F" />
              <rect x="1072" y="178" width="3" height="24" rx="1.5" fill="#14291F" />
              <path d="M1018 194 C1006 194 1001 180 1007 166 C1012 156 1023 156 1028 166 C1035 160 1043 170 1040 182 C1038 192 1028 194 1018 194 Z" fill="#2B503E" />
              <rect x="1020" y="184" width="2.5" height="18" rx="1.25" fill="#14291F" />
              <path d="M1195 190 C1185 190 1180 172 1188 156 C1194 144 1206 146 1210 158 C1218 152 1226 164 1224 178 C1222 188 1210 190 1195 190 Z" fill="#3B5B4C" opacity="0.65" />
            </g>

            {/* Minimalist Architectural Pavilion Centerpiece */}
            <g id="modernist-pavilion">
              {/* Upper Mezzanine Suite */}
              <rect x="614" y="88" width="212" height="28" rx="2" fill="url(#pavilionObsidian)" />
              {/* Mezzanine Glazing & Vertical Privacy Fins */}
              <rect x="626" y="94" width="132" height="17" rx="1" fill="url(#interiorAtriumGlow)" />
              <line x1="670" y1="94" x2="670" y2="111" stroke="#182F24" strokeWidth="1.2" />
              <line x1="714" y1="94" x2="714" y2="111" stroke="#182F24" strokeWidth="1.2" />
              {/* Cedar Brise-Soleil Louvers on right upper side */}
              <g stroke="#B88E5E" strokeWidth="1.5" opacity="0.85">
                <line x1="768" y1="93" x2="768" y2="112" />
                <line x1="776" y1="93" x2="776" y2="112" />
                <line x1="784" y1="93" x2="784" y2="112" />
                <line x1="792" y1="93" x2="792" y2="112" />
                <line x1="800" y1="93" x2="800" y2="112" />
                <line x1="808" y1="93" x2="808" y2="112" />
              </g>
              {/* Razor Cantilevered Upper Roof + Warm Oak Soffit */}
              <rect x="598" y="82" width="244" height="5" rx="2" fill="#0F2018" />
              <rect x="602" y="87" width="236" height="2.5" rx="1" fill="url(#timberSoffit)" />

              {/* Main Lower Floor Dark Structural Box */}
              <rect x="556" y="116" width="328" height="50" rx="2" fill="url(#pavilionObsidian)" />

              {/* Main Cantilevered Horizontal Roof + Oak Soffit + Specular Edge */}
              <rect x="530" y="110" width="380" height="6.5" rx="2" fill="#0B1912" />
              <rect x="534" y="110" width="372" height="1" rx="0.5" fill="#E8D2AF" fillOpacity="0.45" />
              <rect x="536" y="116.5" width="368" height="2.5" rx="1" fill="url(#timberSoffit)" />

              {/* Floor-to-Ceiling Panoramic Curtain Glass Windows */}
              <rect x="572" y="122" width="120" height="40" rx="1.5" fill="url(#interiorAtriumGlow)" />
              <rect x="748" y="122" width="120" height="40" rx="1.5" fill="url(#interiorAtriumGlow)" />
              {/* Center Transparent Entry Atrium with Warm Bronze Frame */}
              <rect x="702" y="122" width="36" height="40" rx="1.5" fill="#FFF7E2" fillOpacity="0.72" stroke="#C7A26F" strokeWidth="1" />
              <line x1="720" y1="122" x2="720" y2="162" stroke="#183024" strokeWidth="1" />
              {/* Crisp Anodized Mullions */}
              <line x1="612" y1="122" x2="612" y2="162" stroke="#183024" strokeWidth="1.2" />
              <line x1="652" y1="122" x2="652" y2="162" stroke="#183024" strokeWidth="1.2" />
              <line x1="788" y1="122" x2="788" y2="162" stroke="#183024" strokeWidth="1.2" />
              <line x1="828" y1="122" x2="828" y2="162" stroke="#183024" strokeWidth="1.2" />

              {/* Travertine Limestone Plinth Terrace */}
              <rect x="518" y="166" width="404" height="10" rx="2" fill="url(#travertineStone)" />
              <rect x="536" y="176" width="368" height="6" rx="1.5" fill="#C9BCAA" />
            </g>
          </motion.g>

          {/* Calm Dark Infinity Reflection Court & Ground Horizon */}
          <path
            d="M0 218C320 202 620 226 940 208C1180 194 1360 212 1440 216V270H0V218Z"
            fill="url(#waterReflectBasin)"
          />

          {/* Soft Warm Interior Reflection Shimmer on Water Basin */}
          <ellipse cx="720" cy="212" rx="190" ry="26" fill="url(#waterShimmer)" />
        </svg>
      </motion.div>
    </div>
  );
};
