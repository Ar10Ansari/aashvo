import { describe, it, expect, afterEach } from 'vitest';
import { useRef, useState, type ReactNode } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { useDialog } from '../hooks/useDialog';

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
