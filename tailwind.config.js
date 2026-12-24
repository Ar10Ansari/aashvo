import plugin from 'tailwindcss/plugin';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: {
          DEFAULT: '#F5F3ED',
          50: '#FDFCFB',
          100: '#FAF8F5',
          200: '#F5F3ED',
          300: '#EBE7DD',
          400: '#DED8C7',
        },
        forest: {
          DEFAULT: '#244737',
          50: '#F0F5F2',
          100: '#DCE8E1',
          200: '#B8D1C3',
          300: '#8FB5A0',
          400: '#4A6B5D',
          500: '#345E4A',
          600: '#244737',
          700: '#1B372A',
          800: '#14291F',
          900: '#0C1A14',
          950: '#07110C',
        },
        sand: {
          DEFAULT: '#D9B98C',
          50: '#FBF8F3',
          100: '#F5EEE2',
          200: '#EBDEC9',
          300: '#E2CEAF',
          400: '#D9B98C',
          500: '#C7A26F',
          600: '#B08852',
          700: '#8C693B',
          800: '#694E2C',
          950: '#3D2B14',
        },
        charcoal: {
          DEFAULT: '#292D2A',
          50: '#F6F6F6',
          100: '#E7E8E7',
          200: '#CFD1D0',
          300: '#A7ABA8',
          400: '#5F6561',
          500: '#474D49',
          600: '#292D2A',
          700: '#202321',
          800: '#181A19',
          900: '#0F100F',
          950: '#080908',
        },
        fresh: '#16A34A',
        amberWarm: '#D97706',
        // Semantic aliases (spec: Colour). Prefer these over raw hex classes.
        canvas: '#F5F3ED',
        surface: '#FFFFFF',
        ink: '#0F100F',
        scrim: 'rgb(8 9 8 / 0.5)',
        success: '#047857',
        danger: '#DC2626',
        // Danger text on a surface that is not white: `danger` is 4.35:1 on canvas,
        // this is 5.83:1 there and 5.69:1 on a danger/5 tint (WCAG 1.4.3).
        'danger-strong': '#B91C1C',
      },
      fontFamily: {
        serif: [
          '"Playfair Display Variable"',
          '"Playfair Display"',
          '"Playfair Fallback"',
          'Fraunces',
          'Georgia',
          'serif',
        ],
        sans: [
          '"Plus Jakarta Sans Variable"',
          '"Plus Jakarta Sans"',
          '"Jakarta Fallback"',
          'Inter',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      fontSize: {
        caption: ['0.75rem', { lineHeight: '1rem' }],
        footnote: ['0.8125rem', { lineHeight: '1.125rem' }],
        lead: ['clamp(1.0625rem, 0.95rem + 0.6vw, 1.375rem)', { lineHeight: '1.45' }],
        // One scale above body copy: card heading, section heading, first-screen headline, each
        // roughly 1.6x the one below at desktop width so they never read as the same level,
        // plus one half step (`title-sm`) for a panel heading inside a section.
        headline: [
          'clamp(1.25rem, 1.1rem + 0.6vw, 1.5rem)',
          { lineHeight: '1.25', letterSpacing: '-0.015em' },
        ],
        // The heading of a feature panel inside a section that already has a `title`: clearly
        // above the panel's own rows and card headings, clearly below the section heading.
        'title-sm': [
          'clamp(1.5rem, 1.15rem + 1.5vw, 2.25rem)',
          { lineHeight: '1.15', letterSpacing: '-0.018em' },
        ],
        title: [
          'clamp(1.875rem, 1.25rem + 2.5vw, 3.25rem)',
          { lineHeight: '1.1', letterSpacing: '-0.022em' },
        ],
        // The first-screen headline only: the largest type on the page. It also answers to the
        // viewport's height (8.5vh), so on a short laptop screen the headline gives way to the
        // search panel and the illustration under it.
        display: [
          'clamp(2.25rem, min(1.05rem + 5.6vw, 8.5vh), 5.5rem)',
          { lineHeight: '1.03', letterSpacing: '-0.035em' },
        ],
      },
      transitionTimingFunction: {
        apple: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      // Tailwind's scale stops at 50. `z-60`: a dialog stacked above a z-50 dialog.
      // `z-70`: toasts, which must stay readable above every dialog and scrim.
      zIndex: {
        60: '60',
        70: '70',
      },
      boxShadow: {
        '2xs': '0 1px 2px 0 rgba(14, 31, 23, 0.03)',
        xs: '0 1px 3px 0 rgba(14, 31, 23, 0.05)',
        soft: '0 4px 20px -2px rgba(14, 31, 23, 0.05)',
        lift: '0 14px 30px -6px rgba(14, 31, 23, 0.08)',
        card: '0 2px 10px -1px rgba(14, 31, 23, 0.04)',
        apple: '0 24px 56px -14px rgba(14, 31, 23, 0.11), 0 4px 16px -4px rgba(14, 31, 23, 0.04)',
        spotlight: '0 16px 44px -12px rgba(14, 31, 23, 0.13), 0 1px 3px rgba(14, 31, 23, 0.04)',
        bezel: 'inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 18px 40px -15px rgba(14, 31, 23, 0.12)',
        dock: '0 8px 32px -6px rgba(14, 31, 23, 0.12), 0 0 0 1px rgba(29, 29, 31, 0.06)',
      },
      maxHeight: {
        // The tallest a panel hanging from the 4rem bar may be: it starts 0.5rem under the bar
        // and keeps 1rem clear of the screen's bottom edge, so its own list can scroll.
        'under-bar': 'calc(100dvh - 5.5rem)',
      },
      borderRadius: {
        xl: '1rem',
        '2xl': '1.25rem',
        '3xl': '1.75rem',
      },
    },
  },
  plugins: [
    // `short:` is a laptop screen under 800px tall (a 1366x768 or 1536x864 display leaves the
    // page about 650 to 740px). The hero gives up some air there so its illustration still
    // reaches the first screen. A variant, not a screen: a raw screen breaks the `max-*` ones.
    plugin(({ addVariant }) => addVariant('short', '@media (max-height: 800px)')),
  ],
};
