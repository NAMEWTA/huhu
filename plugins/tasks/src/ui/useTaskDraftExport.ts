import { copyText } from "@huhu/ui";
import { host } from "@huhu/workbench";
import type { TaskDto } from "@huhu/contracts";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { rescueText } from "./task-fields.js";
import type { EditorDraft, TaskEditorComparison, TaskEditorProps } from "./task-editor-types.js";

/** Export feedback belongs to the exact local draft revision, not the form layout. */
export function useTaskDraftExport({
  draft,
  tagInput,
  recovery,
  comparison,
  conflict,
  dirty,
  writable,
  folders,
  frozen,
  rescueDraft,
}: {
  draft: EditorDraft;
  tagInput: string;
  recovery: string | null;
  comparison: TaskEditorComparison | null;
  conflict: TaskDto | null;
  dirty: boolean;
  writable: boolean;
  folders: TaskEditorProps["folders"];
  frozen: RefObject<boolean>;
  rescueDraft(): EditorDraft;
}) {
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const exportRevision = useRef(0);
  const clipboardLimit = 100_000;
  useLayoutEffect(() => {
    exportRevision.current++;
    if (exportNotice === null) return;
    // Retire feedback for the previous revision, including pending save dialogs.
    const unresolvedDraft = conflict || recovery || (!writable && dirty);
    const value = rescueDraft();
    setExportNotice(
      unresolvedDraft && (value.body.length > clipboardLimit || rescueText(value, folders).length > clipboardLimit)
        ? "当前草稿可另存为文本文件。"
        : null,
    );
  }, [draft, tagInput, recovery, comparison, conflict, dirty, writable, folders]);

  const copyDraft = async () => {
    const text = rescueText(rescueDraft(), folders);
    const desktopHost = host();
    exportRevision.current++;
    // The desktop IPC resolves without writing above this UTF-16 length.
    if (desktopHost?.copyText && text.length > clipboardLimit) {
      setExportNotice("完整草稿超过桌面剪贴板的 100,000 字符上限，未复制。请另存为文本文件。");
      return false;
    }
    setExportNotice(null);
    return (await copyText(text, desktopHost?.copyText)) === "copied";
  };
  async function exportDraft() {
    const revision = ++exportRevision.current;
    const report = (message: string) => {
      if (!frozen.current && exportRevision.current === revision) setExportNotice(message);
    };
    try {
      const saved = await host()?.saveTextFile("任务草稿.txt", rescueText(rescueDraft(), folders));
      report(saved ? "完整草稿已另存为文本文件。" : "草稿未保存，请重新选择保存位置。");
    } catch {
      report("保存失败，请重试。");
    }
  }
  return { exportNotice, copyDraft, exportDraft };
}
