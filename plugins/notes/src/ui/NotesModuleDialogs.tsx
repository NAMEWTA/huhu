import type { Settings } from "@huhu/contracts";
import { Button, Dialog } from "@huhu/ui";
import { SystemDeleteDialog } from "@huhu/workbench";
import type { ComponentProps } from "react";
import { n, t } from "./i18n.js";
import { MoveDialog, NameDialog, NewNoteDialog } from "./NoteDialogs.js";
import type { NoteRef } from "./NoteExplorer.js";
import type { DialogState } from "./NotesModule.js";

interface NotesModuleDialogsProps {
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
}

/** Only the native dialog presentation and its retained contents. The parent
 * still owns write authority, document flushing, generation checks and all mutations. */
export function NotesModuleDialogs({
  dialog,
  requestedDialog,
  dialogVersion,
  locale,
  error,
  allowCreate,
  folderOptions,
  creatingDaily,
  onClose,
  onCloseDaily,
  onCreateDaily,
  onCreateNote,
  onCreateFolder,
  onRename,
  onVersion,
  onMove,
  beforeDelete,
  onRemoved,
}: NotesModuleDialogsProps) {
  return (
    <>
      {dialog?.kind === "daily" ? (
        <Dialog
          open={requestedDialog?.kind === "daily"}
          testId="create-daily-note"
          title={locale === "en" ? "Create daily note" : "创建日记"}
          error={error}
          onClose={onCloseDaily}
          actions={
            <>
              <Button disabled={creatingDaily} onClick={onClose}>
                {locale === "en" ? "Cancel" : "取消"}
              </Button>
              <Button variant="primary" disabled={creatingDaily} onClick={() => void onCreateDaily(dialog.date)}>
                {creatingDaily ? (locale === "en" ? "Creating…" : "正在创建…") : locale === "en" ? "Create" : "创建"}
              </Button>
            </>
          }
        >
          <p>{locale === "en" ? `Create a daily note for ${dialog.date}?` : `创建 ${dialog.date} 的日记？`}</p>
        </Dialog>
      ) : null}
      {dialog?.kind === "new" ? (
        <NewNoteDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "new"}
          quick={dialog.quick === true}
          folder={dialog.folder}
          folders={folderOptions.includes(dialog.folder) ? folderOptions : [...folderOptions, dialog.folder]}
          error={allowCreate ? error : "当前资料库不可写，无法新建笔记。"}
          disabled={!allowCreate}
          onClose={onClose}
          onCreate={onCreateNote}
        />
      ) : null}
      {dialog?.kind === "folder" ? (
        <NameDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "folder"}
          title={n.newFolderTitle}
          description={`保存到 ${dialog.parent || "资料库根目录"}`}
          label={n.fileName}
          submit={n.createFolder}
          error={error}
          onClose={onClose}
          onSubmit={(name) => onCreateFolder(dialog.parent, name)}
        />
      ) : null}
      {dialog?.kind === "rename" ? (
        <NameDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "rename"}
          title={n.renameTitle}
          description={n.renameDesc}
          label={t.rename}
          initial={dialog.note.path.split("/").at(-1)?.replace(/\.md$/, "") ?? ""}
          submit={n.renameTitle}
          error={error}
          onClose={onClose}
          onSubmit={(name) => onRename(dialog.note, name)}
        />
      ) : null}
      {dialog?.kind === "version" ? (
        <NameDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "version"}
          title={n.saveVersionTitle}
          description={n.saveVersionDesc}
          label={n.versionName}
          initial=""
          submit={n.menu.saveVersion}
          error={error}
          onClose={onClose}
          onSubmit={(title) => onVersion(dialog.note, title)}
        />
      ) : null}
      {dialog?.kind === "move" ? (
        <MoveDialog
          key={dialogVersion}
          open={requestedDialog?.kind === "move"}
          note={dialog.note}
          folders={folderOptions}
          error={error}
          onClose={onClose}
          onMove={(dir) => onMove(dialog.note, dir)}
        />
      ) : null}
      {requestedDialog?.kind === "delete" ? (
        <SystemDeleteDialog
          capability="notes.delete"
          entries={requestedDialog.paths.map((path) => ({ path, input: { path } }))}
          beforeDelete={beforeDelete}
          onClose={onClose}
          onRemoved={onRemoved}
          testId="notes-delete-dialog"
          confirmTestId="notes-delete-confirm"
        />
      ) : null}
    </>
  );
}
