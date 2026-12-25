import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Editor } from '@tiptap/core';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { EmojiInsertPopover } from '@/editor/components/EmojiInsertPopover';
import { sharedExtensions } from '@/editor/extensions/shared';
import { openEmojiPickerForEditor } from '@/editor/slash-command/emoji-picker-event';
import { PageIconWidget } from './PageHeaderWidgets';

const leaf = vi.hoisted(() => ({ evaluations: 0, loaded: 0, gate: null as Promise<void> | null }));

vi.mock('@/components/emoji-picker', async () => {
  leaf.evaluations += 1;
  if (leaf.gate) await leaf.gate;
  leaf.loaded += 1;
  return {
    FrimousseEmojiPicker: ({ onSelect }: { onSelect: (emoji: string) => void }) => (
      <>
        <input type="search" aria-label="Search emoji" autoFocus />
        <button type="button" onClick={() => onSelect('🚀')}>
          Rocket
        </button>
      </>
    ),
  };
});

afterEach(cleanup);

describe('real emoji picker owners', () => {
  test('closed editor and frontmatter controls have not evaluated the picker leaf', () => {
    render(
      <>
        <EmojiInsertPopover />
        <PageIconWidget keyName="icon" value="📝" onCommit={vi.fn()} />
      </>,
    );
    expect(screen.getByTestId('page-icon-widget')).toBeTruthy();
    expect(screen.queryByTestId('emoji-picker-anchor')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(leaf.evaluations).toBe(0);
  });

  test('destroying the actual editor while its picker is pending cannot reveal stale content or steal focus', async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    leaf.gate = pending;
    const element = document.createElement('div');
    const outside = document.createElement('button');
    document.body.append(element, outside);
    const editor = new Editor({
      element,
      extensions: sharedExtensions,
      editable: true,
      content: '<p>untouched</p>',
    });
    const view = render(<EmojiInsertPopover />);
    try {
      act(() => openEmojiPickerForEditor({ editor }));
      await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
      expect(screen.getByTestId('emoji-picker-anchor')).toBeTruthy();
      expect(screen.queryByRole('searchbox')).toBeNull();
      await waitFor(() => expect(leaf.evaluations).toBe(1));
      act(() => editor.destroy());
      await waitFor(() => expect(screen.queryByTestId('emoji-picker-anchor')).toBeNull());
      outside.focus();
      await act(async () => {
        release();
        await pending;
      });
      await waitFor(() => expect(leaf.loaded).toBe(1));
      expect(screen.queryByRole('searchbox')).toBeNull();
      expect(document.activeElement).toBe(outside);
    } finally {
      release();
      leaf.gate = null;
      view.unmount();
      if (!editor.isDestroyed) editor.destroy();
      element.remove();
      outside.remove();
    }
  });

  test('explicit editor and page icon openings share the leaf and commit to their original owners', async () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    const editor = new Editor({
      element,
      extensions: sharedExtensions,
      editable: true,
      content: '<p>before after</p>',
    });
    editor.commands.setTextSelection(1 + 'before'.length);
    const commitIcon = vi.fn();
    const view = render(
      <>
        <EmojiInsertPopover />
        <PageIconWidget keyName="icon" value="📝" onCommit={commitIcon} />
      </>,
    );
    try {
      act(() => openEmojiPickerForEditor({ editor }));
      await waitFor(() => {
        expect(document.activeElement).toBe(screen.getByRole('searchbox'));
      });
      fireEvent.click(screen.getByRole('button', { name: 'Rocket' }));
      await waitFor(() => expect(editor.state.doc.textContent).toBe('before🚀 after'));
      expect(commitIcon).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByTestId('emoji-picker-anchor')).toBeNull());

      fireEvent.click(screen.getByTestId('page-icon-preview'));
      await waitFor(() => {
        expect(document.activeElement).toBe(screen.getByRole('searchbox'));
      });
      fireEvent.click(screen.getByRole('button', { name: 'Rocket' }));
      expect(commitIcon).toHaveBeenCalledExactlyOnceWith('🚀');
      expect((screen.getByTestId('page-icon-widget') as HTMLInputElement).value).toBe('🚀');
      expect(editor.state.doc.textContent).toBe('before🚀 after');
      expect(leaf.evaluations).toBe(1);
    } finally {
      view.unmount();
      editor.destroy();
      element.remove();
    }
  });
});
