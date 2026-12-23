import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { LegalInfoModal } from '../components/legal/LegalInfoModal';

const Host = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open legal
      </button>
      <LegalInfoModal isOpen={open} onClose={() => setOpen(false)} initialTab="terms" />
    </>
  );
};

const focusableIn = (dialog: HTMLElement) =>
  Array.from(dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));

describe('LegalInfoModal focus management', () => {
  it('moves focus into the dialog on open and returns it to the opener on close', () => {
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Open legal' });
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(dialog);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('keeps Tab and Shift+Tab inside the dialog', () => {
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: 'Open legal' }));
    const dialog = screen.getByRole('dialog');
    const items = focusableIn(dialog);
    const first = items[0];
    const last = items[items.length - 1];
    expect(items.length).toBeGreaterThan(1);

    // From the dialog container, Shift+Tab wraps to the last control.
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Tab on the last control wraps to the first; Shift+Tab on the first wraps back.
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Focus that escaped the dialog is pulled back in.
    (document.body as HTMLElement).focus();
    screen.getByRole('button', { name: 'Open legal' }).focus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
  });
});
