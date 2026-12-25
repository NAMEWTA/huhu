import { cleanup, render } from '@testing-library/react';
import { Editor } from '@tiptap/core';
import { EditorContent } from '@tiptap/react';
import { afterEach, expect, test, vi } from 'vitest';

const delayed = vi.hoisted(() => {
  let unblock!: () => void;
  return {
    armed: false,
    calls: 0,
    barrier: new Promise<void>((resolve) => {
      unblock = resolve;
    }),
    release: () => unblock(),
  };
});
vi.mock('@inkeep/open-knowledge-core/search/workspace-search', async (original) => {
  delayed.calls++;
  if (delayed.armed) await delayed.barrier;
  return original<typeof import('@inkeep/open-knowledge-core/search/workspace-search')>();
});
afterEach(() => {
  delayed.release();
  cleanup();
  vi.unstubAllGlobals();
});

test('a real composer keeps the current editor and filters the latest query when the first rank chunk outlives Escape and reopen', async () => {
  const { composerMentionExtensions, composerMentionSuggestionKey } =
    await import('./composer-mention');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown) => {
      const pages = ['alpha', 'beta'].map((docName) => ({
        docName,
        title: docName.toUpperCase(),
        docExt: '.md',
        size: 1,
        modified: '2026-01-01T00:00:00.000Z',
      }));
      return Response.json(String(input).includes('/api/pages') ? { pages } : { documents: [] });
    }),
  );
  const editor = new Editor({ extensions: composerMentionExtensions(), content: '<p></p>' });
  render(<EditorContent editor={editor} />);
  try {
    editor.commands.focus('end');
    editor.commands.insertContent('@');
    const choices = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    await vi.waitFor(() => expect(choices().length).toBe(2));
    expect(delayed.calls).toBe(0);
    delayed.armed = true;
    editor.commands.insertContent('alp');
    await vi.waitFor(() => expect(delayed.calls).toBe(1));
    expect(editor.state.doc.textContent).toBe('@alp');
    await vi.waitFor(() => expect(choices()).toHaveLength(0));
    const plugin = composerMentionSuggestionKey.get(editor.state)!;
    plugin.props.handleKeyDown?.call(
      plugin,
      editor.view,
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(composerMentionSuggestionKey.getState(editor.state).active).toBe(false);
    editor.commands.insertContent(' @bet');
    delayed.release();
    await vi.waitFor(() => expect(choices().map((el) => el.textContent)).toHaveLength(1));
    expect(choices()[0]?.textContent).toContain('BETA');
    expect(composerMentionSuggestionKey.getState(editor.state).query).toBe('bet');
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    expect(plugin.props.handleKeyDown?.call(plugin, editor.view, enter)).toBe(true);
    const mentioned: string[] = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'composerMention') mentioned.push(String(node.attrs.path));
    });
    expect(mentioned).toEqual(['beta.md']);
    expect(editor.state.doc.textContent).toContain('@alp');
  } finally {
    delayed.release();
    editor.destroy();
  }
});

test('selecting the real unresolved WikiLink row inserts the exact typed target once', async () => {
  const { sharedExtensions } = await import('../extensions/shared');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown) =>
      Response.json(String(input).includes('/api/pages') ? { pages: [] } : { documents: [] }),
    ),
  );
  const editor = new Editor({ extensions: sharedExtensions, content: '<p></p>' });
  render(<EditorContent editor={editor} />);
  try {
    editor.commands.focus('end');
    editor.commands.insertContent('[[r21-unresolved-target');
    const option = await vi.waitFor(() => {
      const target = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((el) =>
        el.textContent?.includes('Insert unresolved link'),
      );
      expect(target).toBeDefined();
      return target!;
    });
    option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    const targets: string[] = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'wikiLink') targets.push(String(node.attrs.target));
    });
    expect(targets).toEqual(['r21-unresolved-target']);
    expect(editor.state.doc.textContent).not.toContain('[[');
  } finally {
    editor.destroy();
  }
});
