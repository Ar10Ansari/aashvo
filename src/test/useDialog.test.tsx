import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { useRef, useState, type ReactNode } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { useDialog, DIALOG_EXIT_MS } from '../hooks/useDialog';

interface PanelProps {
  name: string;
  onClose: () => void;
  closeOnEscape?: boolean;
  focusFirst?: boolean;
  children?: ReactNode;
}

const Panel = ({ name, onClose, closeOnEscape, focusFirst, children }: PanelProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  useDialog(ref, { onClose, closeOnEscape, initialFocusRef: focusFirst ? firstRef : undefined });
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={name}>
      <button ref={firstRef} type="button">
        {name} first
      </button>
      {children}
      <button type="button" onClick={onClose}>
        Close {name}
      </button>
    </div>
  );
};

const Host = ({ lockedOuter = false, focusFirst = false }) => {
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOuter(true)}>
        Open outer
      </button>
      {outer && (
        <Panel
          name="outer"
          onClose={() => setOuter(false)}
          closeOnEscape={!lockedOuter}
          focusFirst={focusFirst}
        >
          <button type="button" onClick={() => setInner(true)}>
            Open inner
          </button>
        </Panel>
      )}
      {inner && <Panel name="inner" onClose={() => setInner(false)} />}
    </>
  );
};

const pressKey = (key: string, shiftKey = false) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, shiftKey });

const open = (label: string) => {
  const button = screen.getByRole('button', { name: label });
  button.focus();
  fireEvent.click(button);
  return button;
};

const isLocked = () => document.documentElement.classList.contains('scroll-locked');

afterEach(cleanup);

describe('useDialog', () => {
  it('lets Escape close only the top dialog', () => {
    render(<Host />);
    open('Open outer');
    open('Open inner');

    pressKey('Escape');
    expect(screen.queryByRole('dialog', { name: 'inner' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'outer' })).toBeDefined();

    pressKey('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ignores Escape when closeOnEscape is false', () => {
    render(<Host lockedOuter />);
    open('Open outer');
    pressKey('Escape');
    expect(screen.getByRole('dialog', { name: 'outer' })).toBeDefined();
  });

  it('keeps the page scroll-locked until the last dialog closes', () => {
    render(<Host />);
    expect(isLocked()).toBe(false);
    open('Open outer');
    open('Open inner');
    expect(isLocked()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Close inner' }));
    expect(isLocked()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Close outer' }));
    expect(isLocked()).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--scroll-lock-gap')).toBe('');
  });

  it('releases the scroll lock when a dialog unmounts while open', () => {
    const { unmount } = render(<Host />);
    open('Open outer');
    expect(isLocked()).toBe(true);
    unmount();
    expect(isLocked()).toBe(false);
  });

  it('moves focus into the panel and returns it to the opener on close', () => {
    render(<Host />);
    const opener = open('Open outer');
    const outer = screen.getByRole('dialog', { name: 'outer' });
    expect(document.activeElement).toBe(outer);

    const innerOpener = open('Open inner');
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'inner' }));

    pressKey('Escape');
    expect(document.activeElement).toBe(innerOpener);

    pressKey('Escape');
    expect(document.activeElement).toBe(opener);
  });

  it('focuses initialFocusRef when one is given', () => {
    render(<Host focusFirst />);
    open('Open outer');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'outer first' }));
  });

  it('keeps Tab inside the top dialog', () => {
    render(<Host />);
    open('Open outer');
    const first = screen.getByRole('button', { name: 'outer first' });
    const last = screen.getByRole('button', { name: 'Close outer' });

    pressKey('Tab', true);
    expect(document.activeElement).toBe(last);
    pressKey('Tab');
    expect(document.activeElement).toBe(first);

    // Focus that escapes to the page behind is pulled back in.
    screen.getByRole('button', { name: 'Open outer' }).focus();
    pressKey('Tab');
    expect(document.activeElement).toBe(first);
  });
});

/** An overlay shaped like the real modals: a fixed backdrop that closes on click, panel inside. */
const Sheet = ({ onClose }: { onClose: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, { onClose });
  return (
    <div data-testid="backdrop" style={{ position: 'fixed', zIndex: 50 }} onClick={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <h2 id="sheet-title">Sheet</h2>
        <button type="button" data-testid="sheet-close" onClick={onClose}>
          Close sheet
        </button>
      </div>
    </div>
  );
};

const SheetHost = () => {
  const [shown, setShown] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setShown(true)}>
        Open sheet
      </button>
      {shown && <Sheet onClose={() => setShown(false)} />}
    </>
  );
};

const ghost = () => document.querySelector<HTMLElement>('[data-dialog-ghost]');

describe('useDialog closing phase', () => {
  const realMatchMedia = window.matchMedia;
  /** Answers every media query; `motion` decides the reduced-motion pair. */
  const preferMotion = (motion: boolean) => {
    window.matchMedia = ((query: string) => ({
      ...realMatchMedia(query),
      matches: query.includes('no-preference') ? motion : !motion,
    })) as typeof window.matchMedia;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    preferMotion(true);
  });

  afterEach(() => {
    cleanup();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    window.matchMedia = realMatchMedia;
  });

  const dismiss = {
    'a close button': () => fireEvent.click(screen.getByRole('button', { name: 'Close sheet' })),
    Escape: () => pressKey('Escape'),
    'the backdrop': () => fireEvent.click(screen.getByTestId('backdrop')),
  };

  it.each(Object.keys(dismiss) as (keyof typeof dismiss)[])(
    'closes at once on %s and plays the exit on a copy',
    (how) => {
      render(<SheetHost />);
      const opener = open('Open sheet');
      dismiss[how]();

      // The app sees an ordinary, immediate close.
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(opener);

      // What is left is a copy nothing can reach, with its panel in the closing state.
      const copy = ghost();
      expect(copy?.getAttribute('aria-hidden')).toBe('true');
      expect(copy?.hasAttribute('inert')).toBe(true);
      expect(copy?.querySelector('[data-state="closing"]')?.textContent).toContain('Sheet');
      expect(isLocked()).toBe(true);

      vi.advanceTimersByTime(DIALOG_EXIT_MS);
      expect(ghost()).toBeNull();
      expect(isLocked()).toBe(false);
    },
  );

  it('strips ids, test ids, roles and labels from the copy', () => {
    render(<SheetHost />);
    open('Open sheet');
    pressKey('Escape');
    expect(document.getElementById('sheet-title')).toBeNull();
    expect(screen.queryByTestId('sheet-close')).toBeNull();
    expect(
      ghost()?.querySelector('[role], [aria-labelledby], [aria-modal], [tabindex]'),
    ).toBeNull();
  });

  it('does not reload frames or restart media in the copy', () => {
    render(<SheetHost />);
    open('Open sheet');
    const live = screen.getByRole('dialog');
    const frame = document.createElement('iframe');
    frame.setAttribute('src', 'about:blank');
    frame.setAttribute('tabindex', '-1');
    const clip = document.createElement('video');
    clip.setAttribute('autoplay', '');
    live.append(frame, clip);
    pressKey('Escape');
    expect(ghost()?.querySelector('iframe')?.hasAttribute('src')).toBe(false);
    expect(ghost()?.querySelector('video')?.hasAttribute('autoplay')).toBe(false);
  });

  it('closes instantly, with no copy, when reduced motion is requested', () => {
    preferMotion(false);
    render(<SheetHost />);
    open('Open sheet');
    pressKey('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(ghost()).toBeNull();
    expect(isLocked()).toBe(false);
  });

  it('lets Escape close the next dialog while the first is still fading', () => {
    render(
      <>
        <SheetHost />
        <SheetHost />
      </>,
    );
    for (const opener of screen.getAllByRole('button', { name: 'Open sheet' })) {
      fireEvent.click(opener);
    }
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
    pressKey('Escape');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    pressKey('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelectorAll('[data-dialog-ghost]')).toHaveLength(2);
    vi.advanceTimersByTime(DIALOG_EXIT_MS);
    expect(ghost()).toBeNull();
    expect(isLocked()).toBe(false);
  });

  it('makes no copy of a panel that is laid out in the page flow', () => {
    // Appending a copy of an in-flow panel would push the page around while it fades.
    render(<Host />);
    open('Open outer');
    pressKey('Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(ghost()).toBeNull();
    expect(isLocked()).toBe(false);
  });

  it('leaves an overlay that stays in the page to its owner', () => {
    // Stands in for a panel its owner keeps mounted (or animates out itself).
    const Kept = () => {
      const [shown, setShown] = useState(true);
      const ref = useRef<HTMLDivElement>(null);
      useDialog(ref, { open: shown, onClose: () => setShown(false) });
      return <div ref={ref} role="dialog" aria-modal="true" aria-label="kept" hidden={!shown} />;
    };
    render(<Kept />);
    expect(isLocked()).toBe(true);
    pressKey('Escape');
    expect(ghost()).toBeNull();
    expect(isLocked()).toBe(false);
  });
});
