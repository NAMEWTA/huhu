import { getHostWikiPages, refreshHostWikiReferenceScope, subscribeHostWikiReferenceScope } from '@/lib/host-features';
import { editorFetch, useOkFetch } from '@/lib/ok-fetch';
import type { Editor } from '@tiptap/core';
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { showWorkbenchFeedback } from '@huhu/ui';
import { type CreatePageSeed, createPageFromSeedAndUpdate } from '../../lib/create-page';
import { hashFromDocName } from '../../lib/doc-hash';

// Hover panels may disappear and reopen while the same link is being created.
type Link = object | string;
const pending = new WeakMap<Editor, Map<Link, { session: object }>>();
function sessionFor(editor: Editor) {
  const owner = getHostWikiPages(editor);
  return owner === null ? null : owner?.session ?? editorFetch(editor);
}

export function useCreateLinkedPage(editor: Editor, link: Link | null, addPage: (name: string) => void, onClose: () => void) {
  const request = useOkFetch();
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, [editor, link]);
  const isCreating = useSyncExternalStore(
    (listener) => subscribeHostWikiReferenceScope(editor, listener),
    () => link !== null && pending.get(editor)?.get(link)?.session === sessionFor(editor),
  );

  async function createLinkedPage(seed: CreatePageSeed | null, update: (docName: string) => boolean, error: string) {
    const session = sessionFor(editor);
    if (!link || !seed || !session || editorFetch(editor) !== request) return;
    const current = () => !editor.isDestroyed && editor.isEditable !== false && sessionFor(editor) === session;
    const operations = pending.get(editor) ?? new Map<Link, { session: object }>();
    if (!current() || operations.get(link)?.session === session) return;
    const operation = { session };
    operations.set(link, operation);
    pending.set(editor, operations);
    refreshHostWikiReferenceScope(editor);
    try {
      await createPageFromSeedAndUpdate(seed, {
        addPage,
        request,
        onCreated(docName) {
          if (!current() || operations.get(link) !== operation || !update(docName)) return;
          const owner = getHostWikiPages(editor);
          if (owner === undefined) window.location.hash = hashFromDocName(docName);
          else owner?.openDocument(docName);
          if (active.current) onClose();
        },
      });
    } catch (err) {
      if (current() && operations.get(link) === operation) {
        showWorkbenchFeedback(err instanceof Error ? err.message : error, 'error');
      }
    } finally {
      if (operations.get(link) === operation) {
        operations.delete(link);
        refreshHostWikiReferenceScope(editor);
      }
    }
  }

  return { isCreating, createLinkedPage };
}
