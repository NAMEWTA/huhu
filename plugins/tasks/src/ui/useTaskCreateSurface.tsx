import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import { Button } from "@huhu/ui";
import type { EngineClient } from "@huhu/workbench";
import { Plus } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { t } from "./i18n.js";
import { taskCreateAndReminder } from "./task-create-and-reminder.js";
import type { QuickSource } from "./task-drafts.js";
import type { EditorDraft } from "./task-editor-types.js";
import { TaskEditor } from "./TaskEditor.js";
import { TaskQuickAdd, type useTaskQuickDraft } from "./TaskQuickAdd.js";

type EditorInput = {
  scope: string;
  initial: Partial<EditorDraft>;
  source: QuickSource | undefined;
  clearQuickDraft(source: QuickSource | undefined): void;
};
type EditorState = EditorInput & { open: boolean; session: number };

type CreateReady = (show: () => void) => () => void;

export function useTaskCreateSurface({
  engine,
  folders,
  tasks,
  writable,
  quick,
  draftScope,
  createReady,
  onCreateReady,
  onReminderFailure,
  onCreated,
}: {
  engine: EngineClient;
  folders: TaskFolderTree["folders"];
  tasks: TaskDto[];
  writable: boolean;
  quick: ReturnType<typeof useTaskQuickDraft>;
  draftScope: string;
  createReady: boolean;
  onCreateReady: CreateReady | undefined;
  onReminderFailure: (notice: { id: string; message: string }) => void;
  onCreated: (task: TaskDto) => void;
}) {
  // One owner spans quick input, the registered action and the keyed detail dialog.
  const detailedOpen = useRef(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const editorSession = useRef(0);
  const {
    draft: quickTitle,
    folderId: quickFolder,
    due: quickDue,
    source: quickSource,
    isSending,
    clearSubmittedText,
  } = quick;
  const openDetailed = useCallback(() => {
    if (!writable || detailedOpen.current || isSending()) return;
    detailedOpen.current = true;
    const session = ++editorSession.current;
    setEditor({
      open: true,
      session,
      scope: draftScope,
      initial: { title: quickTitle, folderId: quickFolder, ...(quickDue && { due: quickDue }) },
      source: quickSource,
      clearQuickDraft: clearSubmittedText,
    });
  }, [writable, isSending, draftScope, quickTitle, quickFolder, quickDue, quickSource, clearSubmittedText]);
  const committedCreate = useRef(openDetailed);
  useLayoutEffect(() => {
    committedCreate.current = openDetailed;
  }, [openDetailed]);
  useLayoutEffect(() => {
    if (!createReady || !onCreateReady) return;
    let live = true;
    const unregister = onCreateReady(() => {
      if (live) committedCreate.current();
    });
    return () => {
      live = false;
      unregister();
    };
  }, [createReady, onCreateReady]);

  const createAction = (
    <Button
      icon={Plus}
      variant="primary"
      disabled={!writable || quick.loading || quick.checking || quick.sending}
      aria-haspopup="dialog"
      data-testid="task-new"
      onClick={openDetailed}
    >
      {t.create}
    </Button>
  );
  const entry = (
    <TaskQuickAdd
      {...quick}
      folders={folders}
      readOnly={!writable}
      onSubmit={() => {
        if (!detailedOpen.current) void quick.onSubmit();
      }}
      onDetailed={openDetailed}
    />
  );
  const editorNode = editor ? (
    <TaskEditor
      key={editor.session}
      open={editor.open}
      onClosed={() =>
        setEditor((current) => (current?.session === editor.session && !current.open ? null : current))
      }
      task={null}
      initial={editor.initial}
      folders={folders}
      candidates={tasks}
      writable={writable}
      draftScope={editor.scope}
      quickSource={editor.source}
      onCreate={taskCreateAndReminder(engine, writable, onReminderFailure)}
      onClose={() => {
        detailedOpen.current = false;
        setEditor({ ...editor, open: false });
      }}
      onSaved={(saved, source) => {
        detailedOpen.current = false;
        editor.clearQuickDraft(source);
        setEditor({ ...editor, open: false });
        onCreated(saved);
      }}
    />
  ) : null;
  return { createAction, entry, editorNode };
}
