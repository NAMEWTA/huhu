import { noteTemplateInput } from "@huhu/contracts";
import type { useWorkbenchFeedback } from "@huhu/ui";
import { useLayoutEffect, useRef, type ComponentProps, type RefObject } from "react";
import { validateName } from "../shared/templates.js";
import type { NoteRef } from "./NoteExplorer.js";
import type { DialogState } from "./NotesModule.js";
import type { NotesModuleDialogs } from "./NotesModuleDialogs.js";

/** 新建成功后，只有首次选中该笔记的界面有权等正文就绪。切走即取消。 */
export function useCreatedNoteFocus(root: RefObject<HTMLElement | null>, selected: string | null) {
  const pending = useRef<{ path: string } | null>(null);
  useLayoutEffect(() => {
    if (!root.current || !pending.current || pending.current.path !== selected) return;
    pending.current = null;
    return focusCreatedNote(root.current);
  }, [root, selected]);
  return pending;
}

function focusCreatedNote(root: HTMLElement) {
  let observer: MutationObserver | undefined;
  const focus = () => {
    const editor = root.querySelector<HTMLElement>(
      '[data-testid="markdown-editor"] :is(.ProseMirror, .cm-content)[contenteditable="true"]',
    );
    if (!editor || editor.closest("[hidden], [inert]")) return false;
    // 原生模态框在退场动画结束前仍使正文不可聚焦，即使祖先没有 inert 属性。
    if (root.querySelector("dialog[open]")) return false;
    editor.focus();
    if (editor.ownerDocument.activeElement !== editor) return false;
    observer?.disconnect();
    return true;
  };
  if (focus()) return;
  observer = new MutationObserver(focus);
  observer.observe(root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["contenteditable", "hidden", "inert", "open"],
  });
  return () => observer?.disconnect();
}

type DialogActions = Pick<
  ComponentProps<typeof NotesModuleDialogs>,
  "onCreateNote" | "onCreateFolder" | "onRename" | "onVersion" | "onMove" | "onRemoved"
>;

interface DialogCommandSource {
  allowCreate: boolean;
  creatingNote: RefObject<boolean>;
  newNote: RefObject<{ path: string } | null>;
  vaultRef: RefObject<string>;
  vaultId: string;
  run<T>(capability: string, input: unknown): Promise<T | null>;
  setDialog(dialog: DialogState): void;
  setError(error: string | null): void;
  openNote(path: string): void;
  expandTo(path: string): void;
  holdOpenPaths<T>(from: string, move: () => Promise<T>): Promise<T>;
  beforeMove(note: NoteRef): Promise<boolean>;
  remapSelected(from: string, to: string): void;
  feedback: ReturnType<typeof useWorkbenchFeedback>;
  refresh(): Promise<unknown>;
}

/** The existing dialog submit sequences. The shell supplies the one true
 * creation gate, document move barrier, write call and tab remapping. */
export function notesDialogActions({
  allowCreate,
  creatingNote,
  newNote,
  vaultRef,
  vaultId,
  run,
  setDialog,
  setError,
  openNote,
  expandTo,
  holdOpenPaths,
  beforeMove,
  remapSelected,
  feedback,
  refresh,
}: DialogCommandSource): DialogActions {
  return {
    onCreateNote: async (v) => {
      if (!allowCreate || creatingNote.current) return;
      creatingNote.current = true;
      const r = await run<{ path: string }>("notes.create", {
        name: v.name,
        ...(v.folder ? { folder: v.folder } : {}),
        ...noteTemplateInput(v.template),
      });
      creatingNote.current = false;
      if (r && vaultRef.current === vaultId) {
        newNote.current = r;
        setDialog(null);
        openNote(r.path);
      }
    },
    onCreateFolder: async (parent, name) => {
      const invalid = validateName(name);
      if (invalid) return setError(invalid);
      const path = parent ? `${parent}/${name}` : name;
      if (await run("folders.create", { path })) {
        setDialog(null);
        expandTo(path);
      }
    },
    onRename: (note, name) =>
      holdOpenPaths(note.path, async () => {
        if (!(await beforeMove(note))) return;
        const r = await run<{ moved: Record<string, string> }>("notes.rename", {
          path: note.path,
          newName: name,
        });
        if (r) {
          for (const [from, to] of Object.entries(r.moved)) remapSelected(from, to);
          setDialog(null);
        }
      }),
    onVersion: async (note, title) => {
      if (!(await beforeMove(note))) return; // 先把未保存的修改落盘，版本里才是眼前这份内容
      if (await run("history.checkpoint", { path: note.path, title })) setDialog(null);
    },
    onMove: (note, dir) =>
      holdOpenPaths(note.path, async () => {
        if (!(await beforeMove(note))) return;
        const r = await run<{ moved: Record<string, string> }>("notes.move", {
          path: note.path,
          targetDir: dir,
        });
        if (r) {
          for (const [from, to] of Object.entries(r.moved)) remapSelected(from, to);
          setDialog(null);
        }
      }),
    onRemoved: (result) => {
      feedback(result.disposition === "trash" ? `${result.path} 已移到系统回收站` : `${result.path} 已永久删除`);
      void refresh();
    },
  };
}
