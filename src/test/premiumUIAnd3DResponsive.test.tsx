import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AppProvider } from '../context/AppContext';
import { Hero } from '../components/hero/Hero';
import { SpatialShowcaseSection } from '../components/showcase/SpatialShowcaseSection';
import { PropertyComparisonModal } from '../components/property/PropertyComparisonModal';
import { LegalInfoModal } from '../components/legal/LegalInfoModal';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { Navbar } from '../components/layout/Navbar';
import { SEED_PROPERTIES } from '../data/seedData';

describe('Apple-Level Premium UI, 3D Stage & Complete Workflows', () => {
  it('renders Hero with above-the-fold architectural art stage and core search controls', () => {
    render(
      <AppProvider>
        <Hero />
      </AppProvider>,
    );

    expect(screen.getByTestId('hero-art')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(
      /Affordable living/i,
    );
    expect(screen.getByLabelText(/Locality \/ City/i)).toBeDefined();
    expect(screen.getByLabelText(/Max Budget/i)).toBeDefined();
    expect(screen.getByRole('button', { name: /Search/i })).toBeDefined();
  });

  it('renders SpatialShowcaseSection with interactive living modes and camera presets', () => {
    render(
      <AppProvider>
        <SpatialShowcaseSection />
      </AppProvider>,
    );

    expect(screen.getByText(/Interactive 3D Pavilion/i)).toBeDefined();
    const familyBtn = screen.getByRole('button', { name: /Family Stays/i });
    fireEvent.click(familyBtn);
    expect(
      screen.getByText(/Warm Private Rooms Inside Verified Family Homes/i),
    ).toBeDefined();

    const entireBtn = screen.getByRole('button', { name: /Entire Flats/i });
    fireEvent.click(entireBtn);
    expect(
      screen.getByText(/Independent Studios & Apartments With Audited Costs/i),
    ).toBeDefined();
  });

  it('renders PropertyComparisonModal side-by-side itemized financial breakdowns', () => {
    const onClose = vi.fn();
    const onRemove = vi.fn();
    const onSelect = vi.fn();
    const sample = SEED_PROPERTIES.slice(0, 2);

    render(
      <PropertyComparisonModal
        isOpen={true}
        properties={sample}
        onClose={onClose}
        onRemoveProperty={onRemove}
        onSelectProperty={onSelect}
      />,
    );

    expect(screen.getByRole('dialog')).toBeDefined();
    expect(
      screen.getByText(/Side-by-Side Cost & Trust Comparison/i),
    ).toBeDefined();
    expect(screen.getByText(sample[0].title)).toBeDefined();
    expect(screen.getByText(sample[1].title)).toBeDefined();

    const inspectButtons = screen.getAllByRole('button', {
      name: /Inspect Full Breakdown/i,
    });
    expect(inspectButtons).toHaveLength(2);
    fireEvent.click(inspectButtons[0]);
    expect(onSelect).toHaveBeenCalledWith(sample[0]);
  });

  it('renders LegalInfoModal tabs for Privacy Masking, Terms, and Zero-Advance Safety', () => {
    const onClose = vi.fn();
    render(<LegalInfoModal isOpen={true} onClose={onClose} initialTab="privacy" />);

    expect(
      screen.getByText(/Strict Address & Contact Privacy Architecture/i),
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Terms of Service/i }));
    expect(
      screen.getByText(/Marketplace Participation & Transparency Terms/i),
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Zero-Advance Safety/i }));
    expect(
      screen.getByText(/Zero Advance Token Payment Rule/i),
    ).toBeDefined();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders MobileBottomNav thumb-zone actions cleanly', () => {
    render(
      <AppProvider>
        <MobileBottomNav />
      </AppProvider>,
    );

    expect(screen.getByRole('button', { name: /Explore listings/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Open Aashvo Connect/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /List a property/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Saved listings/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Sign in or register/i })).toBeDefined();
  });

  it('renders Navbar with strictly one navigation toggle button across viewports', () => {
    render(
      <AppProvider>
        <Navbar />
      </AppProvider>,
    );

    const toggles = screen.getAllByRole('button', { name: /Toggle navigation menu/i });
    expect(toggles).toHaveLength(1);
    fireEvent.click(toggles[0]);
    expect(screen.getByText(/Aashvo Connect \(Swipe & Matches\)/i)).toBeDefined();
  });
});
