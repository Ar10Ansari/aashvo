import { Component, Suspense, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RootErrorBoundary } from '../components/system/RootErrorBoundary';
import { LAZY_RETRY_COOLDOWN_MS, lazyWithRetry } from '../utils/lazyWithRetry';

const boom = new Error('malformed listing');

function Broken(): never {
  throw boom;
}

const classesOf = (element: Element): string[] => Array.from(element.classList);

// React re-dispatches render errors on window in development and jsdom prints
// them as uncaught. Silence only the two errors these tests throw on purpose.
const silenceExpectedErrors = (event: ErrorEvent) => {
  const error: unknown = event.error;
  if (error === boom || (error instanceof Error && error.message === 'chunk missing')) {
    event.preventDefault();
  }
};

beforeEach(() => {
  window.addEventListener('error', silenceExpectedErrors);
});

afterEach(() => {
  window.removeEventListener('error', silenceExpectedErrors);
});

describe('RootErrorBoundary', () => {
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // React logs caught render errors too; keep the test output readable.
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders its children when nothing fails', () => {
    render(
      <RootErrorBoundary>
        <p>Homes for you</p>
      </RootErrorBoundary>,
    );

    expect(screen.getByText('Homes for you')).toBeInstanceOf(HTMLElement);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows a reload screen instead of a blank page when a child throws', () => {
    render(
      <RootErrorBoundary onReload={() => {}}>
        <Broken />
      </RootErrorBoundary>,
    );

    const alert = screen.getByRole('alert');
    expect(classesOf(alert)).toEqual(expect.arrayContaining(['bg-ivory', 'text-charcoal-900']));
    expect(classesOf(screen.getByRole('heading', { level: 1 }))).toContain('font-serif');
    expect(alert.querySelectorAll('p')).toHaveLength(1);

    const button = screen.getByRole('button', { name: 'Reload' });
    expect(button.getAttribute('type')).toBe('button');
    expect(classesOf(button)).toEqual(
      expect.arrayContaining(['min-h-[44px]', 'rounded-xl', 'bg-forest-800']),
    );
  });

  it('logs the error and reports it once through onError', () => {
    const onError = vi.fn();
    render(
      <RootErrorBoundary onError={onError} onReload={() => {}}>
        <Broken />
      </RootErrorBoundary>,
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(
      boom,
      expect.objectContaining({ componentStack: expect.stringContaining('Broken') }),
    );
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('[RootErrorBoundary]'),
      boom,
      expect.stringContaining('Broken'),
    );
  });

  it('reloads when the Reload button is pressed', () => {
    const onReload = vi.fn();
    render(
      <RootErrorBoundary onReload={onReload}>
        <Broken />
      </RootErrorBoundary>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));

    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('still shows the reload screen when the error reporter itself throws', () => {
    const onError = vi.fn(() => {
      throw new Error('reporter offline');
    });
    render(
      <RootErrorBoundary onError={onError} onReload={() => {}}>
        <Broken />
      </RootErrorBoundary>,
    );

    expect(onError).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toBeInstanceOf(HTMLElement);
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInstanceOf(HTMLElement);
  });
});

/** Stands in for the app's modal boundary: "Try again" only clears its state. */
class RetryBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <button type="button" onClick={() => this.setState({ failed: false })}>
        Try again
      </button>
    );
  }
}

describe('lazyWithRetry', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const Modal = ({ title }: { title: string }) => <p>{title}</p>;
  const renderLazy = (factory: () => Promise<{ default: typeof Modal }>) => {
    const LazyModal = lazyWithRetry(factory);
    render(
      <RetryBoundary>
        <Suspense fallback={<span>Loading</span>}>
          <LazyModal title="Listing details" />
        </Suspense>
      </RetryBoundary>,
    );
  };

  it('retries a failed import once without the user seeing an error', async () => {
    const factory = vi
      .fn<() => Promise<{ default: typeof Modal }>>()
      .mockRejectedValueOnce(new Error('chunk missing'))
      .mockResolvedValueOnce({ default: Modal });
    renderLazy(factory);

    expect(await screen.findByText('Listing details')).toBeInstanceOf(HTMLElement);
    expect(factory).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('recovers on "Try again" instead of replaying the cached rejection', async () => {
    const factory = vi
      .fn<() => Promise<{ default: typeof Modal }>>()
      .mockRejectedValueOnce(new Error('chunk missing'))
      .mockRejectedValueOnce(new Error('chunk missing'))
      .mockResolvedValueOnce({ default: Modal });
    let clock = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => clock);
    renderLazy(factory);

    // Both attempts failed: the boundary shows, and nothing imports in a loop.
    const tryAgain = await screen.findByRole('button', { name: 'Try again' });
    expect(factory).toHaveBeenCalledTimes(2);

    // Inside the cooldown the failure is replayed without another import.
    fireEvent.click(tryAgain);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInstanceOf(HTMLElement);
    expect(factory).toHaveBeenCalledTimes(2);

    clock += LAZY_RETRY_COOLDOWN_MS;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Listing details')).toBeInstanceOf(HTMLElement);
    expect(factory).toHaveBeenCalledTimes(3);
  });
});
