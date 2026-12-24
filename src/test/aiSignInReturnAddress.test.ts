import { describe, expect, it, vi } from 'vitest';

// The SDK's client is replaced by a recorder: the test is about what the app asks it for.
const created: unknown[][] = [];
vi.mock('@tensorpass/aiconnect', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tensorpass/aiconnect')>();
  return {
    ...actual,
    AiConnect: class {
      constructor(...args: unknown[]) {
        created.push(args);
      }
    },
  };
});

describe('AI sign-in return address', () => {
  it('is the site root, whatever page or search the visitor is on', async () => {
    // A listing's own page with a search in the address: the SDK's default would send the
    // provider this whole address as the place to return to.
    window.history.replaceState(null, '', '/listings/prop-1?q=near+my+office');
    const { tensorpassService } = await import('../services/tensorpassService');

    tensorpassService.getClient();
    tensorpassService.getClient();

    // One client, built once, told to return to "/".
    expect(created).toEqual([[{ signInCallback: '/' }]]);
  });
});
