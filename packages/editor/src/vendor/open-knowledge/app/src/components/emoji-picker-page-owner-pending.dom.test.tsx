import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { PageIconWidget } from './PageHeaderWidgets';

const leaf = vi.hoisted(() => ({ gate: null as Promise<void> | null, loaded: 0 }));

vi.mock('@/components/emoji-picker', async () => {
  if (leaf.gate) await leaf.gate;
  leaf.loaded += 1;
  return {
    FrimousseEmojiPicker: ({ onSelect }: { onSelect: (emoji: string) => void }) => (
      <>
        <input type="search" aria-label="Search emoji" autoFocus />
        <button type="button" onClick={() => onSelect('🎉')}>
          Party
        </button>
      </>
    ),
  };
});

afterEach(cleanup);

test('closing the actual page icon popover during its first request keeps the icon and trigger focus', async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  leaf.gate = pending;
  const onCommit = vi.fn();
  const view = render(<PageIconWidget keyName="icon" value="📝" onCommit={onCommit} />);
  try {
    const trigger = screen.getByTestId('page-icon-preview');
    fireEvent.click(trigger);
    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.click(trigger);
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    trigger.focus();
    await act(async () => {
      release();
      await pending;
    });
    await waitFor(() => expect(leaf.loaded).toBe(1));
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect((screen.getByTestId('page-icon-widget') as HTMLInputElement).value).toBe('📝');
    expect(onCommit).not.toHaveBeenCalled();

    fireEvent.click(trigger);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('searchbox')));
    fireEvent.click(screen.getByRole('button', { name: 'Party' }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('🎉');
    expect((screen.getByTestId('page-icon-widget') as HTMLInputElement).value).toBe('🎉');
  } finally {
    release();
    leaf.gate = null;
    view.unmount();
  }
});
