import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppProvider, useApp } from '../context/AppContext';
import { Navbar } from '../components/layout/Navbar';
import { apiClient } from '../services/apiClient';
import type { User } from '../types';

// Offline, whatever the machine's env files say: no Supabase client.
vi.mock('../services/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/supabase')>();
  return { ...actual, isLiveBackendConfigured: false, supabase: null };
});

const staff: User = {
  id: 'adm-navbar-staff-link',
  name: 'Staff Tester',
  email: 'staff.tester@example.com',
  role: 'admin',
};
const member: User = {
  ...staff,
  id: 'mem-navbar-staff-link',
  name: 'Member Tester',
  role: 'renter',
};

/** Signs in the way AuthModal does, by setting the user on the shared context. */
const SessionProbe = () => {
  const { setCurrentUser } = useApp();
  return (
    <>
      <button type="button" onClick={() => setCurrentUser(staff)}>
        Test sign in as staff
      </button>
      <button type="button" onClick={() => setCurrentUser(member)}>
        Test sign in as member
      </button>
    </>
  );
};

const renderNavbar = () =>
  render(
    <AppProvider>
      <Navbar />
      <SessionProbe />
    </AppProvider>,
  );

const staffLink = () => screen.queryByRole('button', { name: 'Moderation Console' });

describe('Navbar staff link', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(apiClient, 'get').mockReturnValue(new Promise(() => {}));
    vi.spyOn(apiClient, 'post').mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps its name for assistive technology while its words are hidden below xl', () => {
    renderNavbar();
    fireEvent.click(screen.getByRole('button', { name: 'Test sign in as staff' }));

    const link = staffLink();
    expect(link).not.toBeNull();
    // The bar has no room for the words between 1024px and 1280px, so they are visually
    // hidden there and return from xl; the icon is decorative and the tooltip repeats the name.
    const label = (link as HTMLElement).querySelector('span') as HTMLSpanElement;
    expect(label.textContent).toBe('Moderation Console');
    expect(label.classList.contains('sr-only')).toBe(true);
    expect(label.classList.contains('xl:not-sr-only')).toBe(true);
    expect((link as HTMLElement).getAttribute('title')).toBe('Moderation Console');
    expect((link as HTMLElement).querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    // A real target, not a shrunken one.
    expect((link as HTMLElement).className).toContain('min-h-[44px]');
  });

  it('is not offered to a visitor or to an ordinary member', () => {
    renderNavbar();
    expect(staffLink()).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Test sign in as member' }));

    expect(screen.getAllByText('Member Tester').length).toBeGreaterThan(0);
    expect(staffLink()).toBeNull();
  });
});
