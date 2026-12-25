import { Banner } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import type { useTaskDraft } from "./task-drafts.js";

export function taskEditorStorageBanner({ slot, draftInvalid, writable, deleteCorruptDraft }: {
  slot: ReturnType<typeof useTaskDraft>;
  draftInvalid: boolean;
  writable: boolean;
  deleteCorruptDraft(): Promise<void>;
}) {
  const storageIssue = slot.error || (draftInvalid ? "无法读取本机草稿，请检查草稿后重试。" : "");
  const storageBanner = storageIssue ? (
    <Banner
      tone="danger"
      action={
        !slot.ready ? (
          <Button onClick={slot.retry}>重新读取草稿</Button>
        ) : draftInvalid && writable ? (
          <Button
            onClick={deleteCorruptDraft}
          >
            删除损坏的草稿
          </Button>
        ) : undefined
      }
    >
      {storageIssue}
    </Banner>
  ) : null;
  return storageBanner;
}
