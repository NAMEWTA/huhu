import { findChildren } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { topLevelParagraphInsert } from './top-level-paragraph-insert';

interface HastTextNode {
  type: 'text';
  value: string;
}

interface HastElementNode {
  type: 'element';
  tagName?: string;
  properties?: { className?: string[] };
  children: Array<HastTextNode | HastElementNode>;
}

type HastNode = HastTextNode | HastElementNode;

interface LowlightTree {
  children?: HastNode[];
}

export interface LowlightLike {
  highlight(language: string, value: string): LowlightTree;
  highlightAuto(value: string): LowlightTree;
  listLanguages(): string[];
  registered?(name: string): boolean;
}

function parseNodes(
  nodes: HastNode[],
  classes: string[] = [],
): Array<{ text: string; classes: string[] }> {
  return nodes.flatMap((node) => {
    if (node.type === 'text') {
      return [{ text: node.value, classes }];
    }
    const nextClasses = [...classes, ...(node.properties?.className ?? [])];
    return parseNodes(node.children, nextClasses);
  });
}

function getDecorations(opts: {
  doc: PmNode;
  name: string;
  lowlight: LowlightLike | undefined;
  defaultLanguage: string | null;
}): DecorationSet | null {
  const { doc, name, lowlight, defaultLanguage } = opts;
  const blocks = findChildren(doc, (node) => node.type.name === name);
  // null requests a registry. An empty set is final for ordinary prose and unnamed fences.
  if (!lowlight) {
    return blocks.some(({ node }) => node.attrs.language || defaultLanguage) ? null : DecorationSet.empty;
  }
  const decorations: Decoration[] = [];
  const registeredLanguages = lowlight.listLanguages();

  blocks.forEach((block) => {
    let from = block.pos + 1;
    const lang = (block.node.attrs.language || defaultLanguage) as string | null;
    if (!lang) return;
    const supported = registeredLanguages.includes(lang) || (lowlight.registered?.(lang) ?? false);
    if (!supported) return;
    let tree: LowlightTree;
    try {
      tree = lowlight.highlight(lang, block.node.textContent);
    } catch {
      return;
    }
    const children = (tree.children ?? []) as HastNode[];
    for (const segment of parseNodes(children)) {
      const to = from + segment.text.length;
      if (segment.classes.length > 0) {
        decorations.push(
          Decoration.inline(from, to, {
            class: segment.classes.join(' '),
          }),
        );
      }
      from = to;
    }
  });

  return DecorationSet.create(doc, decorations);
}

export function LowlightPlugin(opts: {
  name: string;
  lowlight: LowlightLike | (() => Promise<LowlightLike>);
  defaultLanguage: string | null;
}): Plugin {
  const { name, defaultLanguage } = opts;
  const load = typeof opts.lowlight === 'function' ? opts.lowlight : undefined;
  let lowlight = typeof opts.lowlight === 'function' ? undefined : opts.lowlight;
  const key = new PluginKey<DecorationSet | null>('codeBlockLowlight');
  const lowlightPlugin: Plugin<DecorationSet | null> = new Plugin<DecorationSet | null>({
    key,
    view(view) {
      let disposed = false;
      let pending = false;
      function request(current: EditorView) {
        if (!load || pending || key.getState(current.state) !== null) return;
        pending = true;
        void load().then((registry) => {
          pending = false;
          if (disposed || current.isDestroyed) return;
          lowlight = registry;
          // A late chunk cannot resurrect a deleted fence or replay an old document.
          if (key.getState(current.state) === null) {
            current.dispatch(current.state.tr.setMeta(key, true).setMeta('addToHistory', false));
          }
        }, () => {
          // Keep the original text editable. The next document change can retry.
          pending = false;
        });
      }
      request(view);
      return {
        update(current, previous) {
          if (current.state.doc !== previous.doc) request(current);
        },
        destroy() { disposed = true; },
      };
    },
    state: {
      init: (_config, { doc }) => getDecorations({ doc, name, lowlight, defaultLanguage }),
      apply: (transaction, decorationSet, oldState, newState) => {
        if (transaction.getMeta(key)) {
          return getDecorations({ doc: transaction.doc, name, lowlight, defaultLanguage });
        }
        if (!transaction.docChanged) {
          return decorationSet;
        }
        const oldNodeName = oldState.selection.$head.parent.type.name;
        const newNodeName = newState.selection.$head.parent.type.name;
        if (
          name !== 'paragraph' &&
          oldNodeName !== name &&
          newNodeName !== name &&
          topLevelParagraphInsert(transaction)
        ) {
          return decorationSet?.map(transaction.mapping, transaction.doc) ?? null;
        }
        if (decorationSet === null) {
          return getDecorations({ doc: transaction.doc, name, lowlight, defaultLanguage });
        }
        const oldNodes = findChildren(oldState.doc, (node) => node.type.name === name);
        const newNodes = findChildren(newState.doc, (node) => node.type.name === name);

        if (
          [oldNodeName, newNodeName].includes(name) ||
          newNodes.length !== oldNodes.length ||
          transaction.steps.some((step) => {
            const s = step as unknown as { from?: number; to?: number };
            if (s.from === undefined || s.to === undefined) return false;
            return oldNodes.some(
              (node) =>
                (s.from as number) < node.pos + node.node.nodeSize && (s.to as number) > node.pos,
            );
          })
        ) {
          return getDecorations({ doc: transaction.doc, name, lowlight, defaultLanguage });
        }
        return decorationSet.map(transaction.mapping, transaction.doc);
      },
    },
    props: {
      decorations(state) {
        return lowlightPlugin.getState(state);
      },
    },
  });
  return lowlightPlugin;
}
