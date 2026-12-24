import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

const DRAWER_MODULE = '../components/ai/AashvoAiConnectDrawer';

// A mock factory only runs when something import()s the module, so this counts how many times
// the ~590 kB AI drawer chunk would have been requested by the App rendered in the current test.
let drawerLoads = 0;

/** Renders a fresh copy of App (and of its module-level lazy() cache) at the given URL. */
async function renderAppAt(url: string) {
  window.history.replaceState({}, '', url);
  vi.resetModules();
  vi.doMock(DRAWER_MODULE, () => {
    drawerLoads += 1;
    return {
      AashvoAiConnectDrawer: ({ open }: { open?: boolean }) => (
        <div data-testid="ai-drawer-stub" data-open={String(Boolean(open))} />
      ),
    };
  });
  const { App } = await import('../App');
  render(<App />);
  // Let startup effects, rejected fetches and any pending import() settle.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

describe('AI concierge drawer lazy loading', { timeout: 20_000 }, () => {
  // Pay the one-off cold transform of the App module graph outside the per-test timeout.
  // The drawer is only reachable through import(), so this does not load it.
  beforeAll(async () => {
    await import('../App');
  }, 120_000);

  beforeEach(() => {
    drawerLoads = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    );
  });

  afterEach(() => {
    vi.doUnmock(DRAWER_MODULE);
    vi.unstubAllGlobals();
    window.history.replaceState({}, '', '/');
  });

  it('does not import the drawer module on initial render', async () => {
    await renderAppAt('/');

    expect(screen.getByTestId('open-ai-concierge-btn')).toBeTruthy();
    expect(drawerLoads).toBe(0);
    expect(screen.queryByTestId('ai-drawer-stub')).toBeNull();
  });

  it('moves the launcher with a transition that reduced-motion visitors do not get', async () => {
    await renderAppAt('/');

    const classes = screen.getByTestId('open-ai-concierge-btn').className.split(/\s+/);
    expect(classes).toContain('!transition-[background-color,transform,bottom]');
    expect(classes).toContain('motion-reduce:!transition-none');
  });

  it('imports the drawer module once the launcher is clicked and opens it', async () => {
    await renderAppAt('/');
    expect(drawerLoads).toBe(0);

    fireEvent.click(screen.getByTestId('open-ai-concierge-btn'));

    const drawer = await screen.findByTestId('ai-drawer-stub');
    expect(drawer.getAttribute('data-open')).toBe('true');
    expect(drawerLoads).toBe(1);
  });

  it.each(['/?code=oauth-code', '/?state=xyz&error=access_denied'])(
    'imports the drawer at startup, closed, for the sign-in return URL %s',
    async (url) => {
      await renderAppAt(url);

      const drawer = await screen.findByTestId('ai-drawer-stub');
      expect(drawer.getAttribute('data-open')).toBe('false');
      expect(drawerLoads).toBe(1);
    },
  );
});
