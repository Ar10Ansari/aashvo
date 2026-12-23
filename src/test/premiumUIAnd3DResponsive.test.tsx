import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { AppProvider, useApp } from '../context/AppContext';
import { AuthModal } from '../components/auth/AuthModal';
import { Hero } from '../components/hero/Hero';
import { PropertyComparisonModal } from '../components/property/PropertyComparisonModal';
import { LegalInfoModal } from '../components/legal/LegalInfoModal';
import { MobileBottomNav } from '../components/layout/MobileBottomNav';
import { Navbar } from '../components/layout/Navbar';
import { SEED_PROPERTIES } from '../data/seedData';

describe('Apple-Level Premium UI & Complete Workflows', () => {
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

  const AuthProbe = () => {
    const { isAuthOpen, authModalMode, isListPropertyOpen } = useApp();
    return (
      <>
        <output data-testid="auth-probe">{isAuthOpen ? authModalMode : 'closed'}</output>
        <output data-testid="listing-probe">{isListPropertyOpen ? 'open' : 'closed'}</output>
      </>
    );
  };

  it('logged-out header offers one Sign in link and a Get started CTA that opens the listing wizard', () => {
    render(
      <AppProvider>
        <Navbar />
        <AuthProbe />
      </AppProvider>,
    );
    const probe = screen.getByTestId('auth-probe');

    // jsdom ignores breakpoints: the desktop link plus the mobile quick link, and no Register.
    expect(screen.getAllByRole('button', { name: /^Sign in$/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Register$/i })).toBeNull();
    expect(probe.textContent).toBe('closed');

    // Get started is the listing CTA: it opens the wizard without forcing sign-up first.
    fireEvent.click(screen.getByRole('button', { name: /^Get started$/ }));
    expect(screen.getByTestId('listing-probe').textContent).toBe('open');
    expect(probe.textContent).toBe('closed');

    fireEvent.click(screen.getAllByRole('button', { name: /^Sign in$/ })[0]);
    expect(probe.textContent).toBe('signin');
  });

  it('logged-out mobile menu still offers both sign-in and registration', () => {
    render(
      <AppProvider>
        <Navbar />
        <AuthProbe />
      </AppProvider>,
    );
    const probe = screen.getByTestId('auth-probe');
    const toggle = screen.getByRole('button', { name: /Toggle navigation menu/i });

    fireEvent.click(toggle);
    const drawer = document.getElementById('mobile-menu-drawer') as HTMLElement;
    fireEvent.click(within(drawer).getByRole('button', { name: /^Register$/ }));
    expect(probe.textContent).toBe('signup');

    fireEvent.click(toggle);
    const reopened = document.getElementById('mobile-menu-drawer') as HTMLElement;
    fireEvent.click(within(reopened).getByRole('button', { name: /^Sign in$/ }));
    expect(probe.textContent).toBe('signin');
  });

  it('registration consent links open the legal modal over the auth modal and hand focus back', () => {
    const LegalHost = () => {
      const { isLegalModalOpen, setIsLegalModalOpen, legalModalTab } = useApp();
      return (
        <LegalInfoModal
          isOpen={isLegalModalOpen}
          onClose={() => setIsLegalModalOpen(false)}
          initialTab={legalModalTab}
        />
      );
    };
    render(
      <AppProvider>
        <AuthModal onClose={vi.fn()} />
        <LegalHost />
      </AppProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Register$/ }));
    const nameInput = screen.getByPlaceholderText(/Priya Sharma/i) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Asha Rao' } });
    const authLayer = screen.getByRole('dialog').parentElement as HTMLElement;

    const cases = [
      [/^Terms of Service$/, /Marketplace Participation & Transparency Terms/i],
      [/^Privacy Policy$/, /Strict Address & Contact Privacy Architecture/i],
      [/^Zero-Advance-Payment Safety Policy$/, /Zero Advance Token Payment Rule/i],
    ] as const;
    for (const [linkName, heading] of cases) {
      const link = screen.getByRole('button', { name: linkName });
      link.focus();
      fireEvent.click(link);
      expect(screen.getByText(heading)).toBeDefined();
      expect(authLayer.hasAttribute('inert')).toBe(true);

      // Focus moves into the legal dialog; closing it must return focus to the consent link.
      screen.getByRole('button', { name: /Got it/i }).focus();
      expect(document.activeElement).not.toBe(link);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByText(heading)).toBeNull();
      expect(authLayer.hasAttribute('inert')).toBe(false);
      expect(document.activeElement).toBe(link);
    }
    expect(nameInput.value).toBe('Asha Rao');
  });
});
