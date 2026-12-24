import { useEffect, useRef, type RefObject } from 'react';

export interface UseDialogOptions {
  /** Whether the dialog is showing. Defaults to true, for dialogs that mount only while open. */
  open?: boolean;
  /** Called when the user presses Escape while this is the top dialog. */
  onClose?: () => void;
  /** Set to false for dialogs that must be answered (the Escape key is then ignored). */
  closeOnEscape?: boolean;
  /** Element to focus on open. Defaults to the panel itself. */
  initialFocusRef?: RefObject<HTMLElement | null>;
}

interface DialogEntry {
  panel: () => HTMLElement | null;
  close: () => void;
  closeOnEscape: () => boolean;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/** Open dialogs, oldest first. Only the last entry reacts to the keyboard. */
const stack: DialogEntry[] = [];
let scrollLocks = 0;

function lockScroll(): void {
  scrollLocks += 1;
  if (scrollLocks > 1) return;
  const html = document.documentElement;
  // Width of the scrollbar that is about to disappear; index.css pads <html> by it.
  const gap = Math.max(0, window.innerWidth - html.clientWidth);
  html.style.setProperty('--scroll-lock-gap', `${gap}px`);
  html.classList.add('scroll-locked');
}

function unlockScroll(): void {
  if (scrollLocks === 0) return;
  scrollLocks -= 1;
  if (scrollLocks > 0) return;
  const html = document.documentElement;
  html.classList.remove('scroll-locked');
  html.style.removeProperty('--scroll-lock-gap');
}

function focusableIn(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.closest('[hidden], [inert]'),
  );
}

/** The overlay a panel paints in: the panel itself or its nearest fixed-position ancestor. */
function layerOf(panel: HTMLElement | null): HTMLElement | null {
  for (let el = panel; el && el !== document.body; el = el.parentElement) {
    if (getComputedStyle(el).position === 'fixed') return el;
  }
  return null;
}

/**
 * Overlays share one z-index, so DOM order would decide which one paints on top. This
 * lifts the newest dialog above every dialog already open, so paint order follows open
 * order (a sign-in dialog opened from another dialog must not appear underneath it).
 * Returns a function that undoes the change.
 */
function raiseAboveOpenDialogs(entry: DialogEntry): () => void {
  const layer = layerOf(entry.panel());
  const zIndexOf = (el: HTMLElement) => Number.parseInt(getComputedStyle(el).zIndex, 10) || 0;
  let below: number | null = null;
  for (const other of stack) {
    const otherLayer = other === entry ? null : layerOf(other.panel());
    if (otherLayer) below = Math.max(below ?? 0, zIndexOf(otherLayer));
  }
  if (!layer || below === null || zIndexOf(layer) > below) return () => {};
  const previous = layer.style.zIndex;
  layer.style.zIndex = String(below + 1);
  return () => {
    layer.style.zIndex = previous;
  };
}

/** One listener for every dialog: it only ever acts for the top of the stack. */
function handleKeyDown(event: KeyboardEvent): void {
  const top = stack[stack.length - 1];
  if (!top || event.isComposing) return;

  if (event.key === 'Escape') {
    // A control inside the dialog (a menu, a combobox) may have used Escape already.
    if (event.defaultPrevented || !top.closeOnEscape()) return;
    event.preventDefault();
    top.close();
    return;
  }

  if (event.key !== 'Tab') return;
  const panel = top.panel();
  if (!panel) return;
  const focusable = focusableIn(panel);
  if (focusable.length === 0) {
    event.preventDefault();
    panel.focus({ preventScroll: true });
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  const outside = !panel.contains(active);
  if (event.shiftKey && (active === first || active === panel || outside)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || outside)) {
    event.preventDefault();
    first.focus();
  }
}

function pushDialog(entry: DialogEntry): void {
  // On window, not document: every key press bubbles this far, including one dispatched
  // at the window itself, which a document listener would never see.
  if (stack.length === 0) window.addEventListener('keydown', handleKeyDown);
  stack.push(entry);
}

function removeDialog(entry: DialogEntry): void {
  const index = stack.indexOf(entry);
  if (index !== -1) stack.splice(index, 1);
  if (stack.length === 0) window.removeEventListener('keydown', handleKeyDown);
}

/**
 * Modal behaviour for an overlay panel. While `open` it locks page scroll (ref-counted,
 * so stacked dialogs release it together), moves focus into the panel, keeps Tab inside
 * it, lets Escape close only the top dialog, and returns focus to the opener on close.
 *
 * Give the panel `role="dialog"`, `aria-modal="true"` and a label; pass its ref here.
 */
export function useDialog(
  ref: RefObject<HTMLElement | null>,
  { open = true, onClose, closeOnEscape = true, initialFocusRef }: UseDialogOptions = {},
): void {
  // Latest values are read through refs so a new callback never re-runs the effect
  // below (which would move focus again).
  const latest = useRef({ onClose, closeOnEscape, initialFocusRef });
  useEffect(() => {
    latest.current = { onClose, closeOnEscape, initialFocusRef };
  });

  useEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    const opener = active instanceof HTMLElement && active !== document.body ? active : null;
    const entry: DialogEntry = {
      panel: () => ref.current,
      close: () => latest.current.onClose?.(),
      closeOnEscape: () => latest.current.closeOnEscape,
    };
    pushDialog(entry);
    lockScroll();
    const restoreLayer = raiseAboveOpenDialogs(entry);

    const panel = ref.current;
    let addedTabIndex = false;
    if (panel) {
      panel.setAttribute('data-dialog-panel', '');
      if (!panel.hasAttribute('tabindex')) {
        panel.setAttribute('tabindex', '-1');
        addedTabIndex = true;
      }
      const target = latest.current.initialFocusRef?.current;
      if (target) target.focus({ preventScroll: true });
      else if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    }

    return () => {
      removeDialog(entry);
      unlockScroll();
      restoreLayer();
      if (panel) {
        panel.removeAttribute('data-dialog-panel');
        if (addedTabIndex) panel.removeAttribute('tabindex');
      }
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open, ref]);
}
