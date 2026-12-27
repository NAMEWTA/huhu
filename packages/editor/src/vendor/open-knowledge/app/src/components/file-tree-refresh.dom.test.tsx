import { act, cleanup, render } from '@testing-library/react';
import { createRef, type MouseEventHandler, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { emitFileTreeMenuActionDelete } from '@/lib/file-tree-menu-action-events';
import type { FileTreeHandle } from './FileTree';

type DocumentsChangedListener = (channels: string[]) => void;
type TemplatesChangedListener = () => void;

type MenuItemProps = {
  children?: ReactNode;
  disabled?: boolean;
  onSelect?: () => void;
  [key: string]: unknown;
};

function PassThrough({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

function MenuItem({ children, disabled, onSelect, variant: _variant, ...props }: MenuItemProps) {
  return (
    <button type="button" role="menuitem" disabled={disabled} onClick={onSelect} {...props}>
      {children}
    </button>
  );
}

class StubModel {
  private readonly items = new Map<string, { isExpanded: () => boolean }>();

  getFocusedPath() {
    return null;
  }

  getFocusedIndex() {
    return -1;
  }

  getItemHeight() {
    return 24;
  }

  getSelectedPaths() {
    return [];
  }

  getItem(path: string) {
    return this.items.get(path) ?? null;
  }

  resetPaths(paths: string[]) {
    this.items.clear();
    for (const path of paths) {
      this.items.set(path, { isExpanded: () => false });
    }
  }

  subscribe() {
    return () => {};
  }

  onMutation() {
    return () => {};
  }

  isSearchOpen() {
    return false;
  }

  add = vi.fn();
  startRenaming = vi.fn(() => true);
  move() {}
  remove() {}
  focus() {}
}

let model = new StubModel();
let documentsChangedListener: DocumentsChangedListener | null = null;
let templatesChangedListener: TemplatesChangedListener | null = null;
let unsubscribeDocumentsChangedMock = vi.fn(() => {});
let unsubscribeTemplatesChangedMock = vi.fn(() => {});
let schedulerRequestMock = vi.fn(() => {});
let schedulerDisposeMock = vi.fn(() => {});
const createRefreshSchedulerMock = vi.fn(() => ({
  request: schedulerRequestMock,
  dispose: schedulerDisposeMock,
}));
const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url === '/api/workspace') {
    return new Response(
      JSON.stringify({
        contentDir: '/tmp/open-knowledge',
        pathSeparator: '/',
        symlinkResolved: true,
      }),
      { headers: { 'content-type': 'application/json' } },
    );
  }
  throw new Error(`unexpected fetch: ${url}`);
});

vi.doMock('sonner', () => ({
  toast: {
    success: () => {},
    error: () => {},
  },
}));

vi.doMock('next-themes', () => ({
  useTheme: () => ({ resolvedTheme: 'light' }),
}));

vi.doMock('@/editor/DocumentContext', () => ({
  useDocumentContext: () => ({
    activeDocName: 'notes/source',
    activeTarget: { kind: 'doc', target: 'notes/source', docName: 'notes/source' },
    closeTabs: () => {},
    closeDocument: () => {},
    isNewTabActive: false,
    openTarget: () => {},
    prewarm: () => {},
    reconcileLocalRemoval: async () => {},
    reconcileLocalRename: async () => {},
  }),
}));

vi.doMock('@/components/PageListContext', () => ({
  usePageList: () => ({ addPage: () => {} }),
}));

vi.doMock('./ui/sidebar', () => ({
  useSidebar: () => ({ notifySidebarFileSelected: () => {} }),
}));

vi.doMock('@/lib/config-provider', () => ({
  useConfigContext: () => ({
    okignoreBinding: null,
    projectLocalBinding: null,
    merged: null,
  }),
}));

vi.doMock('./sidebar-hover-prewarm', () => ({
  cancelHoverPrewarm: () => {},
  scheduleHoverPrewarm: () => {},
}));

vi.doMock('@/components/ui/button', () => ({
  Button: ({ children, ...props }: { children?: ReactNode; [key: string]: unknown }) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
}));

vi.doMock('@/components/ui/dialog', () => ({
  Dialog: PassThrough,
}));

vi.doMock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: PassThrough,
  DropdownMenuCheckboxItem: MenuItem,
  DropdownMenuContent: ({ children }: { children?: ReactNode }) => (
    <div role="menu">{children}</div>
  ),
  DropdownMenuItem: MenuItem,
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuSub: PassThrough,
  DropdownMenuSubContent: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  DropdownMenuSubTrigger: MenuItem,
  DropdownMenuTrigger: PassThrough,
}));

vi.doMock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }: { className?: string }) => <span className={className} />,
}));

vi.doMock('@/components/DeleteConfirmationDialog', () => ({
  DeleteConfirmationDialog: () => null,
}));

vi.doMock('@/components/NewItemDialog', () => ({
  NewItemDialog: () => null,
}));

vi.doMock('@/components/use-selection-mirror', () => ({
  asDirectoryHandle: () => null,
  useSelectionMirror: () => {},
}));

vi.doMock('@pierre/trees', () => ({
  FILE_TREE_TAG_NAME: 'ok-file-tree',
  themeToTreeStyles: () => ({}),
}));

vi.doMock('@pierre/trees/react', () => ({
  useFileTree: () => ({ model }),
  FileTree: ({
    onClickCapture,
    onMouseMove,
    onMouseLeave,
  }: {
    onClickCapture?: MouseEventHandler<HTMLDivElement>;
    onMouseMove?: MouseEventHandler<HTMLDivElement>;
    onMouseLeave?: MouseEventHandler<HTMLDivElement>;
  }) => (
    <div
      data-testid="fake-pierre-tree"
      role="tree"
      onClickCapture={onClickCapture}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
    />
  ),
}));

vi.doMock('@/lib/documents-events', () => ({
  emitDocumentsChanged: () => {},
  emitTemplatesChanged: () => {},
  subscribeToDocumentsChanged: (listener: DocumentsChangedListener) => {
    documentsChangedListener = listener;
    return () => {
      if (documentsChangedListener === listener) {
        documentsChangedListener = null;
      }
      unsubscribeDocumentsChangedMock();
    };
  },
  subscribeToTemplatesChanged: (listener: TemplatesChangedListener) => {
    templatesChangedListener = listener;
    return () => {
      if (templatesChangedListener === listener) {
        templatesChangedListener = null;
      }
      unsubscribeTemplatesChangedMock();
    };
  },
}));

vi.doMock('@/lib/refresh-scheduler', () => ({
  createRefreshScheduler: createRefreshSchedulerMock,
}));

const { FileTree, reopenActiveAssetOnEnter } = await import('./FileTree');

describe('FileTree document-list refresh scheduling', () => {
  let setIntervalSpy: ReturnType<typeof vi.spyOn>;
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    model = new StubModel();
    documentsChangedListener = null;
    templatesChangedListener = null;
    unsubscribeDocumentsChangedMock = vi.fn(() => {});
    unsubscribeTemplatesChangedMock = vi.fn(() => {});
    schedulerRequestMock = vi.fn(() => {});
    schedulerDisposeMock = vi.fn(() => {});
    createRefreshSchedulerMock.mockClear();
    fetchMock.mockClear();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    setIntervalSpy = vi.spyOn(globalThis, 'setInterval');
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    setIntervalSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  test('starts a model-only folder row and does not write when the tree unmounts', async () => {
    const tree = createRef<FileTreeHandle>();
    const { unmount } = render(<FileTree ref={tree} />);
    await act(async () => tree.current!.startCreating('folder', ''));
    expect(model.add).toHaveBeenCalledWith('New Folder/');
    expect(model.startRenaming).toHaveBeenCalledWith('New Folder/', { removeIfCanceled: true });
    unmount();
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual(['/api/workspace']);
  });

  test('menu delete delegates once to the current host and never falls back to a tree write', () => {
    const request = vi.fn();
    const target = { kind: 'doc', target: 'notes/source', docName: 'notes/source' } as const;
    const tree = render(<FileTree requestSystemDelete={request} />);
    act(() => emitFileTreeMenuActionDelete(target));
    expect(request).toHaveBeenCalledExactlyOnceWith(['notes/source.md']);
    tree.rerender(<FileTree />);
    act(() => emitFileTreeMenuActionDelete(target));
    expect(request).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual(['/api/workspace']);
  });

  test('routes mount, focus, and files-channel refreshes through the bounded scheduler', () => {
    const { unmount } = render(<FileTree />);

    expect(createRefreshSchedulerMock).toHaveBeenCalledTimes(1);
    expect(schedulerRequestMock).toHaveBeenCalledTimes(1);
    expect(documentsChangedListener).not.toBeNull();
    expect(setIntervalSpy).not.toHaveBeenCalled();

    window.dispatchEvent(new Event('focus'));
    expect(schedulerRequestMock).toHaveBeenCalledTimes(2);

    documentsChangedListener?.(['backlinks']);
    expect(schedulerRequestMock).toHaveBeenCalledTimes(2);

    documentsChangedListener?.(['files']);
    expect(schedulerRequestMock).toHaveBeenCalledTimes(3);
    expect(setIntervalSpy).not.toHaveBeenCalled();

    unmount();

    expect(schedulerDisposeMock).toHaveBeenCalledTimes(1);
    expect(unsubscribeDocumentsChangedMock).toHaveBeenCalledTimes(1);
    expect(documentsChangedListener).toBeNull();
  });
});


test('an explicit selected asset Enter belongs to exactly one current file owner, never multiselection or other input', () => {
  const host = document.createElement('div');
  const other = document.createElement('div');
  document.body.append(host, other);
  const shadow = host.attachShadow({ mode: 'open' });
  const foreign = other.attachShadow({ mode: 'open' });
  const rowAt = (root: ShadowRoot, path: string) => {
    const row = document.createElement('button');
    row.setAttribute('role', 'treeitem');
    row.setAttribute('aria-selected', 'true');
    row.dataset.itemType = 'file';
    row.dataset.itemPath = path;
    root.append(row);
    return row;
  };
  const row = rowAt(shadow, 'portrait.svg');
  const otherRow = rowAt(foreign, 'portrait.svg');
  const open = vi.fn();
  let selected = ['portrait.svg'];
  let activePath: string | null = 'portrait.svg';
  let blocked = false;
  const assetPaths = new Set(['portrait.svg', 'other.svg']);
  const listener = (event: KeyboardEvent) => {
    reopenActiveAssetOnEnter(event, {
      host, activePath, selectedPaths: selected, assetPaths, blocked, open,
    });
  };
  document.addEventListener('keydown', listener, true);
  const press = (target: HTMLElement, options: KeyboardEventInit = {}) => {
    target.focus();
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true, ...options });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  try {
    expect(press(row)).toBe(true);
    expect(open).toHaveBeenCalledExactlyOnceWith('portrait.svg');
    expect(press(row, { repeat: true })).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
    for (const options of [{ shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }, { keyCode: 229 }]) {
      expect(press(row, options)).toBe(false);
    }
    expect(press(otherRow)).toBe(false);
    row.setAttribute('inert', '');
    expect(press(row)).toBe(false);
    row.removeAttribute('inert');
    const nested = document.createElement('input');
    shadow.append(nested);
    expect(press(nested)).toBe(false);
    nested.remove();
    selected = ['portrait.svg', 'other.svg'];
    expect(press(row)).toBe(false);
    selected = ['other.svg'];
    expect(press(row)).toBe(false);
    selected = ['portrait.svg'];
    activePath = 'other.svg';
    expect(press(row)).toBe(false);
    activePath = 'portrait.svg';
    blocked = true;
    expect(press(row)).toBe(false);
    blocked = false;
    row.dataset.itemPath = 'other.svg';
    expect(press(row)).toBe(false);
    row.dataset.itemPath = 'portrait.svg';
    row.setAttribute('aria-selected', 'false');
    expect(press(row)).toBe(false);
    row.setAttribute('aria-selected', 'true');
    expect(open).toHaveBeenCalledTimes(1);
    expect(press(row)).toBe(true);
    expect(open).toHaveBeenCalledTimes(2);
    expect(selected).toEqual(['portrait.svg']);
  } finally {
    document.removeEventListener('keydown', listener, true);
    host.remove();
    other.remove();
  }
});
