import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHUNK_RELOAD_KEY,
  CHUNK_RELOAD_WINDOW_MS,
  installChunkReloadGuard,
} from '../utils/chunkReload';
import { createRetryingLoader } from '../utils/lazyWithRetry';

function firePreloadError(): Event {
  const event = new Event('vite:preloadError', { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

describe('installChunkReloadGuard', () => {
  let uninstall: () => void = () => {};

  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    uninstall();
    vi.restoreAllMocks();
  });

  it('reloads once and cancels the event when a chunk fails to preload', () => {
    const reload = vi.fn();
    uninstall = installChunkReloadGuard({ reload, now: () => 1_000_000 });

    const event = firePreloadError();

    expect(reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe('1000000');
  });

  it('does not reload again inside the window, so a real outage cannot loop', () => {
    const reload = vi.fn();
    let clock = 1_000_000;
    uninstall = installChunkReloadGuard({ reload, now: () => clock });

    firePreloadError();
    clock += CHUNK_RELOAD_WINDOW_MS - 1;
    const second = firePreloadError();

    expect(reload).toHaveBeenCalledTimes(1);
    // Left uncancelled so Vite rethrows and the error boundary can show it.
    expect(second.defaultPrevented).toBe(false);
  });

  it('survives a reload: the timestamp in sessionStorage blocks a second one', () => {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(1_000_000));
    const reload = vi.fn();
    uninstall = installChunkReloadGuard({ reload, now: () => 1_000_500 });

    firePreloadError();

    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads again once the window has passed', () => {
    const reload = vi.fn();
    let clock = 1_000_000;
    uninstall = installChunkReloadGuard({ reload, now: () => clock });

    firePreloadError();
    clock += CHUNK_RELOAD_WINDOW_MS;
    firePreloadError();

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('does not throw or loop when sessionStorage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const reload = vi.fn();
    uninstall = installChunkReloadGuard({ reload });

    expect(() => firePreloadError()).not.toThrow();
    expect(() => firePreloadError()).not.toThrow();
    // The attempt cannot be recorded, so reloading could never be bounded.
    expect(reload).not.toHaveBeenCalled();
  });

  it('ignores a corrupt or future timestamp instead of blocking recovery', () => {
    const reload = vi.fn();
    uninstall = installChunkReloadGuard({ reload, now: () => 1_000_000 });

    sessionStorage.setItem(CHUNK_RELOAD_KEY, 'not-a-number');
    firePreloadError();
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(9_000_000));
    firePreloadError();

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('stops listening once uninstalled', () => {
    const reload = vi.fn();
    installChunkReloadGuard({ reload })();

    firePreloadError();

    expect(reload).not.toHaveBeenCalled();
  });
});

describe('createRetryingLoader', () => {
  it('retries a failed import once and resolves with the second result', async () => {
    const factory = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('chunk missing'))
      .mockResolvedValueOnce('module');
    const load = createRetryingLoader(factory);

    await expect(load()).resolves.toBe('module');
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('shares one in-flight import and keeps a successful result', async () => {
    const factory = vi.fn<() => Promise<string>>().mockResolvedValue('module');
    const load = createRetryingLoader(factory);

    await expect(Promise.all([load(), load()])).resolves.toEqual(['module', 'module']);
    await load();
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('is not stuck on a cached rejection: a later call imports again', async () => {
    const failure = new Error('chunk missing');
    const factory = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce('module');
    const load = createRetryingLoader(factory);

    await expect(load()).rejects.toBe(failure);
    expect(factory).toHaveBeenCalledTimes(2);

    await expect(load()).resolves.toBe('module');
    expect(factory).toHaveBeenCalledTimes(3);
  });
});
