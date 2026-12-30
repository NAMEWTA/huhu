import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Editor } from '@tiptap/core';
import Collaboration from '@tiptap/extension-collaboration';
import { EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { initProseMirrorDoc } from '@tiptap/y-tiptap';
import { expect, test, vi } from 'vitest';
import * as Y from 'yjs';
import { ConfigContext, type ConfigContextValue } from '@/lib/config-context';
import { documentHistory } from '../document-history';
import { getSharedMarkdownManager } from '../utils/md-singleton';
import { RawMdxFallback } from './raw-mdx-fallback';
import { createViewOwner } from '../../../../../../rich/view-owner';
import { rawMdxView } from './raw-mdx-view-runtime';

const network = vi.hoisted(() => {
  const gate = () => {
    let resolve!: () => void;
    let reject!: (cause: Error) => void;
    const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
  };
  return { requests: 0, gates: [gate(), gate()] };
});
vi.mock('./raw-mdx-view-runtime', async () => {
  const { createViewOwner } = await import('../../../../../../rich/view-owner');
  return {
    rawMdxView: createViewOwner(async () => {
      const n = network.requests++;
      if (!network.gates[n]) throw new Error('unsolicited third request');
      await network.gates[n].promise;
      return (await import('./RawMdxFallbackCMView')).RawMdxFallbackView;
    }),
  };
});

const config: ConfigContextValue = {
  userBinding: null, userSynced: false, projectBinding: null, projectLocalBinding: null,
  okignoreBinding: null, okignoreSynced: false, userConfig: null, projectConfig: null,
  projectLocalConfig: null, projectSynced: false, projectLocalSynced: false, merged: null,
};
const bad = 'text </Bar> more';

test('bounded native transfer is deduplicated and only the explicit retry after a failure can start it again', async () => {
  let n = 0;
  const gate = Promise.withResolvers<void>();
  const view = () => null;
  const owner = createViewOwner(async () => {
    if (++n === 1) throw Error("test-only offline");
    await gate.promise;
    return view;
  });
  expect(owner.get().state).toBe('cold');
  owner.begin();
  const observed = owner.request();
  owner.begin();
  await expect(observed).rejects.toThrow('test-only offline');
  expect(owner.get().state).toBe('failed');
  owner.begin();
  expect(n).toBe(1);
  const retry = owner.request();
  expect(owner.request()).toBe(retry);
  await Promise.resolve();
  expect(n).toBe(2);
  gate.resolve();
  await expect(retry).resolves.toBe(view);
  owner.begin();
  expect(owner.get()).toEqual({ state: 'ready', view });
});

test('real React NodeView text DOM stays in PM/Yjs during a failed or late CM request; undo and active composition retain ownership', async () => {
  const ydoc = new Y.Doc();
  const undo = documentHistory(ydoc);
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: [StarterKit.configure({ undoRedo: false }), RawMdxFallback,
      Collaboration.configure({ document: ydoc, yUndoOptions: { undoManager: undo } })],
  });
  const mounted = render(<ConfigContext value={config}><EditorContent editor={editor} /><button type="button">leave raw</button></ConfigContext>);
  try {
    const sample = getSharedMarkdownManager().parseWithFallback('# Ordinary\n\n```text\n' + bad + '\n```\n');
    act(() => { editor.commands.setContent(sample); });
    await waitFor(() => expect(mounted.container.querySelector('.ProseMirror')?.textContent).toContain(bad));
    expect(mounted.container.querySelector('.raw-mdx-fallback-wrapper')).toBeNull();
    expect(network.requests).toBe(0);
    const doc = getSharedMarkdownManager().parseWithFallback('# Before\n\n' + bad + '\n\nAfter\n');
    act(() => { editor.commands.setContent(doc); });
    const pm = await screen.findByRole('textbox', { name: /Editing broken MDX source/u });
    expect(pm.hasAttribute('data-raw-pm-source')).toBe(true);
    expect(pm.textContent).toBe(bad);
    expect(editor.schema.nodes.rawMdxFallback?.whitespace).toBe('pre');
    await waitFor(() => expect(network.requests).toBe(1));
    await act(async () => network.gates[0]!.reject(new Error('synthetic offline transfer')));
    expect(screen.getByRole('status').textContent).toContain('You can still edit this block');
    expect(mounted.container.textContent).not.toContain('synthetic offline transfer');
    const leave = screen.getByRole('button', { name: 'leave raw' });
    undo.stopCapturing();
    act(() => {
      pm.focus();
      const text = document.createTreeWalker(pm, NodeFilter.SHOW_TEXT).nextNode();
      if (!(text instanceof Text)) throw new Error('actual PM contentDOM text required');
      const end = document.createRange(); end.selectNodeContents(pm); end.collapse(false);
      const selection = pm.ownerDocument.getSelection()!; selection.removeAllRanges(); selection.addRange(end);
      text.appendData('  字面\t空白');
    });
    await waitFor(() => expect(editor.state.doc.textContent).toContain(bad + '  字面\t空白'));
    const replica = new Y.Doc();
    try {
      Y.applyUpdate(replica, Y.encodeStateAsUpdate(ydoc));
      expect(initProseMirrorDoc(replica.getXmlFragment('default'), editor.schema).doc.textContent).toContain(bad + '  字面\t空白');
    } finally { replica.destroy(); }
    fireEvent.keyDown(pm, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(pm.textContent).toBe(bad));
    fireEvent.keyDown(pm, { key: 'z', ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(pm.textContent).toContain('  字面\t空白'));
    undo.stopCapturing();
    // The nested PRE can hold either endpoint while the PM selection is stale.
    const browser = pm.ownerDocument.getSelection()!;
    const original = pm.textContent;
    browser.collapse(pm, pm.childNodes.length);
    fireEvent.paste(pm, { clipboardData: { types: ['text/plain'], getData: () => '末尾' } });
    expect(pm.textContent).toBe(original + '末尾');
    browser.selectAllChildren(pm);
    fireEvent.paste(pm, { clipboardData: { types: ['text/plain'], getData: () => '仅此块' } });
    expect(pm.textContent).toBe('仅此块');
    fireEvent.keyDown(pm, { key: 'a', metaKey: true });
    expect(browser.toString()).toBe('仅此块');
    expect(editor.state.selection.$from.parent.type.name).toBe('rawMdxFallback');
    const clipboard = { setData: vi.fn() };
    fireEvent.cut(pm, { clipboardData: clipboard });
    expect(clipboard.setData).toHaveBeenCalledWith('text/plain', '仅此块');
    expect(pm.textContent).toBe('');
    expect(editor.state.doc.firstChild?.textContent).toBe('Before');
    expect(editor.state.doc.lastChild?.textContent).toBe('After');
    fireEvent.keyDown(pm, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(pm.textContent).toBe(original));
    undo.stopCapturing();
    // Move the native caret without dispatching a model selection first.
    const source = document.createTreeWalker(pm, NodeFilter.SHOW_TEXT).nextNode()!;
    const selection = pm.ownerDocument.getSelection()!;
    selection.setBaseAndExtent(source, 3, source, 1);
    fireEvent.paste(pm, { clipboardData: { types: ['text/plain'], getData: () => '替换' } });
    expect(pm.textContent).toBe(bad.slice(0, 1) + '替换' + bad.slice(3) + '  字面\t空白');
    expect(editor.view.posAtDOM(selection.focusNode!, selection.focusOffset)).toBe(editor.state.selection.head);
    selection.collapse(document.createTreeWalker(pm, NodeFilter.SHOW_TEXT).nextNode()!, 1);
    fireEvent.keyDown(pm, { key: 'Enter' });
    expect(pm.textContent).toContain(bad.slice(0, 1) + '\n替换');
    expect(editor.view.posAtDOM(selection.focusNode!, selection.focusOffset)).toBe(editor.state.selection.head);
    fireEvent.keyDown(pm, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(pm.textContent).toBe(bad + '  字面\t空白'));
    const retry = screen.getByRole('button', { name: 'Retry' });
    act(() => { retry.focus(); });
    fireEvent.click(retry);
    await waitFor(() => expect(network.requests).toBe(2));
    expect(document.activeElement).toBe(pm);
    fireEvent.compositionStart(pm, { data: '汉' });
    expect(rawMdxView.get().state).toBe('loading');
    const inFlight = rawMdxView.request();
    await act(async () => {
      network.gates[1]!.resolve();
      await inFlight;
    });
    expect(rawMdxView.get().state).toBe('ready');
    expect(screen.getByRole('textbox', { name: /Editing broken MDX source/u })).toBe(pm);
    expect(mounted.container.querySelector('.raw-mdx-fallback-wrapper .cm-content')).toBeNull();
    fireEvent.compositionEnd(pm, { data: '汉' });
    act(() => { leave.focus(); });
    await waitFor(() => expect(mounted.container.querySelector('.raw-mdx-fallback-wrapper .cm-content')?.textContent).toContain(bad + '  字面\t空白'));
    expect(document.activeElement).toBe(leave);
    expect(network.requests).toBe(2);
  } finally {
    mounted.unmount(); editor.destroy(); ydoc.destroy(); cleanup();
  }
});
