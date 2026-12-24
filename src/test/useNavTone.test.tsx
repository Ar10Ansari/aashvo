import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useNavTone } from '../hooks/useNavTone';

/** A controllable stand-in: the test decides which sections cover the top edge. */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  observed = new Set<Element>();
  disconnected = false;

  constructor(
    private readonly callback: IntersectionObserverCallback,
    public readonly options?: IntersectionObserverInit,
  ) {
    FakeIntersectionObserver.instances.push(this);
  }

  observe(target: Element) {
    this.observed.add(target);
  }
  unobserve(target: Element) {
    this.observed.delete(target);
  }
  disconnect() {
    this.disconnected = true;
    this.observed.clear();
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  /** Report that `target` does or does not cover the observed line. */
  report(target: Element, isIntersecting: boolean) {
    this.callback(
      [{ target, isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

const addDarkSection = () => {
  const section = document.createElement('section');
  section.setAttribute('data-nav-tone', 'dark');
  document.body.appendChild(section);
  return section;
};

const theObserver = () => {
  expect(FakeIntersectionObserver.instances).toHaveLength(1);
  return FakeIntersectionObserver.instances[0];
};

// src/test/setup.ts installs its stand-in as a writable but non-configurable property, so it
// is swapped by assignment here (vi.stubGlobal would try to redefine it and throw).
const installObserver = (value: unknown) => {
  window.IntersectionObserver = value as typeof IntersectionObserver;
};

describe('useNavTone', () => {
  const original = window.IntersectionObserver;

  beforeEach(() => {
    FakeIntersectionObserver.instances = [];
    installObserver(FakeIntersectionObserver);
  });

  afterEach(() => {
    installObserver(original);
    document.body.innerHTML = '';
  });

  it('starts light and watches every dark section along the top edge of the viewport', () => {
    const story = addDarkSection();
    const footer = addDarkSection();
    const light = document.createElement('section');
    document.body.appendChild(light);

    const { result } = renderHook(() => useNavTone());

    expect(result.current).toBe('light');
    const observer = theObserver();
    expect([...observer.observed]).toEqual([story, footer]);
    // A line at y=0 that never depends on the window height: no rebuild is needed on resize.
    expect(observer.options?.rootMargin).toBe('0px 0px -100% 0px');
  });

  it('turns dark while a dark section covers the top edge and light again when it leaves', () => {
    const story = addDarkSection();
    const { result } = renderHook(() => useNavTone());
    const observer = theObserver();

    act(() => observer.report(story, true));
    expect(result.current).toBe('dark');

    act(() => observer.report(story, false));
    expect(result.current).toBe('light');
  });

  it('stays dark until the last dark section has left', () => {
    const story = addDarkSection();
    const footer = addDarkSection();
    const { result } = renderHook(() => useNavTone());
    const observer = theObserver();

    act(() => {
      observer.report(story, true);
      observer.report(footer, true);
    });
    act(() => observer.report(story, false));
    expect(result.current).toBe('dark');

    act(() => observer.report(footer, false));
    expect(result.current).toBe('light');
  });

  it('starts watching a dark section that mounts later', async () => {
    renderHook(() => useNavTone());
    const observer = theObserver();
    expect(observer.observed.size).toBe(0);

    const late = addDarkSection();

    await waitFor(() => expect(observer.observed.has(late)).toBe(true));
  });

  it('forgets a dark section that is removed while the bar is over it', async () => {
    const story = addDarkSection();
    const { result } = renderHook(() => useNavTone());
    const observer = theObserver();
    act(() => observer.report(story, true));
    expect(result.current).toBe('dark');

    story.remove();

    await waitFor(() => expect(result.current).toBe('light'));
  });

  it('disconnects its observer on unmount', () => {
    addDarkSection();
    const { unmount } = renderHook(() => useNavTone());
    const observer = theObserver();

    unmount();

    expect(observer.disconnected).toBe(true);
  });

  it('stays light, without throwing, where IntersectionObserver does not exist', () => {
    installObserver(undefined);
    addDarkSection();

    const { result } = renderHook(() => useNavTone());

    expect(result.current).toBe('light');
  });
});
