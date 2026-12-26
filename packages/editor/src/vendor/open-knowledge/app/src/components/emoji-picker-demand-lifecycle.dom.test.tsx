import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createDeferredEmojiPicker } from './emoji-picker-demand';

function Picker({ onSelect }: { onSelect: (emoji: string) => void }) {
  return (
    <>
      <input type="search" aria-label="Search emoji" autoFocus />
      <button type="button" onClick={() => onSelect('🎉')}>
        Party
      </button>
    </>
  );
}

function deferred() {
  let resolve!: (value: typeof Picker) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<typeof Picker>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(cleanup);

describe('emoji picker module demand lifecycle', () => {
  test('creating the owner does not load and concurrent real mounts share a single request', async () => {
    const first = deferred();
    const load = vi.fn(() => first.promise);
    const Demand = createDeferredEmojiPicker(load);
    expect(load).not.toHaveBeenCalled();
    render(
      <StrictMode>
        <Demand onSelect={vi.fn()} onCancel={vi.fn()} />
        <Demand onSelect={vi.fn()} onCancel={vi.fn()} />
      </StrictMode>,
    );
    expect(screen.getAllByRole('status')).toHaveLength(2);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    await act(async () => {
      first.resolve(Picker);
      await first.promise;
    });
    expect(screen.getAllByRole('searchbox')).toHaveLength(2);
    expect(load).toHaveBeenCalledTimes(1);
  });

  test('closing before resolution does not remount or steal focus and reopening uses the cache', async () => {
    const first = deferred();
    const load = vi.fn(() => first.promise);
    const Demand = createDeferredEmojiPicker(load);
    const onSelect = vi.fn();
    const onCancel = vi.fn();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    try {
      const view = render(<Demand onSelect={onSelect} onCancel={onCancel} />);
      await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
      view.unmount();
      outside.focus();
      await act(async () => {
        first.resolve(Picker);
        await first.promise;
      });
      expect(screen.queryByRole('searchbox')).toBeNull();
      expect(document.activeElement).toBe(outside);
      expect(onSelect).not.toHaveBeenCalled();
      expect(onCancel).not.toHaveBeenCalled();

      render(<Demand onSelect={onSelect} onCancel={onCancel} />);
      expect(screen.getByRole('searchbox')).toBeTruthy();
      expect(load).toHaveBeenCalledTimes(1);
    } finally {
      outside.remove();
    }
  });

  test('a failed request exposes retry and a fresh request can recover', async () => {
    const first = deferred();
    const second = deferred();
    const load = vi.fn(() => second.promise).mockImplementationOnce(() => first.promise);
    const Demand = createDeferredEmojiPicker(load);
    const onSelect = vi.fn();
    const onCancel = vi.fn();
    render(<Demand onSelect={onSelect} onCancel={onCancel} />);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    await act(async () => {
      first.reject(new Error('module load failed'));
      await first.promise.catch(() => {});
    });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(screen.getByRole('status')).toBeTruthy();
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await act(async () => {
      second.resolve(Picker);
      await second.promise;
    });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Party' }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('🎉');
    expect(onCancel).not.toHaveBeenCalled();
  });

  test('cancelling the failure delegates to the current owner without selecting or retrying', async () => {
    const first = deferred();
    const load = vi.fn(() => first.promise);
    const Demand = createDeferredEmojiPicker(load);
    const onSelect = vi.fn();
    const onCancel = vi.fn();
    render(<Demand onSelect={onSelect} onCancel={onCancel} />);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    await act(async () => {
      first.reject(new Error('module load failed'));
      await first.promise.catch(() => {});
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(1);
  });

  test('resolution after an owner changes selection never uses stale callbacks', async () => {
    const first = deferred();
    const load = vi.fn(() => first.promise);
    const Demand = createDeferredEmojiPicker(load);
    const prior = vi.fn();
    const current = vi.fn();
    const view = render(<Demand onSelect={prior} onCancel={vi.fn()} />);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    view.rerender(<Demand onSelect={current} onCancel={vi.fn()} />);
    await act(async () => {
      first.resolve(Picker);
      await first.promise;
    });
    fireEvent.click(screen.getByRole('button', { name: 'Party' }));
    expect(prior).not.toHaveBeenCalled();
    expect(current).toHaveBeenCalledExactlyOnceWith('🎉');
    expect(load).toHaveBeenCalledTimes(1);
  });
});
