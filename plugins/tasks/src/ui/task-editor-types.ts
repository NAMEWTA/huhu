import type { TaskDto, TaskFolderTree } from "@huhu/contracts";
import type { ReactNode } from "react";
import type { draftToWritable, TaskDraft } from "../shared/draft.js";
import type { CreateIntent, QuickSource } from "./task-drafts.js";
import type { TaskDetailSnapshot } from "./detail-draft.js";

export type EditorDraft = TaskDraft & { prerequisiteId?: string | undefined; reminderAt?: string | null | undefined };

export interface TaskEditorProps {
  open: boolean;
  task: TaskDto | null;
  initial?: Partial<EditorDraft>;
  draftScope?: string;
  quickSource?: QuickSource | undefined;
  candidates?: readonly TaskDto[];
  folders: TaskFolderTree["folders"];
  onClose(): void;
  onClosed?(): void;
  onOpenPath?(path: string, stillCurrent?: () => boolean): void;
  retainEditingTask?(task: TaskDto | null): void;
  detail?: {
    locked: boolean;
    lockReason: ReactNode;
    actions: ReactNode;
    status: ReactNode;
    completion: ReactNode;
    reminders: ReactNode;
    dependencies: ReactNode;
  };
  writable?: boolean;
  onCreate?(
    input: ReturnType<typeof draftToWritable> & { prerequisiteIds?: string[] },
    reminderAt: string | null | undefined,
    intent: CreateIntent,
    mayStartReminder: () => boolean,
  ): Promise<{ task: TaskDto; reminderDeferred: boolean }>;
  onSaved(saved: TaskDto, source?: QuickSource): void;
}

export type TaskEditorComparison = {
  latest: TaskDto;
  draft: TaskDraft;
  retry: TaskDetailSnapshot["inFlight"];
};
export type TaskEditorSet = <K extends keyof EditorDraft>(key: K, value: EditorDraft[K]) => void;
export type TaskEditorSetDraft = (update: (draft: EditorDraft) => EditorDraft, immediate?: boolean) => void;
