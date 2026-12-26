// @vitest-environment jsdom
import type { EditorAssetOpenOrigin } from "@huhu/editor/rich";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, useRef, type ReactNode, type RefObject } from "react";
import ts from "typescript";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { NoteRef } from "../src/ui/NoteExplorer.js";
import type { DocumentImageSource } from "../src/ui/viewers/document-image-intents.js";

type Presentation = "detail" | "catalog";
type Scope = {
  vaultId: string;
  generation: unknown;
  documentSourceKey: string | null;
  selected: string | null;
  active: boolean;
  paneActive: boolean;
  knowledgeView: "files" | "wiki" | "memory";
  restrictedFile: boolean;
  documentCanRead: boolean;
  fileRefs: readonly NoteRef[];
};
type Linked = (path: string) => void;
type OpenNote = (path: string, restricted?: boolean, presentation?: Presentation) => void;
type Result = {
  viewerOpenIntent: {
    vaultId: string;
    path: string;
    serial: number;
    origin: HTMLElement | null;
    presentation?: Presentation;
    consume(): boolean;
  } | null;
  documentImageSource: DocumentImageSource;
  prepareViewerOpen(path: string, restricted: boolean, presentation: Presentation): void;
  openDocumentResource(
    source: DocumentImageSource,
    path: string,
    captured: EditorAssetOpenOrigin | undefined,
    linked: Linked,
  ): void;
  renderDocumentImageOverlay(openNote: OpenNote, linked: Linked): ReactNode;
};
type Owner = (input: Scope & { vaultRef: RefObject<string>; notesRoot: RefObject<HTMLDivElement | null> }) => Result;

type OverlayProbe = {
  origin: HTMLElement | null;
  restoreFocus?: (() => boolean) | undefined;
  isCurrent(): boolean;
  canRead(): boolean;
  onBeginClose(): boolean;
  onDismiss(): void;
  onCatalog(): void;
};
type ViewerProbe = {
  path: string;
  ext: string;
  size: number;
  mtimeMs: number;
  overlay: OverlayProbe;
  onOpenFile(path: string): void;
};
let shown: ViewerProbe | undefined;
vi.mock("../src/ui/viewers/ImageAndUnknown.js", () => ({
  // Only the lazy image surface is replaced. Routing, the owning hook, real
  // document-image-intents, DOM references, metadata and React commits are not.
  ImageView: (props: ViewerProbe) => {
    shown = props;
    return <div data-testid="image-probe">{props.path}</div>;
  },
}));

function requireOwnerImport() {
  const source = ts.createSourceFile(
    "NotesModule.tsx",
    readFileSync(new FileURL("../src/ui/NotesModule.tsx", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const declaration = source.statements
    .filter(ts.isImportDeclaration)
    .find(
      (node) =>
        ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === "./useNotesAssetPresentation.js",
    );
  const named = declaration?.importClause?.namedBindings;
  expect(declaration?.importClause?.isTypeOnly).toBe(false);
  expect(
    named &&
      ts.isNamedImports(named) &&
      named.elements.some((part) => part.name.text === "useNotesAssetPresentation" && !part.isTypeOnly),
  ).toBe(true);
  const calls: string[] = [];
  const jsx: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) calls.push(node.expression.text);
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) jsx.push(node.tagName.getText(source));
    ts.forEachChild(node, visit);
  }
  visit(source);
  expect(calls.filter((name) => name === "useNotesAssetPresentation")).toHaveLength(1);
  expect(jsx).toContain("NoteDocument");
  expect(jsx).toContain("FileViewer");
  expect(jsx).toContain("UnindexedFileViewer");
  expect(jsx).not.toContain("DocumentImageViewer");
  expect(source.text).not.toContain("documentImageContext");
  expect(source.text).not.toContain("viewerSequence");
  expect(source.text).toContain("registerFlush={registerFlush}");
  expect(source.text).toContain("holdOpenPaths");
}

async function owner(): Promise<Owner> {
  // A missing old module cannot become an import/collection error in tests-first.
  requireOwnerImport();
  return (await vi.importActual<{ useNotesAssetPresentation: Owner }>("../src/ui/useNotesAssetPresentation.js"))
    .useNotesAssetPresentation;
}

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let current: Result | undefined;
const linked = vi.fn<Linked>();
const openNote = vi.fn<OpenNote>();
const image: NoteRef = { path: "pics/a.png", id: null, title: "a.png", file: { size: 17, mtimeMs: 3 } };
const pdf: NoteRef = { path: "docs/a.pdf", id: null, title: "a.pdf", file: { size: 30, mtimeMs: 8 } };
const scope: Scope = {
  vaultId: "v1",
  generation: 1,
  documentSourceKey: "file:v1:note.md",
  selected: "note.md",
  active: true,
  paneActive: true,
  knowledgeView: "files",
  restrictedFile: false,
  documentCanRead: true,
  fileRefs: [image, pdf],
};
function api(): Result {
  if (!current) throw new Error("未挂载附件 presentation owner");
  return current;
}
function probe(): ViewerProbe {
  if (!shown || !container.querySelector('[data-testid="image-probe"]')) throw new Error("未真实提交图片 surface");
  return shown;
}
function editor() {
  return container.querySelector<HTMLButtonElement>(".ProseMirror")!;
}
function captured(target = editor()): EditorAssetOpenOrigin {
  return {
    target,
    isCurrent: () => target.isConnected,
    restoreFocus: () => {
      target.focus();
      return true;
    },
  };
}
function mount(useOwner: Owner) {
  function Harness({ value }: { value: Scope }) {
    const notesRoot = useRef<HTMLDivElement>(null);
    const vaultRef = useRef(value.vaultId);
    vaultRef.current = value.vaultId;
    const presentation = useOwner({ ...value, notesRoot, vaultRef });
    current = presentation;
    return (
      <div ref={notesRoot}>
        <button data-testid="tree-row" type="button">
          folder
        </button>
        <div data-testid="note-document">
          <div data-testid="markdown-editor">
            <button className="ProseMirror" type="button">
              editor
            </button>
          </div>
        </div>
        {presentation.renderDocumentImageOverlay(openNote, linked)}
      </div>
    );
  }
  return (value: Scope) => act(async () => root.render(<Harness value={value} />));
}
async function settled(action: () => void) {
  await act(async () => {
    action();
    await vi.dynamicImportSettled();
  });
  // The lazy image surface is requested during the React commit, after routing.
  await act(async () => {
    await vi.dynamicImportSettled();
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  current = undefined;
  shown = undefined;
  linked.mockClear();
  openNote.mockClear();
});
afterEach(async () => {
  await act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("NotesModule delegates only actual attachment presentation and still owns document lifecycle", () => {
  requireOwnerImport();
});

test("file open intent captures the real focused row, consumes once and is invalidated by another file or Vault", async () => {
  const render = mount(await owner());
  const imageScope = { ...scope, selected: image.path };
  await render(imageScope);
  const row = container.querySelector<HTMLButtonElement>('[data-testid="tree-row"]')!;
  row.focus();
  await act(async () => api().prepareViewerOpen(image.path, false, "detail"));
  const first = api().viewerOpenIntent!;
  expect(first.origin).toBe(row);
  expect(first.presentation).toBe("detail");
  await act(async () => api().prepareViewerOpen(image.path, false, "catalog"));
  const second = api().viewerOpenIntent!;
  expect(second.serial).toBeGreaterThan(first.serial);
  expect(first.consume()).toBe(false);
  expect(second.consume()).toBe(true);
  expect(second.consume()).toBe(false);
  await act(async () => api().prepareViewerOpen(image.path, false, "detail"));
  const leaving = api().viewerOpenIntent!;
  await render({ ...imageScope, selected: pdf.path });
  expect(leaving.consume()).toBe(false);
  expect(api().viewerOpenIntent).toBeNull();
  await render(imageScope);
  await act(async () => api().prepareViewerOpen(image.path, false, "detail"));
  const leavingVault = api().viewerOpenIntent!;
  await render({ ...imageScope, vaultId: "v2" });
  expect(leavingVault.consume()).toBe(false);
  expect(api().viewerOpenIntent).toBeNull();
  await act(async () => api().prepareViewerOpen(image.path, true, "detail"));
  expect(api().viewerOpenIntent).toBeNull();
});

test("document attachment opens without remounting its editor and exact native completion consumes only once", async () => {
  const render = mount(await owner());
  await render(scope);
  const target = editor();
  target.focus();
  await settled(() => api().openDocumentResource(api().documentImageSource, image.path, captured(target), linked));
  const first = probe();
  expect(first).toMatchObject({ path: image.path, size: 17, mtimeMs: 3, ext: "png" });
  expect(first.overlay.origin).toBe(target);
  expect(first.overlay.canRead()).toBe(true);
  expect(editor()).toBe(target);
  first.overlay.onCatalog(); // not yet closing
  expect(openNote).not.toHaveBeenCalled();
  expect(first.overlay.onBeginClose()).toBe(true);
  expect(first.overlay.canRead()).toBe(false);
  expect(first.overlay.isCurrent()).toBe(true);
  expect(first.overlay.restoreFocus?.()).toBe(true);
  expect(document.activeElement).toBe(target);
  await act(async () => first.overlay.onCatalog());
  expect(openNote).toHaveBeenCalledExactlyOnceWith(image.path, false, "catalog");
  expect(container.querySelector('[data-testid="image-probe"]')).toBeNull();
  expect(editor()).toBe(target);
  first.onOpenFile(pdf.path);
  first.overlay.onDismiss();
  expect(linked).not.toHaveBeenCalled();
});

test("same-path reconnect, metadata change and lost permission retire only the old document overlay", async () => {
  const render = mount(await owner());
  await render(scope);
  const older = api().documentImageSource;
  await settled(() => api().openDocumentResource(older, image.path, captured(), linked));
  const first = probe();
  expect(first.overlay.onBeginClose()).toBe(true);
  const reconnect = { ...scope, generation: 2 };
  await render(reconnect);
  expect(api().documentImageSource).not.toBe(older);
  expect(first.overlay.isCurrent()).toBe(false);
  expect(container.querySelector('[data-testid="image-probe"]')).toBeNull();
  await settled(() => api().openDocumentResource(older, image.path, captured(), linked));
  expect(container.querySelector('[data-testid="image-probe"]')).toBeNull();
  await settled(() => api().openDocumentResource(api().documentImageSource, image.path, captured(), linked));
  const second = probe();
  await act(async () => first.overlay.onCatalog());
  expect(second.overlay.canRead()).toBe(true);
  expect(openNote).not.toHaveBeenCalled();
  const changed = { ...reconnect, fileRefs: [{ ...image, file: { size: 18, mtimeMs: 4 } }, pdf] };
  await render(changed);
  expect(second.overlay.canRead()).toBe(false);
  expect(container.querySelector('[data-testid="image-probe"]')).toBeNull();
  await settled(() => api().openDocumentResource(api().documentImageSource, image.path, captured(), linked));
  const third = probe();
  expect(third.size).toBe(18);
  await render({ ...changed, documentCanRead: false });
  expect(third.overlay.canRead()).toBe(false);
  expect(container.querySelector('[data-testid="image-probe"]')).toBeNull();
  expect(linked).not.toHaveBeenCalled();
});

test("a non-image uses actual existing linked routing and an inactive source cannot issue a new open", async () => {
  const render = mount(await owner());
  await render(scope);
  await settled(() => api().openDocumentResource(api().documentImageSource, pdf.path, captured(), linked));
  expect(linked).toHaveBeenCalledExactlyOnceWith(pdf.path);
  expect(container.querySelector('[data-testid="image-probe"]')).toBeNull();
  await render({ ...scope, active: false });
  await settled(() => api().openDocumentResource(api().documentImageSource, image.path, captured(), linked));
  expect(linked).toHaveBeenCalledTimes(1);
  expect(container.querySelector('[data-testid="image-probe"]')).toBeNull();
});
