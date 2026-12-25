import type { Editor } from '@tiptap/core';
import type { Node as PmNode, Schema } from '@tiptap/pm/model';
import { getEditorView } from '../utils/get-editor-view';
import { getSharedMarkdownManager } from '../utils/md-singleton';
import { autonomousFragmentEditAllowed, markSwapIfByteNeutral } from './autonomous-fragment-edit.ts';

/**
 * Attempts to upgrade a `rawMdxFallback`'s source back to its parsed form on CM blur, returning
 * `null` to preserve the existing fallback when the source still parses to one, which beats
 * churning Y.XmlElement identity for the same parse state (precedent #10).
 */
export function tryParseUpgrade(source: string, schema: Schema): PmNode[] | null {
  const mgr = getSharedMarkdownManager();
  const json = mgr.parseWithFallback(source);
  let doc: PmNode;
  try {
    doc = schema.nodeFromJSON(json);
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: 'raw-mdx-upgrade-failure',
        reason: err instanceof Error ? err.message : String(err),
      }),
    );
    return null;
  }
  if (doc.childCount === 0) return null;
  const blocks: PmNode[] = [];
  for (let i = 0; i < doc.childCount; i++) {
    const child = doc.child(i);
    if (child.type.name === 'rawMdxFallback') return null;
    blocks.push(child);
  }
  return blocks;
}

/** Both input surfaces use the current PM node and the same byte-neutral upgrade protocol. */
export function buildRawMdxUpgrade(editor: Editor, pos: number, source: string) {
  const pmView = getEditorView(editor);
  if (!pmView || editor.isDestroyed) return null;
  const currentNode = pmView.state.doc.nodeAt(pos);
  if (currentNode?.type.name !== 'rawMdxFallback') return null;
  if (!autonomousFragmentEditAllowed(editor)) return null;
  const replacement = tryParseUpgrade(source, pmView.state.schema);
  if (!replacement) return null;
  return markSwapIfByteNeutral(
    pmView.state.tr.replaceWith(pos, pos + currentNode.nodeSize, replacement), currentNode, source,
  );
}
