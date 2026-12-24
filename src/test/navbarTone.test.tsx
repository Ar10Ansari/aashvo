import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { AppProvider, useApp } from '../context/AppContext';
import { Navbar } from '../components/layout/Navbar';

// The IntersectionObserver in src/test/setup.ts reports every observed element as
// intersecting, so a dark section in the document counts as "under the bar" here.
const addDarkSection = () => {
  const section = document.createElement('section');
  section.setAttribute('data-nav-tone', 'dark');
  document.body.appendChild(section);
  return section;
};

const setScrollY = (value: number) =>
  Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value });

/** Shows which discovery view is selected, so a test can read it without rendering discovery. */
const ActiveTabProbe = () => <output data-testid="active-tab">{useApp().activeTab}</output>;

const renderNavbar = () =>
  render(
    <AppProvider>
      <Navbar />
      <ActiveTabProbe />
    </AppProvider>,
  );

const bellIcons = () =>
  screen
    .getAllByRole('button', { name: 'Open notifications' })
    .map((button) => button.querySelector('svg') as SVGElement);

describe('Navbar tone over dark sections', () => {
  afterEach(() => {
    setScrollY(0);
    document.querySelectorAll('[data-nav-tone]').forEach((el) => el.remove());
    document.getElementById('discovery-section')?.remove();
    vi.restoreAllMocks();
  });

  it('uses the dark glass, ivory focus rings and an ivory bell once scrolled over a dark section', () => {
    addDarkSection();
    setScrollY(400);
    renderNavbar();

    const header = screen.getByRole('banner');
    expect(header.className).toContain('glass-dark');
    expect(header.className).toContain('on-dark');
    bellIcons().forEach((icon) => expect(icon.getAttribute('class')).toContain('text-ivory-50'));
  });

  it('stays clear at the very top of the page, even with a dark section under it', () => {
    addDarkSection();
    setScrollY(0);
    renderNavbar();

    const header = screen.getByRole('banner');
    expect(header.className).not.toContain('glass-dark');
    expect(header.className).toContain('bg-transparent');
    bellIcons().forEach((icon) => expect(icon.getAttribute('class')).toContain('text-forest-800'));
  });

  it('uses the light glass when scrolled over a light section', () => {
    setScrollY(400);
    renderNavbar();

    const header = screen.getByRole('banner');
    expect(header.className).not.toContain('glass-dark');
    expect(header.className).not.toContain('on-dark');
    expect(header.className).toContain('glass');
  });

  it('goes back to the solid light bar while the phone drawer is open', () => {
    addDarkSection();
    setScrollY(400);
    renderNavbar();
    const header = screen.getByRole('banner');
    expect(header.className).toContain('glass-dark');

    fireEvent.click(screen.getByRole('button', { name: /Toggle navigation menu/i }));

    expect(header.className).not.toContain('glass-dark');
    expect(header.className).toContain('bg-canvas');
    bellIcons().forEach((icon) => expect(icon.getAttribute('class')).toContain('text-forest-800'));
  });

  it('opens the Explore menu without moving the page; choosing an item is what scrolls', () => {
    const discovery = document.createElement('section');
    discovery.id = 'discovery-section';
    document.body.appendChild(discovery);
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
    const scrollTo = vi.spyOn(window, 'scrollTo');
    renderNavbar();

    fireEvent.click(screen.getByRole('button', { name: /^Explore/ }));

    const menu = screen.getByRole('menu');
    expect(menu).toBeDefined();
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByRole('menuitem')[0]);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.instances[0]).toBe(discovery);
  });

  it('keeps the all-listings view reachable: Explore offers it and choosing it selects it', () => {
    renderNavbar();
    expect(screen.getByTestId('active-tab').textContent).not.toBe('places');

    fireEvent.click(screen.getByRole('button', { name: /^Explore/ }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Flatmates & Rooms',
      'Family StaysMeals',
      'Entire Flats',
      'All listings',
    ]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'All listings' }));

    expect(screen.getByTestId('active-tab').textContent).toBe('places');
    // The menu fades out, so check the button's state rather than the panel's removal.
    expect(screen.getByRole('button', { name: /^Explore/ }).getAttribute('aria-expanded')).toBe(
      'false',
    );
  });

  it('offers the all-listings view in the phone drawer too', () => {
    renderNavbar();
    fireEvent.click(screen.getByRole('button', { name: /Toggle navigation menu/i }));

    const drawer = document.getElementById('mobile-menu-drawer') as HTMLElement;
    fireEvent.click(within(drawer).getByRole('button', { name: 'All listings' }));

    expect(screen.getByTestId('active-tab').textContent).toBe('places');
  });

  it('takes the visitor to the top from the wordmark without changing the category they chose', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo');
    renderNavbar();
    fireEvent.click(screen.getByRole('button', { name: /^Explore/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^Family Stays/ }));
    expect(screen.getByTestId('active-tab').textContent).toBe('family_stays');
    scrollTo.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Aashvo home' }));

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(screen.getByTestId('active-tab').textContent).toBe('family_stays');
  });
});
