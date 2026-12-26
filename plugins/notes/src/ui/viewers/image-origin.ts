/** A navigation intent is scoped to the actual locally selected Vault and file, not to a metadata refresh. */
export interface ImageOpenIntent {
  vaultId: string;
  path: string;
  serial: number;
  origin: HTMLElement | null;
  presentation?: "detail" | "catalog";
  consume: () => boolean;
}

export const NARROW_IMAGE_QUERY = "(max-width: 680px)";
export function availableOrigin(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el?.isConnected || el === el.ownerDocument.body || el === el.ownerDocument.documentElement) return false;
  let node: Element | null = el;
  while (node) {
    if (node.matches("[hidden], [inert], [aria-hidden='true'], :disabled")) return false;
    const root = node.getRootNode();
    node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return true;
}

export type TreeImageOrigin = { owner: HTMLElement; path: string };

const composedParent = (node: Element): Element | null => {
  const root = node.getRootNode();
  return node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
};

type DocumentScrollOrigin = {
  origin: HTMLElement;
  editor: Element;
  owner: HTMLElement;
  note: Element;
  module: Element;
};

/** The document's existing real editor scroll container, not the viewer or a global matching selector. */
export function documentScrollOrigin(origin: HTMLElement | null): DocumentScrollOrigin | null {
  // Capture identity, never a scroll position or permission to focus. The
  // resource menu can still own the top layer and temporarily hide the source
  // while this viewer mounts. Its interactive eligibility is checked at close.
  if (!origin?.isConnected) return null;
  let editor: Element | undefined;
  let owner: HTMLElement | undefined;
  let note: Element | undefined;
  for (let node: Element | null = origin; node; node = composedParent(node)) {
    if (!editor && node.matches(".ProseMirror, .cm-content")) editor = node;
    else if (editor && !owner && node instanceof HTMLElement && node.matches('[data-testid="editor-scroll-container"]'))
      owner = node;
    else if (owner && !note && node.matches('[data-testid="note-document"]')) note = node;
    else if (editor && owner && note && node.matches('[data-testid="notes-module"]'))
      return { origin, editor, owner, note, module: node };
  }
  return null;
}

export function sameDocumentScrollOrigin(previous: DocumentScrollOrigin): boolean {
  if (!availableOrigin(previous.origin)) return false;
  const now = documentScrollOrigin(previous.origin);
  return (
    now?.editor === previous.editor &&
    now.owner === previous.owner &&
    now.note === previous.note &&
    now.module === previous.module
  );
}

/** Capture only a genuine current file tree row, not a generic invoker or document overlay. */
export function captureTreeImageOrigin(origin: HTMLElement | null, path: string): TreeImageOrigin | null {
  let row = false;
  let resourceTree = false;
  for (let node: Element | null = origin; node; node = composedParent(node)) {
    if (node.matches('[role="treeitem"][data-item-type="file"][data-item-path]')) {
      if (node.getAttribute("data-item-path") !== path) return null;
      row = true;
    }
    if (row && node.matches('[data-testid="notes-resource-tree"]')) resourceTree = true;
    if (resourceTree && node instanceof HTMLElement && node.matches('[data-testid="notes-module"]'))
      return { owner: node, path };
  }
  return null;
}

/** The wide tree can be remounted as a different surface after a narrow drawer.
 * Resolve only this same file in this same captured Notes owner, never a global
 * matching basename, a hidden row, or an unverified DOM-recycled path.
 */
export function findTreeImageOrigin(origin: TreeImageOrigin): HTMLElement | null {
  if (!availableOrigin(origin.owner)) return null;
  const matches = new Set<HTMLElement>();
  const scan = (scope: ParentNode) => {
    for (const item of scope.querySelectorAll<HTMLElement>(
      '[role="treeitem"][data-item-type="file"][data-item-path]',
    )) {
      if (item.dataset.itemPath === origin.path && availableOrigin(item)) matches.add(item);
    }
    for (const host of scope.querySelectorAll<HTMLElement>("*")) {
      if (host.shadowRoot) scan(host.shadowRoot);
    }
  };
  for (const tree of origin.owner.querySelectorAll<HTMLElement>('[data-testid="notes-resource-tree"]')) {
    if (!availableOrigin(tree)) continue;
    scan(tree);
    if (tree.shadowRoot) scan(tree.shadowRoot);
  }
  return matches.size === 1 ? [...matches][0]! : null;
}
