import type { TaskFolderTree } from "@huhu/contracts";
import type { ConflictField } from "@huhu/ui";
import type { EditorDraft } from "./TaskEditor.js";
import { t } from "./i18n.js";

export function taskFields(draft: EditorDraft, folders: TaskFolderTree["folders"]) {
  const folder = folders.find((item) => item.id === draft.folderId);
  const target = draft.target;
  const history = target?.mode === "resume" ? target.history : undefined;
  return {
    [t.editor.name]: draft.title,
    [t.editor.body]: draft.body,
    [t.editor.folder]: draft.folderId ? (folder ? folder.path.join(" / ") + " · " : "") + draft.folderId : t.folderRoot,
    [t.editor.type]: draft.type === "agent" ? t.editor.agent : t.editor.human,
    [t.editor.tags]: draft.tags.map((tag) => "#" + tag).join(" "),
    [t.editor.due]: draft.due ?? "",
    最早派遣时间: draft.availableAt ?? "",
    工作区: draft.spaceId ?? "",
    "Agent CLI": draft.provider ?? "",
    模型: draft.model ?? "",
    推理强度: draft.effort ?? "",
    快速模式: draft.fast ? "开启" : "关闭",
    工作区权限: draft.profile === "workspace-write" ? "允许写入" : draft.profile === "read-only" ? "只读" : "",
    会话目标:
      target?.mode === "existing"
        ? "现有会话 · " + target.sessionId
        : target?.mode === "resume"
          ? "原生历史 · " + target.nativeSessionId
          : target
            ? "新建会话"
            : "",
    历史记录: history?.historyId ?? "",
    历史修订: history?.historyRevision ?? "",
    历史设备: history?.machineId ?? "",
    历史工作区: history?.spaceId ?? "",
    工作区修订: history ? String(history.spaceRevision) : "",
    前置任务: draft.prerequisiteId ?? "",
    提醒时间: draft.reminderAt ?? "",
  } satisfies Record<string, string>;
}

export function conflictFields(
  local: EditorDraft,
  latest: EditorDraft,
  folders: TaskFolderTree["folders"],
): ConflictField[] {
  const before: Record<string, string> = taskFields(latest, folders);
  return Object.entries(taskFields(local, folders)).map(([label, value]) => ({
    label,
    local: value,
    latest: before[label] ?? "",
  }));
}

export function rescueText(draft: EditorDraft, folders: TaskFolderTree["folders"]) {
  return Object.entries(taskFields(draft, folders))
    .map(([label, value]) => label + "\n" + value)
    .join("\n\n");
}
