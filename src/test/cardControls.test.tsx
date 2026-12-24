import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppProvider, useApp } from '../context/AppContext';
import { FlatmateCard } from '../components/flatmate/FlatmateCard';
import { PropertyCard } from '../components/property/PropertyCard';
import { SEED_FLATMATES, SEED_PROPERTIES } from '../data/seedData';
import { apiClient } from '../services/apiClient';
import { calculateFlatmateCompatibility } from '../services/marketplaceService';
import { savedService } from '../services/savedService';
import type { Flatmate, User } from '../types';

// The cards are tested offline, whatever the machine's env files say: no Supabase client.
vi.mock('../services/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/supabase')>();
  return { ...actual, isLiveBackendConfigured: false, supabase: null };
});

const flatmate = SEED_FLATMATES[0];
const property = SEED_PROPERTIES[0];
const profileName = `View flatmate profile of ${flatmate.name}, ${flatmate.age}`;
const PREFERENCES_KEY = 'aashvo_flatmate_preferences';

const member: User = {
  id: 'usr-card-controls',
  name: 'Card Tester',
  email: 'card.tester@example.com',
  role: 'renter',
};

/** A second account on the same browser tab, with nothing saved. */
const otherMember: User = { ...member, id: 'usr-card-controls-2', name: 'Next Tester' };

/** Ids in the member's saved list on the server. Signing out does not empty it. */
const savedIds = new Set<string>();

/** Signs in and out the way the app does: AuthModal sets the user, Navbar calls logout. */
const SessionProbe = () => {
  const { setCurrentUser, logout } = useApp();
  return (
    <>
      <button type="button" onClick={() => setCurrentUser(member)}>
        Test sign in
      </button>
      <button type="button" onClick={() => setCurrentUser(otherMember)}>
        Test sign in as someone else
      </button>
      <button type="button" onClick={() => logout()}>
        Test sign out
      </button>
    </>
  );
};

const signIn = () => fireEvent.click(screen.getByRole('button', { name: 'Test sign in' }));
const signOut = () => fireEvent.click(screen.getByRole('button', { name: 'Test sign out' }));
const signInAsSomeoneElse = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Test sign in as someone else' }));

/** Renders one card for a visitor who starts signed out, and returns the card's article. */
const renderCard = (card: ReactElement) => {
  const { container } = render(
    <AppProvider>
      {card}
      <SessionProbe />
    </AppProvider>,
  );
  const article = container.querySelector('article');
  if (!article) throw new Error('The card did not render an <article>.');
  return article;
};

const renderFlatmateCard = () => {
  const onSelect = vi.fn();
  const card = renderCard(<FlatmateCard flatmate={flatmate} onSelect={onSelect} />);
  return { card, onSelect };
};

/** How a bookmark looks apart from its name: its own classes and its icon's. */
const lookOf = (bookmark: HTMLElement) => [
  bookmark.className,
  bookmark.querySelector('svg')?.getAttribute('class'),
];

/**
 * The signed-out rule for a card whose id is in the saved list: the bookmark shows the saved
 * state only while signed in, and after sign-out it is the plain unsaved bookmark again.
 */
const expectSavedStateOnlyWhileSignedIn = async (card: HTMLElement, unsavedName: string) => {
  // Never signed in: the saved list is not this visitor's to see.
  const unsavedLook = lookOf(within(card).getByRole('button', { name: unsavedName }));

  signIn();
  const saved = await within(card).findByRole('button', { name: 'Remove from saved' });
  expect(lookOf(saved)).not.toEqual(unsavedLook);

  signOut();
  await waitFor(() =>
    expect(within(card).queryByRole('button', { name: 'Remove from saved' })).toBeNull(),
  );
  expect(lookOf(within(card).getByRole('button', { name: unsavedName }))).toEqual(unsavedLook);
};

/**
 * The first account has the item saved. The next account's own check fails, so the only
 * answer the card ever received is the first account's: it must not be shown to the second.
 */
const expectNothingCarriesToTheNextAccount = async (
  card: HTMLElement,
  unsavedName: string,
  viaSignOut: boolean,
) => {
  signIn();
  await within(card).findByRole('button', { name: 'Remove from saved' });

  if (viaSignOut) {
    signOut();
    await waitFor(() =>
      expect(within(card).queryByRole('button', { name: 'Remove from saved' })).toBeNull(),
    );
  }
  vi.mocked(savedService.checkSaved).mockRejectedValue(new Error('offline'));
  signInAsSomeoneElse();

  // Straight after the switch, before any answer...
  expect(within(card).getByRole('button', { name: unsavedName })).toBeTruthy();
  expect(within(card).queryByRole('button', { name: 'Remove from saved' })).toBeNull();
  // ...and once the failed check has settled.
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(within(card).getByRole('button', { name: unsavedName })).toBeTruthy();
  expect(within(card).queryByRole('button', { name: 'Remove from saved' })).toBeNull();
};

beforeEach(() => {
  savedIds.clear();
  // No request leaves the test: the provider's own loads stay pending, sign-out is
  // acknowledged, and the saved list is the in-memory one above.
  vi.spyOn(apiClient, 'get').mockReturnValue(new Promise(() => {}));
  vi.spyOn(apiClient, 'post').mockResolvedValue(undefined);
  vi.spyOn(savedService, 'checkSaved').mockImplementation(async (_itemType, targetId) => ({
    isSaved: savedIds.has(targetId),
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FlatmateCard controls', () => {
  it('keeps the card itself out of the tab order and out of the button role', () => {
    const { card } = renderFlatmateCard();

    // A plain article: no role override makes it a button, no tabindex makes it a tab stop.
    expect(card.getAttribute('role')).toBeNull();
    expect(card.getAttribute('tabindex')).toBeNull();
  });

  it('offers a signed-out visitor exactly three buttons: profile, save and connect', () => {
    const { card } = renderFlatmateCard();

    const profile = within(card).getByRole('button', { name: profileName });
    const save = within(card).getByRole('button', { name: 'Save flatmate' });
    const connect = within(card).getByRole('button', { name: `Connect with ${flatmate.name}` });

    const buttons = within(card).getAllByRole('button');
    expect(buttons).toHaveLength(3);
    [profile, save, connect].forEach((button) => expect(buttons).toContain(button));
  });

  it('opens the profile of that flatmate from the name button', () => {
    const { card, onSelect } = renderFlatmateCard();

    fireEvent.click(within(card).getByRole('button', { name: profileName }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(flatmate);
  });

  describe('match pill', () => {
    const preferences: Partial<Flatmate> = { foodHabit: 'Vegetarian', sleepRoutine: 'Early Bird' };
    const { score } = calculateFlatmateCompatibility(preferences, flatmate);

    /** A score is only shown against preferences the visitor saved, so save some first. */
    const renderWithMatchPill = () => {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
      const { onSelect } = renderFlatmateCard();
      return { pill: screen.getByText(`${score}% match`), onSelect };
    };

    it('sits above the card-wide overlay of the name button, so it stays clickable', () => {
      const { pill } = renderWithMatchPill();

      expect(Array.from(pill.classList)).toEqual(expect.arrayContaining(['relative', 'z-10']));
    });

    it('opens the profile of that flatmate when clicked', () => {
      const { pill, onSelect } = renderWithMatchPill();

      fireEvent.click(pill);

      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(flatmate);
    });

    it('tells screen readers what the score is measured against', () => {
      const { pill } = renderWithMatchPill();

      expect(pill.textContent).toContain('scored against your saved preferences');
    });

    it.each([
      ['nothing is stored', null],
      ['the stored preferences are empty', '{}'],
      ['the stored value is a list', '["Vegetarian"]'],
      ['the stored value is not JSON', '{oops'],
    ])('is not shown when %s', (_case, stored) => {
      if (stored !== null) localStorage.setItem(PREFERENCES_KEY, stored);
      const { card } = renderFlatmateCard();

      expect(within(card).queryByText(/% match/)).toBeNull();
    });
  });

  it('never shows a signed-out visitor the saved bookmark, even for a flatmate still in the saved list', async () => {
    savedIds.add(flatmate.id);
    const { card } = renderFlatmateCard();

    await expectSavedStateOnlyWhileSignedIn(card, 'Save flatmate');
  });

  it.each([
    ['after a sign-out', true],
    ['on a direct change of account', false],
  ])(
    "does not show the next account the previous account's saved bookmark %s",
    async (_, viaSignOut) => {
      savedIds.add(flatmate.id);
      const { card } = renderFlatmateCard();

      await expectNothingCarriesToTheNextAccount(card, 'Save flatmate', viaSignOut);
    },
  );
});

describe('PropertyCard bookmark', () => {
  it('never shows a signed-out visitor the saved bookmark, even for a listing still in the saved list', async () => {
    savedIds.add(property.id);
    const card = renderCard(<PropertyCard property={property} onSelect={vi.fn()} />);

    await expectSavedStateOnlyWhileSignedIn(card, 'Save listing');
  });

  it.each([
    ['after a sign-out', true],
    ['on a direct change of account', false],
  ])(
    "does not show the next account the previous account's saved bookmark %s",
    async (_, viaSignOut) => {
      savedIds.add(property.id);
      const card = renderCard(<PropertyCard property={property} onSelect={vi.fn()} />);

      await expectNothingCarriesToTheNextAccount(card, 'Save listing', viaSignOut);
    },
  );
});

describe('saved state, shared by every view of an item', () => {
  const familyStay = SEED_PROPERTIES.find((p) => p.category === 'family_stays');
  if (!familyStay) throw new Error('The seed data has no family stay.');

  const signedInCard = async (card: ReactElement, unsavedName: string) => {
    const article = renderCard(card);
    signIn();
    // The account's own check has answered: not saved.
    await waitFor(() => expect(savedService.checkSaved).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    return { article, bookmark: () => within(article).getByRole('button', { name: unsavedName }) };
  };

  beforeEach(() => {
    vi.spyOn(apiClient, 'delete').mockResolvedValue({ success: true });
  });

  it.each([
    ['a flatmate', 'flatmate_profile', flatmate.id, 'Save flatmate'],
    ['a flat', 'property', property.id, 'Save listing'],
    ['a family stay', 'family_stay', familyStay.id, 'Save listing'],
  ] as const)(
    'saves and removes %s under the type the server expects',
    async (_, type, id, name) => {
      const card =
        type === 'flatmate_profile' ? (
          <FlatmateCard flatmate={flatmate} onSelect={vi.fn()} />
        ) : (
          <PropertyCard property={type === 'property' ? property : familyStay} onSelect={vi.fn()} />
        );
      const { article, bookmark } = await signedInCard(card, name);

      fireEvent.click(bookmark());
      const saved = await within(article).findByRole('button', { name: 'Remove from saved' });
      expect(apiClient.post).toHaveBeenCalledWith('/saved', {
        itemType: type,
        targetId: id,
        notes: undefined,
      });

      fireEvent.click(saved);
      await within(article).findByRole('button', { name });
      expect(apiClient.delete).toHaveBeenCalledWith(`/saved/${type}/${id}`);
    },
  );

  it('follows a save and a removal made in another view of the same item', async () => {
    const { article } = await signedInCard(
      <PropertyCard property={property} onSelect={vi.fn()} />,
      'Save listing',
    );

    // The detail view and the Saved list change the item through the same service.
    await act(async () => {
      await savedService.saveItem('property', property.id);
    });
    expect(within(article).getByRole('button', { name: 'Remove from saved' })).toBeTruthy();

    await act(async () => {
      await savedService.unsaveItem('property', property.id);
    });
    expect(within(article).getByRole('button', { name: 'Save listing' })).toBeTruthy();
  });

  it('ignores a change to another item, or to the same id under another type', async () => {
    const { article } = await signedInCard(
      <PropertyCard property={property} onSelect={vi.fn()} />,
      'Save listing',
    );

    await act(async () => {
      await savedService.saveItem('property', 'some-other-listing');
      await savedService.saveItem('flatmate_profile', property.id);
    });

    expect(within(article).getByRole('button', { name: 'Save listing' })).toBeTruthy();
  });

  it('keeps the bookmark as it was when the request fails, and asks the server again', async () => {
    const { article, bookmark } = await signedInCard(
      <FlatmateCard flatmate={flatmate} onSelect={vi.fn()} />,
      'Save flatmate',
    );
    const checksBefore = vi.mocked(savedService.checkSaved).mock.calls.length;
    vi.mocked(apiClient.post).mockRejectedValueOnce(new Error('Could not save'));

    fireEvent.click(bookmark());

    await waitFor(() =>
      expect(vi.mocked(savedService.checkSaved).mock.calls.length).toBeGreaterThan(checksBefore),
    );
    expect(within(article).getByRole('button', { name: 'Save flatmate' })).toBeTruthy();
    expect(within(article).queryByRole('button', { name: 'Remove from saved' })).toBeNull();
  });
  /** A saved-state check whose answer the test delivers by hand. */
  const slowCheck = () => {
    let answer: (isSaved: boolean) => void = () => {};
    vi.mocked(savedService.checkSaved).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = (isSaved) => resolve({ isSaved });
        }),
    );
    return async (isSaved: boolean) => {
      await act(async () => {
        answer(isSaved);
        await Promise.resolve();
      });
    };
  };

  it('does not let a slow check undo what the user has just saved', async () => {
    const answerCheck = slowCheck();
    const article = renderCard(<FlatmateCard flatmate={flatmate} onSelect={vi.fn()} />);
    signIn();

    // The check is still on its way when the user saves the profile.
    fireEvent.click(within(article).getByRole('button', { name: 'Save flatmate' }));
    await within(article).findByRole('button', { name: 'Remove from saved' });

    // The answer describes the moment before the save.
    await answerCheck(false);
    expect(within(article).getByRole('button', { name: 'Remove from saved' })).toBeTruthy();
  });

  it('drops a check that answers after the account has changed', async () => {
    const answerFirstAccount = slowCheck();
    const article = renderCard(<PropertyCard property={property} onSelect={vi.fn()} />);
    signIn();
    signInAsSomeoneElse();
    await act(async () => {
      await Promise.resolve();
    });

    // The first account had the listing saved; its answer arrives only now.
    await answerFirstAccount(true);

    expect(within(article).getByRole('button', { name: 'Save listing' })).toBeTruthy();
    expect(within(article).queryByRole('button', { name: 'Remove from saved' })).toBeNull();
  });
});
