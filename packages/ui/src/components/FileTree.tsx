import { FILE_TREE_TAG_NAME, type FileTree as FileTreeModel } from "@pierre/trees";
import { useFileTree } from "@pierre/trees/react";
import "../styles/file-tree-entry.css";
import { FileTreeSurface } from "./FileTreeSurface.js";
import {
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type Ref,
} from "react";
import { fileIconKind } from "./FileIcon.js";
import type { FileTreeEntry } from "./file-tree-directory.js";
import { applyFileTreeFolderIcon, fileTreeDensity, fileTreeIcons, fileTreeRowCSS } from "./file-tree-presentation.js";

export function fileTreeAncestors(path: string) {
  const directories = path.split("/").slice(0, -1);
  return directories.map((_, index) => directories.slice(0, index + 1).join("/"));
}

function directoryHandle(model: FileTreeModel, path: string) {
  const item = model.getItem(`${path}/`);
  return item && "isExpanded" in item ? item : null;
}

const panelSelectionStyle = {
  "--trees-selected-bg-override": "var(--muted-bg)",
} as CSSProperties;
const panelRowCSS = `${fileTreeRowCSS}
  [data-type="item"]::before {
    outline: none;
  }
  [data-type="item"]:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }
  @media (forced-colors: active) {
    [data-type="item"]:focus-visible { outline-color: Highlight; }
  }
`;

export function FileTree({
  label,
  entries,
  selected,
  focusSelectedRef,
  expanded,
  initiallyOpen,
  onToggle,
  onSelect,
  itemTestId,
}: {
  label: string;
  entries: readonly FileTreeEntry[];
  selected?: string | null | undefined;
  focusSelectedRef?: Ref<() => void> | undefined;
  expanded?: ReadonlySet<string> | undefined;
  initiallyOpen?: boolean;
  onToggle?: (path: string, open: boolean) => void;
  onSelect?: ((path: string) => void) | undefined;
  itemTestId?: string | undefined;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const items = useMemo(() => new Map(entries.map((entry) => [entry.path, entry])), [entries]);
  const paths = useMemo(() => entries.map(({ path, kind }) => (kind === "directory" ? `${path}/` : path)), [entries]);
  const knownDirectories = useMemo(() => {
    const folders = new Set<string>();
    for (const entry of entries) {
      for (const ancestor of fileTreeAncestors(entry.path)) folders.add(ancestor);
      if (entry.kind === "directory") folders.add(entry.path);
    }
    return folders;
  }, [entries]);
  const latestItems = useRef(items);
  latestItems.current = items;
  const { model } = useFileTree({
    paths,
    ...fileTreeDensity,
    initialExpansion: "closed",
    initialExpandedPaths: [...(expanded ?? (initiallyOpen ? knownDirectories : []))].map((path) => `${path}/`),
    initialSelectedPaths: selected ? [selected] : [],
    icons: fileTreeIcons(),
    unsafeCSS: panelRowCSS,
    renderRowDecoration: ({ item }) => {
      const detail = latestItems.current.get(item.path.replace(/\/$/, ""))?.detail;
      return detail ? { text: detail, title: detail } : null;
    },
  });
  const renderedPaths = useRef(paths);
  const rendering = useRef(false);

  useLayoutEffect(() => {
    rendering.current = true;
    if (renderedPaths.current !== paths) {
      const open =
        expanded ??
        new Set(
          [...knownDirectories].filter(
            (path) => directoryHandle(model, path)?.isExpanded() || (initiallyOpen && !directoryHandle(model, path)),
          ),
        );
      model.resetPaths(paths, { initialExpandedPaths: [...open].map((path) => `${path}/`) });
      renderedPaths.current = paths;
    }
    for (const path of expanded ?? []) {
      const directory = directoryHandle(model, path);
      if (directory && !directory.isExpanded()) directory.expand();
    }
    rendering.current = false;
  }, [expanded, initiallyOpen, knownDirectories, model, paths]);

  useLayoutEffect(() => {
    if (expanded || !selected) return;
    for (const path of fileTreeAncestors(selected)) directoryHandle(model, path)?.expand();
  }, [expanded, model, selected]);

  const selectedPath = selected && items.get(selected)?.kind === "directory" ? `${selected}/` : selected;
  const pendingFocus = useRef<{ path: string; origin: Element | null } | null>(null);
  const syncSelection = useCallback(() => {
    const next = selectedPath ? model.getItem(selectedPath) : null;
    if (next && !next.isSelected()) next.select();
    for (const path of model.getSelectedPaths()) {
      if (path !== next?.getPath()) model.getItem(path)?.deselect();
    }
  }, [model, selectedPath]);
  useLayoutEffect(() => {
    pendingFocus.current = null;
    syncSelection();
  }, [items, syncSelection]);

  // Pierre scrolls virtual rows into view without taking DOM focus from another pane.
  const focusMountedRow = useCallback(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    const host = model.getFileTreeContainer();
    if (!host || host.ownerDocument.activeElement !== pending.origin) {
      pendingFocus.current = null;
      return;
    }
    const rows = host.shadowRoot?.querySelectorAll<HTMLElement>(
      '[role="treeitem"][data-item-path]:not([data-item-parked="true"])',
    );
    const row = Array.from(rows ?? []).find((item) => item.dataset.itemPath === pending.path);
    if (!row) return;
    pendingFocus.current = null;
    row.focus();
  }, [model]);
  useImperativeHandle(
    focusSelectedRef,
    () => () => {
      const host = model.getFileTreeContainer();
      if (!host || !selected || !selectedPath) return;
      for (const path of fileTreeAncestors(selected)) directoryHandle(model, path)?.expand();
      syncSelection();
      pendingFocus.current = { path: selectedPath, origin: host.ownerDocument.activeElement };
      model.scrollToPath(selectedPath);
      focusMountedRow();
    },
    [focusMountedRow, model, selected, selectedPath, syncSelection],
  );

  useLayoutEffect(() => {
    if (!expanded || !onToggle) return;
    return model.subscribe(() => {
      if (rendering.current) return;
      const active = model.getFocusedItem();
      if (!active || !("isExpanded" in active)) return;
      const path = active.getPath().replace(/\/$/, "");
      const open = active.isExpanded();
      if (expanded.has(path) !== open) onToggle(path, open);
    });
  }, [expanded, model, onToggle]);

  useLayoutEffect(() => {
    // The connected Pierre element owns its shadow root before the first frame.
    // Listen there immediately so End cannot focus a row before we can reveal it.
    const host = panel.current?.querySelector<HTMLElement>(FILE_TREE_TAG_NAME);
    const shadow = host?.shadowRoot;
    if (!host || !shadow) return;
    const sync = () => {
      const tree = shadow.querySelector('[role="tree"]');
      if (tree?.getAttribute("aria-label") !== label) tree?.setAttribute("aria-label", label);
      const list = shadow.querySelector<HTMLElement>("[data-file-tree-virtualized-list]");
      if (list?.style.height) host.style.blockSize = `min(42vh, ${list.style.height})`;
      for (const row of shadow.querySelectorAll<HTMLElement>('[data-item-path][data-type="item"]')) {
        const path = row.dataset.itemPath?.replace(/\/$/, "");
        if (path === undefined) continue;
        const entry = items.get(path);
        row.title = entry?.title ?? path;
        if (row.dataset.itemType === "folder") applyFileTreeFolderIcon(row);
        else row.dataset.fileIcon = fileIconKind(path);
        if (entry?.disabled) row.setAttribute("aria-disabled", "true");
        else row.removeAttribute("aria-disabled");
        if (entry?.label) row.setAttribute("aria-label", entry.label);
        if (itemTestId && entry?.kind === "file") row.dataset.testid = itemTestId;
        else delete row.dataset.testid;
      }
      focusMountedRow();
    };
    // Pierre focuses with preventScroll after moving its own viewport. A
    // narrower enclosing tool panel may still clip the focused row.
    const revealFocus = (event: Event) => {
      const row = event.target;
      if (row instanceof HTMLElement && row.matches('[role="treeitem"]:focus-visible:not([data-item-parked="true"])')) {
        row.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      }
    };
    const observer = new MutationObserver(sync);
    shadow.addEventListener("focusin", revealFocus);
    observer.observe(shadow, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-expanded", "data-item-path", "data-item-parked", "style"],
    });
    sync();
    return () => {
      shadow.removeEventListener("focusin", revealFocus);
      observer.disconnect();
    };
  }, [items, itemTestId, label, focusMountedRow]);

  function activate(event: MouseEvent) {
    const row = event.nativeEvent
      .composedPath()
      .find((element): element is HTMLElement => element instanceof HTMLElement && !!element.dataset.itemType);
    const path = row?.dataset.itemPath;
    if (!path) return;
    const item = model.getItem(path);
    if (item && "toggle" in item) {
      event.preventDefault();
      event.stopPropagation();
      item.focus();
      item.toggle();
      return;
    }
    if (items.get(path)?.disabled) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onSelect?.(path);
  }

  function handleKeyboard(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      const row = event.nativeEvent
        .composedPath()
        .find(
          (element): element is HTMLButtonElement => element instanceof HTMLButtonElement && !!element.dataset.itemType,
        );
      if (!row) return;
      event.preventDefault();
      event.stopPropagation();
      row.click();
      return;
    }
    if (event.key !== "ArrowRight") return;
    const item = model.getFocusedItem();
    if (item && "isExpanded" in item) {
      const path = item.getPath();
      if (!item.isExpanded() || paths.some((child) => child !== path && child.startsWith(path))) return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div className="hu-file-tree" ref={panel}>
      <FileTreeSurface
        style={panelSelectionStyle}
        model={model}
        onClickCapture={activate}
        onKeyDownCapture={handleKeyboard}
      />
    </div>
  );
}
