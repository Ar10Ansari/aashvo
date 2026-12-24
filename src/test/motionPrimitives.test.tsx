import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { MotionValue } from 'framer-motion';

// The primitives read the user's motion preference through framer-motion's hook; the tests
// flip it here instead of faking matchMedia, which framer-motion only reads once per page.
const preference = vi.hoisted(() => ({ reduce: false }));
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return { ...actual, useReducedMotion: () => preference.reduce };
});

import {
  APPLE_EASE,
  CountUp,
  Magnetic,
  Marquee,
  Parallax,
  PinnedScene,
  Reveal,
  ScrollProgress,
  ScrollReveal,
  Stagger,
  StaggerItem,
  TextReveal,
} from '../components/motion';

const hasClass = (el: Element | null, name: string) => Boolean(el?.classList.contains(name));
const attr = (el: Element | null, name: string) => el?.getAttribute(name) ?? null;

const modes = [
  { name: 'reduced motion', reduce: true },
  { name: 'full motion', reduce: false },
];

beforeEach(() => {
  preference.reduce = false;
});

describe.each(modes)('motion primitives keep their content in the DOM: $name', ({ reduce }) => {
  beforeEach(() => {
    preference.reduce = reduce;
  });

  it('Reveal and the older ScrollReveal render children with the class passed in', () => {
    render(
      <>
        <Reveal className="reveal-box">Revealed copy</Reveal>
        <ScrollReveal className="legacy-box">Legacy copy</ScrollReveal>
      </>,
    );
    expect(hasClass(screen.getByText('Revealed copy'), 'reveal-box')).toBe(true);
    expect(hasClass(screen.getByText('Legacy copy'), 'legacy-box')).toBe(true);
  });

  it('Stagger renders every item', () => {
    render(
      <Stagger className="grid-box">
        <StaggerItem className="item">First card</StaggerItem>
        <StaggerItem className="item">Second card</StaggerItem>
      </Stagger>,
    );
    expect(hasClass(screen.getByText('First card'), 'item')).toBe(true);
    expect(hasClass(screen.getByText('Second card').parentElement, 'grid-box')).toBe(true);
  });

  it('TextReveal keeps each line whole and names the heading', () => {
    render(
      <TextReveal
        as="h1"
        id="hero-title"
        className="headline"
        text={['Affordable living', 'starts with the right people.']}
      />,
    );
    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'Affordable living starts with the right people.',
    });
    expect(hasClass(heading, 'headline')).toBe(true);
    expect(attr(heading, 'id')).toBe('hero-title');
    expect(screen.getByText('Affordable living')).toBeTruthy();
    expect(screen.getByText('starts with the right people.')).toBeTruthy();
  });

  it('TextReveal by word still exposes the full sentence as the accessible name', () => {
    render(<TextReveal as="h2" by="word" text="Find your people" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Find your people' })).toBeTruthy();
  });

  it('Parallax renders its layer', () => {
    render(<Parallax className="layer">Far hills</Parallax>);
    expect(hasClass(screen.getByText('Far hills'), 'layer')).toBe(true);
  });

  it('PinnedScene renders its scene and hands the child a progress value', () => {
    let progress: MotionValue<number> | undefined;
    render(
      <PinnedScene aria-label="Ways to live" className="scene" frameClassName="frame">
        {(value) => {
          progress = value;
          return <p>Chapter one</p>;
        }}
      </PinnedScene>,
    );
    expect(hasClass(screen.getByRole('region', { name: 'Ways to live' }), 'scene')).toBe(true);
    expect(hasClass(screen.getByText('Chapter one').parentElement, 'frame')).toBe(true);
    expect(typeof progress?.get()).toBe('number');
  });

  it('CountUp shows the real figure', () => {
    render(<CountUp value={1234} className="figure" />);
    expect(hasClass(screen.getByText('1,234'), 'figure')).toBe(true);
  });

  it('Marquee lists each item once for assistive tech, under a named group', () => {
    render(
      <Marquee label="Localities" className="strip">
        <span>Koramangala</span>
        <span>Indiranagar</span>
      </Marquee>,
    );
    expect(hasClass(screen.getByRole('group', { name: 'Localities' }), 'strip')).toBe(true);
    expect(screen.getByText('Koramangala')).toBeTruthy();
    expect(screen.getByText('Indiranagar')).toBeTruthy();
  });

  it('Magnetic keeps its button reachable', () => {
    render(
      <Magnetic className="cta-wrap">
        <button type="button">Get started</button>
      </Magnetic>,
    );
    const button = screen.getByRole('button', { name: 'Get started' });
    expect(button.closest('.cta-wrap')).not.toBeNull();
  });
});

describe('motion primitives under reduced motion render their final state', () => {
  beforeEach(() => {
    preference.reduce = true;
  });

  it('applies no inline opacity or transform to revealed content', () => {
    render(
      <>
        <Reveal>Revealed copy</Reveal>
        <ScrollReveal>Legacy copy</ScrollReveal>
        <Stagger>
          <StaggerItem>First card</StaggerItem>
        </Stagger>
        <Parallax>Far hills</Parallax>
      </>,
    );
    for (const text of ['Revealed copy', 'Legacy copy', 'First card', 'Far hills']) {
      expect(attr(screen.getByText(text), 'style')).toBeNull();
    }
    expect(attr(screen.getByText('First card').parentElement, 'style')).toBeNull();
  });

  it('TextReveal renders plain lines: no mask, no duplicate copy, no inline styles', () => {
    const { container } = render(
      <>
        <TextReveal as="h1" text={'Affordable living\nstarts with the right people.'} />
        <TextReveal as="h2" by="word" text="Find your people" />
      </>,
    );
    expect(container.querySelector('.reveal-mask, .reveal-mask-inline, .sr-only')).toBeNull();
    expect(container.querySelector('[style]')).toBeNull();
    expect(screen.getByText('Affordable living')).toBeTruthy();
    expect(screen.getByText('Find your people')).toBeTruthy();
  });

  it('PinnedScene falls back to normal flow with a finished progress of 1', () => {
    let progress: MotionValue<number> | undefined;
    render(
      <PinnedScene aria-label="Ways to live" heightVh={400}>
        {(value) => {
          progress = value;
          return <p>Chapter one</p>;
        }}
      </PinnedScene>,
    );
    const section = screen.getByRole('region', { name: 'Ways to live' });
    expect(attr(section, 'data-pinned')).toBe('false');
    expect(section.style.height).toBe('');
    expect(section.querySelector('.pinned-frame')).toBeNull();
    expect(progress?.get()).toBe(1);
  });

  it('CountUp, Marquee and Magnetic stay still', () => {
    render(
      <>
        <CountUp value={32} />
        <Marquee label="Localities">
          <span>Koramangala</span>
        </Marquee>
        <Magnetic>
          <button type="button">Get started</button>
        </Magnetic>
      </>,
    );
    expect(screen.getByText('32')).toBeTruthy();
    const strip = screen.getByRole('group', { name: 'Localities' });
    expect(attr(strip, 'tabindex')).toBeNull();
    expect(strip.querySelector('.animate-marquee')).toBeNull();
    expect(strip.querySelectorAll('.marquee-group')).toHaveLength(1);
    const button = screen.getByRole('button', { name: 'Get started' });
    expect(attr(button.parentElement, 'style')).toBeNull();
  });

  it('ScrollProgress is not rendered', () => {
    const { container } = render(<ScrollProgress />);
    expect(container.innerHTML).toBe('');
  });
});

describe('motion primitives with motion allowed', () => {
  it('PinnedScene is 300vh tall by default with a sticky frame', () => {
    render(<PinnedScene aria-label="Ways to live">{() => <p>Chapter one</p>}</PinnedScene>);
    const section = screen.getByRole('region', { name: 'Ways to live' });
    expect(attr(section, 'data-pinned')).toBe('true');
    expect(section.style.height).toBe('300vh');
    expect(hasClass(screen.getByText('Chapter one').parentElement, 'pinned-frame')).toBe(true);
  });

  it('PinnedScene is not pinned below its minWidth', () => {
    // The test matchMedia never matches, which is a viewport narrower than any minWidth.
    let progress: MotionValue<number> | undefined;
    render(
      <PinnedScene aria-label="Ways to live" minWidth={1024}>
        {(value) => {
          progress = value;
          return <p>Chapter one</p>;
        }}
      </PinnedScene>,
    );
    const section = screen.getByRole('region', { name: 'Ways to live' });
    expect(attr(section, 'data-pinned')).toBe('false');
    expect(section.style.height).toBe('');
    expect(progress?.get()).toBe(1);
  });

  it('ScrollProgress is decorative and the shared easing is unchanged', () => {
    const { container } = render(<ScrollProgress />);
    expect(attr(container.firstElementChild, 'aria-hidden')).toBe('true');
    expect(APPLE_EASE).toEqual([0.22, 1, 0.36, 1]);
  });
});
