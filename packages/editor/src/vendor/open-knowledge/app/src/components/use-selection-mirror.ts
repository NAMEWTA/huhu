import type { FileTreeDirectoryHandle, FileTree as PierreFileTreeModel } from '@pierre/trees';
import { type RefObject, useEffect, useRef } from 'react';
import { revealActiveRow } from './file-tree-reveal';

export function asDirectoryHandle(
  item: ReturnType<PierreFileTreeModel['getItem']>,
): FileTreeDirectoryHandle | null {
  if (!item?.isDirectory()) return null;
  return item as FileTreeDirectoryHandle;
}

function selectOnlyTreeItem(
  model: PierreFileTreeModel,
  item: NonNullable<ReturnType<PierreFileTreeModel['getItem']>>,
): void {
  const targetPath = item.getPath();
  for (const selectedPath of model.getSelectedPaths()) {
    if (selectedPath === targetPath) continue;
    model.getItem(selectedPath)?.deselect();
  }
  if (!item.isSelected()) {
    item.select();
  }
}

function keyboardFocusIsHeldByAnotherRow(
  model: Pick<PierreFileTreeModel, 'getFocusedPath'>,
  activeTreePath: string,
): boolean {
  const focusedPath = model.getFocusedPath();
  return focusedPath !== null && focusedPath !== activeTreePath;
}

function fileTreeHasDOMFocus(model: PierreFileTreeModel): boolean {
  const container = model.getFileTreeContainer();
  if (!container) return false;
  let activeElement = container.ownerDocument.activeElement;
  while (activeElement) {
    if (container.contains(activeElement)) return true;
    activeElement = activeElement.shadowRoot?.activeElement ?? null;
  }
  return false;
}

function deselectAllTreeItems(model: PierreFileTreeModel): void {
  for (const selectedPath of model.getSelectedPaths()) {
    model.getItem(selectedPath)?.deselect();
  }
}

// A model cursor does not move DOM focus from the toolbar. The row may still
// be virtualized when the scroll request is sent, so wait only in this tree.
function focusLocatedRow(model: PierreFileTreeModel, path: string, done: () => void) {
  const shadow = model.getFileTreeContainer()?.shadowRoot;
  if (!shadow) return;
  const selector = '[data-item-path="' + CSS.escape(path) + '"][aria-selected="true"]';
  const focus = () => {
    const row = shadow.querySelector<HTMLElement>(selector);
    if (!row) return false;
    row.focus({ preventScroll: true });
    done();
    return true;
  };
  if (focus()) return;
  const observer = new MutationObserver(() => {
    if (focus()) observer.disconnect();
  });
  observer.observe(shadow, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-item-path', 'aria-selected'],
  });
  return () => observer.disconnect();
}

export function useSelectionMirror(
  model: PierreFileTreeModel,
  activeTreePath: string | null,
  activeAncestorTreePathsSignature: string,
  suppressSelectionRef: RefObject<boolean>,
  treePathsSignature: string,
  { activeSelectionId, ready, locate }: {
    activeSelectionId: string | null;
    ready: boolean;
    locate: object | undefined;
  },
): void {
  const lastActiveSelectionIdRef = useRef<string | null>(null);
  const lastReadyTreePathRef = useRef<string | null>(null);
  const lastLocate = useRef<object | undefined>(undefined);

  // biome-ignore lint/correctness/useExhaustiveDependencies: treePathsSignature reasserts selection after model.resetPaths rebuilds the tree.
  useEffect(() => {
    const releaseSelectionSuppression = () => {
      queueMicrotask(() => {
        suppressSelectionRef.current = false;
      });
    };
    suppressSelectionRef.current = true;
    if (!activeTreePath) {
      lastActiveSelectionIdRef.current = null;
      lastReadyTreePathRef.current = null;
      deselectAllTreeItems(model);
      releaseSelectionSuppression();
      return;
    }
    const activeSelectionChanged = lastActiveSelectionIdRef.current !== activeSelectionId;
    lastActiveSelectionIdRef.current = activeSelectionId;
    if (activeSelectionChanged) lastReadyTreePathRef.current = null;
    const locating = locate && locate !== lastLocate.current;
    const rowBecameReady = lastReadyTreePathRef.current !== activeTreePath;
    const ancestorPaths = activeAncestorTreePathsSignature
      ? activeAncestorTreePathsSignature.split('\0')
      : [];
    for (const ancestor of ancestorPaths) {
      const item = asDirectoryHandle(model.getItem(ancestor));
      if (item && !item.isExpanded()) {
        // Initial navigation may need multiple lazy listings. After it arrives, a
        // refresh must respect a manual collapse until the next navigation.
        if (!locating && !rowBecameReady) {
          releaseSelectionSuppression();
          return;
        }
        item.expand();
      }
    }
    const item = model.getItem(activeTreePath);
    if (!item) {
      deselectAllTreeItems(model);
      releaseSelectionSuppression();
      return;
    }
    if (locating || !(model.getSelectedPaths().length > 1 && item.isSelected())) {
      selectOnlyTreeItem(model, item);
    }
    if (!ready) {
      releaseSelectionSuppression();
      return;
    }
    lastReadyTreePathRef.current = activeTreePath;
    if (locating) {
      model.scrollToPath(activeTreePath, { offset: 'nearest', focus: true });
      releaseSelectionSuppression();
      return focusLocatedRow(model, activeTreePath, () => {
        lastLocate.current = locate;
      });
    }
    const treeHasDOMFocus = fileTreeHasDOMFocus(model);
    if (
      activeSelectionChanged ||
      (!treeHasDOMFocus &&
        (rowBecameReady || !keyboardFocusIsHeldByAnotherRow(model, activeTreePath)))
    ) {
      item.focus();
      if (!treeHasDOMFocus) revealActiveRow(model, activeTreePath);
    }
    releaseSelectionSuppression();
  }, [
    activeAncestorTreePathsSignature,
    activeTreePath,
    activeSelectionId,
    locate,
    ready,
    model,
    suppressSelectionRef,
    treePathsSignature,
  ]);
}
