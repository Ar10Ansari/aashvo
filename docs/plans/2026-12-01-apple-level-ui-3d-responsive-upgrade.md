# AASHVO Apple-Level UI, 3D Living Showcase & Omnichannel Responsive Upgrade Plan

> **Governance:** Executed using installed Antigravity skills (`writing-plans`, `design-spatial`, `scroll-experience`, `3d-web-experience`, `emil-design-eng`, `design-spells`, `high-end-visual-design`, `design-taste-frontend`, `mobile-design`, `hig-foundations`, `hig-platforms`, `hig-patterns`, `fixing-motion-performance`, `react-component-performance`, `ui-a11y`, `ux-flow`, `ux-audit`, `ux-feedback`, `frontend-seo`, `browser-testing-with-devtools`, `verification-before-completion`).

**Goal:** Transform Aashvo into an Apple-tier editorial & interactive 3D shared-living platform with immediate above-the-fold hero art visibility across all screen sizes, buttery scroll choreography, interactive Three.js 3D spatial exploration, complete product workflows, zero WCAG contrast/touch-target/overflow defects, and full responsive parity across iPhone, Android, iPad Portrait, iPad Landscape, Laptop, and Desktop.

**Architecture:** Preserve Aashvo's editorial luxury palette (`#F5F3ED` Ivory, `#244737` Deep Forest, `#D9B98C` Warm Sand, `#292D2A` Charcoal) and typography (`Playfair Display` + `Plus Jakarta Sans`). Isolate GPU-accelerated Framer Motion transitions inside `<MotionConfig reducedMotion="user">` and defer the interactive Three.js WebGL 3D Living Pavilion to a code-split `React.lazy` chunk with `IntersectionObserver` pausing and automatic WebGL-free fallback so initial FCP/LCP remains rapid.

**Tech Stack:** React 18, TypeScript, Tailwind CSS v3, Framer Motion v11, Three.js (`three` + `@types/three`), Lucide React, Vite v6, Vitest + React Testing Library, Playwright.

---

## Baseline Visual & DOM Findings (Measured via Chromium + `layout-audit.js`)

| Viewport | `overflow_px` | `contrast_fails` | `tap_too_small` | Hero Art Above Fold (`landscapeVisiblePx`) |
| --- | ---: | ---: | ---: | ---: |
| Desktop `1440x900` | 0 | 10 | 33 | 170px (partially cut off) |
| Laptop `1280x720` | 0 | 10 | 33 | **0px (completely below fold)** |
| iPad Landscape `1024x768` | **130px** | 10 | 33 | 38px (barely visible) |
| iPad Portrait `768x1024` | 0 | 9 | 30 | 181px (navbar links missing at `md`) |
| iPhone 14 `390x844` | 0 | 8 | 27 | **0px (completely below fold)** |
| Mobile SE `375x667` | 0 | 8 | 27 | **0px (completely below fold)** |

**Critical Root Causes Identified:**
1. **Hero Art Below the Fold:** Excessive top padding (`pt-12 sm:pt-16 lg:pt-20`), `h-20` header height, stacked CTA rows, and tall margins pushed `ArchitecturalLandscape` to `y=730px` on laptop and `y=947px` on mobile.
2. **iPad Landscape Overflow (`130px`) & Header Wrapping:** Desktop navbar at `1024px` (`lg`) lacked compact sizing/wrapping and wrapped multi-word labels (`My / Activity`, `Sign / in`, `Get / started`) onto two lines while overflowing horizontally. iPad Portrait (`768px`) fell between `md:hidden` and `hidden lg:flex`, leaving no primary nav menu.
3. **Undefined Tailwind Token `text-forest-950`:** Caused white button text to inherit onto pale sand buttons (`TrustFeatures`, `DiscoverySection`) with 1.5:1–1.9:1 contrast failure.
4. **Incomplete Footer Links & Feature Discoverability:** `Privacy Policy` and `Terms of Service` were static spans; Rent Split Calculator lacked prominent public discovery; listing cost comparison required opening separate modals sequentially.

---

## Workstream Execution Matrix & Skill Assignment

### Task 1: Motion Infrastructure & CSS Foundations (`emil-design-eng`, `fixing-motion-performance`, `scroll-experience`)
- **Files:**
  - Create: `src/components/motion/MotionPrimitives.tsx`
  - Modify: `src/styles/index.css`, `tailwind.config.js`
- **Details:**
  - Add `forest-950: '#07110C'` and `sand-950` contrast tokens to `tailwind.config.js`.
  - Add Apple custom cubic-bezier CSS variables (`--ease-apple`, `--ease-spring-soft`), tabular numerals utility (`tabular-nums`), safe-area bottom insets, and GPU-compositor card elevation rules gated under `@media (hover: hover) and (pointer: fine)`.
  - Build `ScrollProgressBar` (lightweight GPU `scaleX` bar driven by `useScroll` + `useSpring`), `ScrollReveal` (`whileInView` once, GPU transform/opacity only, respects `useReducedMotion`), and `TiltSurface` (spring pointer depth on hover-capable viewports only).

### Task 2: Above-the-Fold Hero & Animated 3D Perspective Art (`design-spatial`, `design-spells`, `hig-foundations`)
- **Files:**
  - Modify: `src/components/hero/Hero.tsx`, `src/components/hero/ArchitecturalLandscape.tsx`
- **Details:**
  - Tighten Hero vertical rhythm so **Headline + Quick Actions + Double-Bezel Search Panel + Architectural Landscape Pavilion** are ALL cleanly visible above the fold on `1440x900`, `1280x720`, `1024x768`, `768x1024`, `390x844`, and `375x667`.
  - Add optional keyword search field inside the Hero search panel plus crisp `≥44px` hub pills.
  - Upgrade `ArchitecturalLandscape` into a multi-plane 3D perspective architectural illustration (`preserve-3d`, parallax depth planes driven by scroll/pointer, animated sunlit window glow, drifting atmospheric clouds, swaying cypress silhouette, and clean horizon fade).

### Task 3: Frosted Apple-Grade Navbar & Persistent Touch Bottom Bar (`mobile-design`, `hig-platforms`, `ui-a11y`)
- **Files:**
  - Modify: `src/components/layout/Navbar.tsx`, `src/components/ui/Toast.tsx`, `src/App.tsx`
  - Create: `src/components/layout/MobileBottomNav.tsx`
- **Details:**
  - Eliminate all header multi-line text wrapping (`whitespace-nowrap`) and eliminate the `130px` horizontal overflow at `1024px`.
  - Support iPad Portrait (`768px`) by showing compact drawer trigger `< xl` (`lg:hidden` -> `xl:flex` / responsive grouping so every breakpoint has complete nav access!).
  - Build persistent frosted glass `MobileBottomNav` for `< md` viewports (`Explore`, `Connect`, `+ List`, `Saved`, `Activity/Profile`) with `44x44px` minimum touch targets and iOS `env(safe-area-inset-bottom)`. Adjust `Toast` bottom offset on mobile to clear `MobileBottomNav`.

### Task 4: Lazy-Loaded Three.js WebGL 3D Living Pavilion Showcase (`3d-web-experience`, `react-component-performance`)
- **Files:**
  - Create: `src/components/showcase/SpatialShowcaseSection.tsx`, `src/components/showcase/SpatialLivingCanvas3D.tsx`
  - Modify: `src/App.tsx`, `vite.config.ts`
- **Details:**
  - Implement a dedicated Vite manual chunk for `three` and lazy-load `SpatialLivingCanvas3D` when scrolled near via `IntersectionObserver`.
  - Render an interactive 3D architectural diorama of Aashvo's 3 core living spaces (*Co-Living Flatmate Suite*, *Resident Family Homestay*, *Independent 1BHK Terrace Flat*) with interactive 3D hotspot inspection pins, smooth spherical pointer/touch drag orbit (never blocking vertical page scroll), preset camera angles, live WebGL cleanup on unmount, and crisp CSS 3D fallback when WebGL is unavailable or `prefers-reduced-motion` is active.

### Task 5: Trust, Discovery, Comparison Tray & Complete Features (`ux-flow`, `ux-feedback`, `design-taste-frontend`)
- **Files:**
  - Modify: `src/components/features/TrustFeatures.tsx`, `src/components/discovery/DiscoverySection.tsx`, `src/components/property/PropertyCard.tsx`, `src/components/flatmate/FlatmateCard.tsx`, `src/components/about/OurFounders.tsx`, `src/components/layout/Footer.tsx`
  - Create: `src/components/property/PropertyComparisonModal.tsx`, `src/components/legal/LegalInfoModal.tsx`
- **Details:**
  - Fix all WCAG AA contrast ratios (`charcoal-600`/`700` instead of `charcoal-400`, explicit `forest-950` dark ink on sand CTAs).
  - Add Apple `layoutId` spring pill indicator on Discovery tabs, accessible `44x44px` minimum hit targets on cards/pills, and interactive **Rent Split Calculator** direct entry button in Trust & Discovery.
  - Add Side-by-Side **Compare Listings** toggle (`max 3`) + sticky frosted comparison dock + full **Property Comparison Modal** (itemized move-in total, recurring monthly, deposit, brokerage, freshness, meals).
  - Implement **LegalInfoModal** for Privacy Policy (Address Masking), Terms of Service, and Zero-Advance Safety Rules wired to interactive Footer links.

### Task 6: Verification Gate (`webapp-testing`, `browser-testing-with-devtools`, `verification-before-completion`)
- Update Vite/Vitest unit & component tests for new features (`LegalInfoModal`, `PropertyComparisonModal`, `SpatialShowcaseSection` fallback, hero visibility bounds).
- Run `npm run typecheck`, `npm run build`, `npm test` (confirm 100% pass).
- Re-run Playwright multi-device audit across all 6 viewports (`1440x900`, `1280x720`, `1024x768`, `768x1024`, `390x844`, `375x667`), verifying `overflow_px === 0`, `contrast_fails === 0`, `tap_too_small` fixed, `landscapeVisiblePx > 0` above the fold on every viewport, and inspect rendered AFTER screenshots directly.
