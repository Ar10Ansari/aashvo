import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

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
  notifyStackListeners();
}

function removeDialog(entry: DialogEntry): void {
  const index = stack.indexOf(entry);
  if (index !== -1) stack.splice(index, 1);
  if (stack.length === 0) window.removeEventListener('keydown', handleKeyDown);
  notifyStackListeners();
}

const stackListeners = new Set<() => void>();

function notifyStackListeners(): void {
  stackListeners.forEach((listener) => listener());
}

/** How many dialogs are open right now. */
export function openDialogCount(): number {
  return stack.length;
}

/**
 * Tells `listener` whenever a dialog opens or closes. The count can dip and recover inside
 * one render (a loading dialog replaced by the real one), so listeners should read it later,
 * not during the call. Returns the function that stops the notifications.
 */
export function subscribeToDialogStack(listener: () => void): () => void {
  stackListeners.add(listener);
  return () => {
    stackListeners.delete(listener);
  };
}

/**
 * Asks the top dialog to close, exactly as the Escape key does. Answers false when there
 * is no dialog or the top one must be answered first; a dialog may also decline in its own
 * `onClose` (unsaved changes), so callers should check the count afterwards.
 */
export function requestCloseTopDialog(): boolean {
  const top = stack[stack.length - 1];
  if (!top || !top.closeOnEscape()) return false;
  top.close();
  return true;
}

/** Length of the closing phase; handed to the "dialog motion" block in index.css as --dialog-exit. */
export const DIALOG_EXIT_MS = 240;

/** True when the owner already animated the element out (framer-motion leaves opacity inline). */
function fadedOut(el: HTMLElement): boolean {
  return el.style.opacity !== '' && Number(el.style.opacity) < 1;
}

/** True only when the browser positively reports that motion is welcome. */
function motionAllowed(): boolean {
  if (typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: no-preference)').matches === true;
}

/** Child indexes leading from `root` down to `el`, or null when `el` is not inside it. */
function pathFrom(root: Element, el: Element): number[] | null {
  const path: number[] = [];
  for (let node = el; node !== root;) {
    const parent = node.parentElement;
    if (!parent) return null;
    path.unshift(Array.prototype.indexOf.call(parent.children, node));
    node = parent;
  }
  return path;
}

/**
 * A sheet is a panel that sits on the bottom edge of a phone screen. Measured from layout
 * offsets, which ignore the transform of an entrance animation still in flight.
 */
function isSheet(panel: HTMLElement): boolean {
  if (window.innerWidth >= 640) return false;
  let bottom = panel.offsetHeight;
  for (let el: Element | null = panel; el instanceof HTMLElement; el = el.offsetParent) {
    bottom += el.offsetTop;
  }
  return bottom >= window.innerHeight - 1;
}

function follow(root: Element, path: number[]): Element | null {
  let node: Element | null = root;
  for (const index of path) node = node?.children[index] ?? null;
  return node;
}

/**
 * Attributes a copy must not carry: they would duplicate ids, or let a selector or a label
 * lookup land on the copy instead of the live page. State attributes (aria-selected,
 * aria-expanded and the like) stay, because styles key off them; the copy as a whole is
 * aria-hidden and inert, so none of them reaches assistive tech.
 */
const GHOST_STRIP = [
  'id',
  'data-testid',
  'role',
  'name',
  'for',
  'tabindex',
  'autofocus',
  'aria-modal',
  'aria-label',
  'aria-labelledby',
  'aria-describedby',
  'aria-controls',
];

interface ExitSnapshot {
  layer: HTMLElement;
  host: Element | null;
  panel: HTMLElement;
  sheet: boolean;
  scrolls: Map<Element, number>;
}

/**
 * Closing phase. Modals unmount the moment they are told to close, so the exit plays on a
 * lifeless copy of the overlay: no ids, roles or handlers, hidden from assistive tech and
 * from the pointer. index.css animates it; `done` runs once the copy is gone.
 */
function playExit({ layer, host, panel, sheet, scrolls }: ExitSnapshot, done: () => void): void {
  const ghost = layer.cloneNode(true) as HTMLElement;
  const ghostPanel = follow(ghost, pathFrom(layer, panel) ?? []) ?? ghost;
  for (const el of [ghost, ...Array.from(ghost.querySelectorAll('*'))]) {
    for (const name of GHOST_STRIP) el.removeAttribute(name);
    // Already decoded for the original; a lazy copy could paint blank for a frame.
    if (el instanceof HTMLImageElement) el.loading = 'eager';
    // A copied frame would load its page again, and copied media would start playing.
    if (el instanceof HTMLIFrameElement) {
      el.removeAttribute('src');
      el.removeAttribute('srcdoc');
    }
    if (el instanceof HTMLMediaElement) el.removeAttribute('autoplay');
  }
  ghost.style.setProperty('--dialog-exit', `${DIALOG_EXIT_MS}ms`);
  ghost.setAttribute('data-dialog-ghost', sheet ? 'sheet' : '');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('inert', '');
  ghostPanel.setAttribute('data-state', 'closing');
  (host?.isConnected ? host : document.body).appendChild(ghost);
  // A copy starts scrolled to the top; put every scroller back where the reader left it.
  for (const [el, top] of scrolls) {
    const path = pathFrom(layer, el);
    const twin = path && follow(ghost, path);
    if (twin) twin.scrollTop = top;
  }
  window.setTimeout(() => {
    ghost.remove();
    done();
  }, DIALOG_EXIT_MS);
}

/**
 * Modal behaviour for an overlay panel. While `open` it locks page scroll (ref-counted,
 * so stacked dialogs release it together), moves focus into the panel, keeps Tab inside
 * it, lets Escape close only the top dialog, and returns focus to the opener on close.
 *
 * Closing is immediate for the app: `onClose`, focus return and the stack all settle at
 * once, however the dialog was dismissed (Escape, backdrop, a close button). What lingers
 * for DIALOG_EXIT_MS is a visual closing phase, skipped when reduced motion is requested.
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

  // Before the first paint, so a sheet starts on its own entrance (index.css) instead of
  // starting the default one and switching part-way.
  useLayoutEffect(() => {
    const panel = ref.current;
    if (!open || !panel || !isSheet(panel)) return;
    panel.setAttribute('data-dialog-sheet', '');
    return () => panel.removeAttribute('data-dialog-sheet');
  }, [open, ref]);

  useEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    const opener = active instanceof HTMLElement && active !== document.body ? active : null;
    let measureSheet = () => {};
    const entry: DialogEntry = {
      panel: () => ref.current,
      close: () => {
        measureSheet();
        latest.current.onClose?.();
      },
      closeOnEscape: () => latest.current.closeOnEscape,
    };
    pushDialog(entry);
    lockScroll();
    const restoreLayer = raiseAboveOpenDialogs(entry);

    const panel = ref.current;
    // What the closing phase needs, gathered while the overlay is still in the page: once
    // it unmounts it has no layout left to measure.
    const layer = layerOf(panel) ?? panel;
    const host = layer?.parentElement ?? null;
    // Only an overlay gets a closing phase: a copy of an in-flow panel would shift the page.
    const floating = layer ? /^(fixed|absolute)$/.test(getComputedStyle(layer).position) : false;
    const scrolls = new Map<Element, number>();
    let sheet = false;
    measureSheet = () => {
      if (panel) sheet = isSheet(panel);
    };
    const trackScroll = (event: Event) => {
      const el = event.target;
      if (el instanceof Element) scrolls.set(el, el.scrollTop);
    };
    measureSheet();
    layer?.addEventListener('scroll', trackScroll, { capture: true, passive: true });
    layer?.addEventListener('pointerdown', measureSheet, { capture: true, passive: true });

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
      layer?.removeEventListener('scroll', trackScroll, { capture: true });
      layer?.removeEventListener('pointerdown', measureSheet, { capture: true });
      // The overlay left the page with its component: play the exit on a copy, and keep the
      // page locked until the copy has gone so a returning scrollbar cannot nudge the fade.
      // An overlay that is still in the page closes itself (or is animated by its owner).
      const gone = panel && layer && floating && !layer.isConnected;
      if (gone && !fadedOut(layer) && !fadedOut(panel) && motionAllowed()) {
        playExit({ layer, host, panel, sheet, scrolls }, unlockScroll);
      } else {
        unlockScroll();
      }
      restoreLayer();
      if (panel) {
        panel.removeAttribute('data-dialog-panel');
        if (addedTabIndex) panel.removeAttribute('tabindex');
      }
      if (opener?.isConnected) {
        opener.focus({ preventScroll: true });
      } else if (stack.length === 0) {
        // Nothing opened this dialog (a page that loaded straight into it) or its opener is
        // gone: keyboard and screen-reader focus go to the page's content, not to <body>.
        document.getElementById('main')?.focus({ preventScroll: true });
      }
    };
  }, [open, ref]);
}
