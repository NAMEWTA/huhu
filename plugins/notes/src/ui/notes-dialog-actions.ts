import { noteTemplateInput } from "@huhu/contracts";
import type { useWorkbenchFeedback } from "@huhu/ui";
import type { ComponentProps, RefObject } from "react";
import { validateName } from "../shared/templates.js";
import type { NoteRef } from "./NoteExplorer.js";
import type { DialogState } from "./NotesModule.js";
import type { NotesModuleDialogs } from "./NotesModuleDialogs.js";

type DialogActions = Pick<ComponentProps<typeof NotesModuleDialogs>,
  "onCreateNote" | "onCreateFolder" | "onRename" | "onVersion" | "onMove" | "onRemoved">;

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
  allowCreate, creatingNote, newNote, vaultRef, vaultId, run, setDialog, setError, openNote, expandTo,
  holdOpenPaths, beforeMove, remapSelected, feedback, refresh,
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
