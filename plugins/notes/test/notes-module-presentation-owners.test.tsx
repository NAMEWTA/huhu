// @vitest-environment jsdom
import type { DocTab, Settings } from "@huhu/contracts";
import { MotionProvider, stripTabId } from "@huhu/ui";
import { EngineProvider, type SystemDeleteDialog } from "@huhu/workbench";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { BookOpen, Brain, type LucideIcon } from "lucide-react";
import { act, createRef, type ComponentProps, type ComponentType, type ReactNode, type RefObject } from "react";
import ts from "typescript";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { NoteRef } from "../src/ui/NoteExplorer.js";
import type { DialogState } from "../src/ui/NotesModule.js";
import type { NewNoteDialog } from "../src/ui/NoteDialogs.js";
import type { TabStrip } from "../src/ui/tabs/TabStrip.js";
import { tabKey } from "../src/ui/tabs/docTabs.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const moduleSource = () =>
  ts.createSourceFile(
    "NotesModule.tsx",
    readFileSync(new FileURL("../src/ui/NotesModule.tsx", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
function importedOwner(name: string) {
  const source = moduleSource();
  const imports = source.statements.filter(ts.isImportDeclaration);
  const item = imports.find(
    (node) => ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "./" + name + ".js",
  );
  const bindings = item?.importClause;
  expect(bindings?.isTypeOnly, "actual NotesModule must use the runtime presentation owner").toBe(false);
  expect(
    bindings?.namedBindings &&
      ts.isNamedImports(bindings.namedBindings) &&
      bindings.namedBindings.elements.some((part) => !part.isTypeOnly && part.name.text === name && !part.propertyName),
  ).toBe(true);
}
type View = "files" | "wiki" | "memory";
type HeaderProps = {
  narrow: boolean;
  browse: boolean;
  browseTrigger: RefObject<HTMLButtonElement | null>;
  onBrowse(): void;
  documentTabs: ComponentProps<typeof TabStrip>;
  view: View;
  views: readonly {
    id: View;
    label: string;
    icon: LucideIcon;
    count?: number | string | undefined;
    emphasis?: boolean;
  }[];
  onChooseView(view: View): void;
  returnTabId: string | null;
  onReturnDocuments(): void;
  canRemember: boolean;
  rememberPending: boolean;
  hasSourceSelection: boolean;
  onRemember(): void;
};
type DialogProps = {
  dialog: DialogState;
  requestedDialog: DialogState;
  dialogVersion: number;
  locale: Settings["editor"]["knowledgeLocale"];
  error: string | null;
  allowCreate: boolean;
  folderOptions: string[];
  creatingDaily: boolean;
  onClose(): void;
  onCloseDaily(): void;
  onCreateDaily(date: string): Promise<void>;
  onCreateNote(input: Parameters<ComponentProps<typeof NewNoteDialog>["onCreate"]>[0]): Promise<void>;
  onCreateFolder(parent: string, name: string): Promise<void>;
  onRename(note: NoteRef, name: string): Promise<void>;
  onVersion(note: NoteRef, title: string): Promise<void>;
  onMove(note: NoteRef, path: string): Promise<void>;
  beforeDelete: NonNullable<ComponentProps<typeof SystemDeleteDialog>["beforeDelete"]>;
  onRemoved: NonNullable<ComponentProps<typeof SystemDeleteDialog>["onRemoved"]>;
};

// The import occurs only after a real old/new source assertion; a missing
// new module on the old source cannot prevent this suite from registering.
async function headerOwner() {
  importedOwner("NotesModuleHeader");
  return (await vi.importActual<{ NotesModuleHeader: ComponentType<HeaderProps> }>("../src/ui/NotesModuleHeader.js"))
    .NotesModuleHeader;
}
async function dialogsOwner() {
  importedOwner("NotesModuleDialogs");
  return (await vi.importActual<{ NotesModuleDialogs: ComponentType<DialogProps> }>("../src/ui/NotesModuleDialogs.js"))
    .NotesModuleDialogs;
}
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  if (!globalThis.CSS?.escape) vi.stubGlobal("CSS", { escape: (id: string) => id });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
    close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});
const render = (node: ReactNode) =>
  act(async () => root.render(<MotionProvider preference="reduced">{node}</MotionProvider>));
const button = (name: string) =>
  [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (el) => el.getAttribute("aria-label") === name || el.textContent?.trim() === name,
  )!;
const click = (el: HTMLElement) => act(async () => el.click());

test("NotesModule retains document lifecycle and transactions while two concrete presentation owners own their JSX", () => {
  importedOwner("NotesModuleHeader");
  importedOwner("NotesModuleDialogs");
  const source = moduleSource();
  const jsxNames: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) jsxNames.push(node.tagName.getText(source));
    ts.forEachChild(node, visit);
  };
  visit(source);
  for (const expected of ["NotesModuleHeader", "NotesModuleDialogs", "NoteDocument", "FileViewer", "ArchiveBrowser"])
    expect(jsxNames).toContain(expected);
  for (const moved of [
    "TabStrip",
    "KnowledgeTabs",
    "ActionMenu",
    "NameDialog",
    "MoveDialog",
    "NewNoteDialog",
    "SystemDeleteDialog",
    "Dialog",
  ])
    expect(jsxNames).not.toContain(moved);
  expect(source.text).toContain("documentSessions.flushPaths(vaultId, [note.path])");
  expect(source.text).toContain("notesMain.current.inert = true;");
  expect(source.text).toContain("vaultRef.current === vaultId");
  expect(source.text).toContain("onSelectionChange={updateSourceSelection}");
  expect(source.text).toContain("registerFlush={registerFlush}");
  expect(source.text).toContain("const [requestedDialog, setRequestedDialog] = useState<DialogState>(null)");
});

test("real Notes header keeps narrow browse refs, tab identity, remember selection and return focus", async () => {
  const Header = await headerOwner();
  const tab: DocTab = { kind: "file", vaultId: "v1", path: "folder/a.md", view: "rich" };
  const id = tabKey(tab);
  const browseTrigger = createRef<HTMLButtonElement>();
  const remember = vi.fn();
  const returnDocuments = vi.fn();
  const browse = vi.fn();
  const props: HeaderProps = {
    narrow: true,
    browse: false,
    browseTrigger,
    onBrowse: browse,
    documentTabs: {
      idBase: "header-probe",
      tabs: [tab],
      activeKey: id,
      onFocus: vi.fn(),
      onCloseMany: vi.fn(),
      onCopyPath: vi.fn(),
      onRevealPath: vi.fn(),
      onNew: undefined,
    },
    view: "files",
    views: [
      { id: "wiki", label: "Wiki", icon: BookOpen, count: 2 },
      { id: "memory", label: "记忆", icon: Brain, count: 1, emphasis: true },
    ],
    onChooseView: vi.fn(),
    returnTabId: stripTabId("header-probe", id),
    onReturnDocuments: returnDocuments,
    canRemember: true,
    rememberPending: false,
    hasSourceSelection: true,
    onRemember: remember,
  };
  await render(<Header {...props} />);
  expect(browseTrigger.current).toBe(button("笔记列表"));
  expect(button("笔记列表").getAttribute("aria-haspopup")).toBe("dialog");
  expect(button("笔记列表").getAttribute("aria-expanded")).toBe("false");
  await click(button("笔记列表"));
  expect(browse).toHaveBeenCalledTimes(1);
  const compactMenu = button("知识库视图");
  expect(compactMenu.getAttribute("aria-haspopup")).toBe("menu");
  await click(compactMenu);
  const menu = document.querySelector<HTMLElement>('[role="menu"][aria-label="知识库视图"]')!;
  expect(menu).not.toBeNull();
  const entries = [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
  expect(entries.map((item) => item.textContent?.trim())).toEqual(["Wiki（2）", "记忆（1）"]);
  await act(async () => entries[1]!.click());
  expect(props.onChooseView).toHaveBeenCalledWith("memory");
  expect(compactMenu.getAttribute("aria-expanded")).toBe("false");
  const documentTab = container.querySelector<HTMLButtonElement>("[data-strip-tab]")!;
  expect(documentTab.id).toBe(props.returnTabId);
  expect(documentTab.getAttribute("aria-selected")).toBe("true");
  const selection = button("记住所选");
  const pointer = new MouseEvent("pointerdown", { bubbles: true, cancelable: true });
  await act(async () => selection.dispatchEvent(pointer));
  expect(pointer.defaultPrevented).toBe(true);
  await click(selection);
  expect(remember).toHaveBeenCalledTimes(1);
  await render(<Header {...props} canRemember={false} browse />);
  expect(button("记住所选")).toBeUndefined();
  expect(button("笔记列表").getAttribute("aria-expanded")).toBe("true");
  await render(<Header {...props} view="wiki" documentTabs={{ ...props.documentTabs, activeKey: null }} />);
  const unchangedTab = container.querySelector<HTMLButtonElement>("[data-strip-tab]")!;
  expect(unchangedTab).toBe(documentTab);
  await click(button("返回文档"));
  expect(returnDocuments).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(unchangedTab);
});

function dialogProps(dialog: DialogState): DialogProps {
  return {
    dialog,
    requestedDialog: dialog,
    dialogVersion: 1,
    locale: "zh-Hans",
    error: null,
    allowCreate: true,
    folderOptions: ["", "old", "target"],
    creatingDaily: false,
    onClose: vi.fn(),
    onCloseDaily: vi.fn(),
    onCreateDaily: vi.fn(async () => undefined),
    onCreateNote: vi.fn(async () => undefined),
    onCreateFolder: vi.fn(async () => undefined),
    onRename: vi.fn(async () => undefined),
    onVersion: vi.fn(async () => undefined),
    onMove: vi.fn(async () => undefined),
    beforeDelete: vi.fn(async () => true),
    onRemoved: vi.fn(),
  };
}
const note: NoteRef = { path: "old/first.md", id: null, title: "first" };
test("real daily dialog keeps requested/retained distinction, localized text and original guarded action", async () => {
  const Dialogs = await dialogsOwner();
  const props = dialogProps({ kind: "daily", date: "2026-12-25" });
  await render(<Dialogs {...props} />);
  expect(container.querySelector('[data-testid="create-daily-note"]')).not.toBeNull();
  expect(container.textContent).toContain("2026-12-25");
  await click(button("创建"));
  expect(props.onCreateDaily).toHaveBeenCalledWith("2026-12-25");
  await render(<Dialogs {...props} creatingDaily />);
  expect(button("取消").disabled).toBe(true);
  expect(button("正在创建…").disabled).toBe(true);
  await render(<Dialogs {...props} locale="en" />);
  expect(container.textContent).toContain("Create a daily note for 2026-12-25?");
  const native = container.querySelector<HTMLDialogElement>("dialog")!;
  await act(async () => native.dispatchEvent(new Event("cancel", { cancelable: true })));
  expect(props.onCloseDaily).toHaveBeenCalledTimes(1);
  await render(<Dialogs {...props} requestedDialog={null} />);
  expect(container.querySelector("dialog")).toBeNull();
});

test("real rename and move forms keep key-based draft reset, IME guard and note identity", async () => {
  const Dialogs = await dialogsOwner();
  const props = dialogProps({ kind: "rename", note });
  await render(<Dialogs {...props} />);
  const oldField = container.querySelector<HTMLInputElement>("input")!;
  expect(oldField.value).toBe("first");
  const composing = new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true });
  await act(async () => oldField.dispatchEvent(composing));
  expect(composing.defaultPrevented).toBe(true);
  expect(props.onRename).not.toHaveBeenCalled();
  const second: NoteRef = { ...note, path: "old/second.md", title: "second" };
  const rename: DialogState = { kind: "rename", note: second };
  await render(<Dialogs {...props} dialog={rename} requestedDialog={rename} dialogVersion={2} />);
  const field = container.querySelector<HTMLInputElement>("input")!;
  expect(field).not.toBe(oldField);
  expect(field.value).toBe("second");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "目标");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(container.querySelector<HTMLButtonElement>('[data-testid="name-dialog-submit"]')!);
  expect(props.onRename).toHaveBeenCalledWith(second, "目标");
  const move: DialogState = { kind: "move", note: second };
  await render(<Dialogs {...props} dialog={move} requestedDialog={move} dialogVersion={3} />);
  const select = container.querySelector<HTMLSelectElement>("select")!;
  expect(select.value).toBe("old");
  await act(async () => {
    select.value = "target";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const submit = container.querySelector<HTMLButtonElement>(".hu-modal-footer .hu-btn-primary")!;
  await click(submit);
  expect(props.onMove).toHaveBeenCalledWith(second, "target");
});

function withEngine(node: ReactNode) {
  const endpoint = {
    baseUrl: "http://notes-presentation.test",
    vaultId: "presentation-fixture",
    host: { kind: "desktop" as const, token: "fixture" },
  };
  return <EngineProvider endpoint={endpoint}>{node}</EngineProvider>;
}

test("actual new note dialog blocks a read-only submit and retains its real folder, name and template controls", async () => {
  const Dialogs = await dialogsOwner();
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    const { capability } = JSON.parse(String(init.body)) as { capability: string };
    const data =
      capability === "settings.get" ? { dateTime: { zone: "UTC" } } : capability === "notes.templates.list" ? [] : null;
    return Promise.resolve(Response.json({ ok: true, data }));
  });
  const props = dialogProps({ kind: "new", folder: "not-indexed", quick: true });
  await render(withEngine(<Dialogs {...props} allowCreate={false} />));
  expect(container.querySelector('[data-testid="new-note-dialog"]')).not.toBeNull();
  expect(container.textContent).toContain("当前资料库不可写，无法新建笔记。");
  const submit = container.querySelector<HTMLButtonElement>('[data-testid="new-note-submit"]')!;
  const form = container.querySelector<HTMLFormElement>("form.notes-create-form")!;
  const folder = form.querySelector<HTMLSelectElement>('select[name="folder"]')!;
  const field = form.querySelector<HTMLInputElement>('input[name="name"]')!;
  expect(submit.disabled).toBe(true);
  expect(folder.value).toBe("not-indexed");
  expect(props.folderOptions).not.toContain("not-indexed");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "自己命名");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  expect(props.onCreateNote).not.toHaveBeenCalled();
  expect(field.value).toBe("自己命名");
});

test("actual system deletion keeps the original confirmation, failed flush and write boundary", async () => {
  const Dialogs = await dialogsOwner();
  type Request = { capability: string; input: Record<string, unknown>; requestId: string; idempotencyKey?: string };
  const calls: Request[] = [];
  const result = { status: "removed", path: "old/first.md", disposition: "trash" };
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body)) as Request;
    calls.push(request);
    return Promise.resolve(Response.json({ ok: true, data: request.capability === "notes.delete" ? result : null }));
  });
  const flush = vi.fn(async () => false);
  const props = { ...dialogProps({ kind: "delete", paths: ["old/first.md"] }), beforeDelete: flush };
  await render(withEngine(<Dialogs {...props} />));
  expect(container.querySelector('[data-testid="notes-delete-dialog"]')).not.toBeNull();
  expect(container.querySelector('[aria-label="删除对象"]')?.textContent).toContain("old/first.md");
  expect(document.activeElement).toBe(button("取消"));
  const confirm = container.querySelector<HTMLButtonElement>('[data-testid="notes-delete-confirm"]')!;
  await click(confirm);
  expect(flush).toHaveBeenCalledWith(["old/first.md"]);
  expect(container.textContent).toContain("请先保存打开的文档");
  expect(calls.filter((entry) => entry.capability === "notes.delete")).toEqual([]);
  flush.mockResolvedValue(true);
  await click(confirm);
  const deletions = calls.filter((entry) => entry.capability === "notes.delete");
  const key = expect.stringMatching(/^(?:[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/iu);
  expect(deletions).toEqual([
    { capability: "notes.delete", input: { path: "old/first.md" }, requestId: key, idempotencyKey: key },
  ]);
  expect(deletions[0]!.idempotencyKey).not.toBe(deletions[0]!.requestId);
  expect(props.onRemoved).toHaveBeenCalledWith(result);
});
