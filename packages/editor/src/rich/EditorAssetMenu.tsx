import { useEffect, useRef, useState, type RefObject } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getEditorForDoc } from "@/editor/active-editor";
import { classifyContextMenuTarget } from "@/editor/plugins/asset-context-menu";
import { getEditorView } from "@/editor/utils/get-editor-view";

/** The exact mounted editor that opened an asset, not a later DOM lookup. */
export interface EditorAssetOpenOrigin {
  readonly target: HTMLElement;
  isCurrent(): boolean;
  /** Synchronize focus and the editor's current model selection in the caller's close transaction. */
  restoreFocus(): boolean;
}

export interface EditorAssetActions {
  resolve(path: string, kind: "asset" | "wiki-link" | "image"): string | null;
  open(path: string, origin?: EditorAssetOpenOrigin): void;
  reveal(path: string): void;
  copy(path: string): void;
}

interface MenuTarget {
  path: string;
  x: number;
  y: number;
  returnFocus: HTMLElement;
  origin?: EditorAssetOpenOrigin;
}

export function EditorAssetMenu({
  scope,
  docName,
  actions,
}: {
  scope: RefObject<HTMLElement | null>;
  docName: string;
  actions: EditorAssetActions;
}) {
  const [target, setTarget] = useState<MenuTarget | null>(null);
  const [open, setOpen] = useState(false);
  const restoreFocus = useRef(true);

  useEffect(() => {
    const mounted = scope.current;
    if (!mounted) return;
    const surface: HTMLElement = mounted;
    function show(element: Element, x: number, y: number, returnFocus: HTMLElement) {
      if (!element.closest(".ProseMirror")) return false;
      const image = element.closest('[data-testid="image-slot"]')?.querySelector("img");
      const classified = classifyContextMenuTarget(image ?? element, docName);
      const path = classified && actions.resolve(classified.relPath, classified.kind);
      if (!path) return false;
      restoreFocus.current = true;
      const editor = getEditorForDoc(docName);
      const view = editor && getEditorView(editor);
      // Capture the exact currently mounted PM view at the real menu gesture.
      // The menu itself temporarily owns the top layer, so visibility is not
      // a reason to discard the identity here. Close rechecks eligibility.
      let origin: EditorAssetOpenOrigin | undefined;
      if (editor && view && view.dom === element.closest(".ProseMirror") && view.dom.contains(returnFocus)) {
        const isCurrent = () =>
          !editor.isDestroyed &&
          getEditorForDoc(docName) === editor &&
          getEditorView(editor) === view &&
          scope.current === surface &&
          surface.isConnected &&
          view.dom.isConnected &&
          surface.contains(view.dom) &&
          returnFocus.isConnected &&
          view.dom.contains(returnFocus);
        origin = {
          target: returnFocus,
          isCurrent,
          restoreFocus: () => {
            // EditorView.focus() synchronizes the model selection now;
            // DOM focus alone leaves PM's later selection restoration.
            // Do not redirect an embedded control or touch composition.
            if (
              !isCurrent() ||
              returnFocus !== view.dom ||
              !view.editable ||
              view.composing ||
              returnFocus.closest("[hidden], [inert], [aria-hidden='true']")
            )
              return false;
            try {
              view.focus();
              return view.root.activeElement === view.dom && view.hasFocus();
            } catch {
              return false;
            }
          },
        };
      }
      setTarget({ path, x, y, returnFocus, ...(origin ? { origin } : {}) });
      setOpen(true);
      return true;
    }
    const onContextMenu = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const editorDom = event.target.closest<HTMLElement>(".ProseMirror");
      if (editorDom && show(event.target, event.clientX, event.clientY, editorDom)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10"))) return;
      if (!(event.target instanceof HTMLElement) || !event.target.closest(".ProseMirror")) return;
      const editor = getEditorForDoc(docName);
      const view = editor && getEditorView(editor);
      if (!view) return;
      const from = view.state.selection.from;
      const selectionNode = view.nodeDOM(from) ?? view.domAtPos(from).node;
      const element = selectionNode instanceof Element ? selectionNode : selectionNode.parentElement;
      const anchor = event.target === view.dom ? element : event.target;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      if (show(anchor, rect.left, rect.bottom, event.target)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    surface.addEventListener("contextmenu", onContextMenu, true);
    surface.addEventListener("keydown", onKeyDown, true);
    return () => {
      surface.removeEventListener("contextmenu", onContextMenu, true);
      surface.removeEventListener("keydown", onKeyDown, true);
    };
  }, [scope, docName, actions]);

  if (!target) return null;
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden
          tabIndex={-1}
          style={{ position: "fixed", left: target.x, top: target.y, width: 0, height: 0 }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        aria-label={`资源操作：${target.path}`}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (restoreFocus.current && target.returnFocus.isConnected) target.returnFocus.focus();
        }}
      >
        <DropdownMenuItem
          onSelect={() => {
            restoreFocus.current = false;
            if (target.origin) actions.open(target.path, target.origin);
            else actions.open(target.path);
          }}
        >
          打开
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            restoreFocus.current = false;
            actions.reveal(target.path);
          }}
        >
          在文件树中显示
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.copy(target.path)}>复制相对路径</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
