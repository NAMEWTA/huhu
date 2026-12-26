import { refreshNoteReads } from "./note-read-models.js";
import type { KnowledgeCapabilityOutput } from "@huhu/contracts";
import { Button, Dialog, DialogPresence } from "@huhu/ui";
import { useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { useRef, useState } from "react";
const message = (failure: unknown) => (failure instanceof Error ? failure.message : String(failure));

export function KnowledgeRestoreNotice({ writable }: { writable: boolean }) {
  const api = useEngine();
  const cache = useQueryClient();
  const status = useCapability<KnowledgeCapabilityOutput<"knowledge.restore.status">>(
    "knowledge.restore.status",
    {},
    { enabled: writable },
  );
  const cancel = useRef<HTMLButtonElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!status.data?.isolated) return null;
  const acknowledge = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.call(
        "knowledge.restore.approve",
        { expectedDeletionEpoch: status.data!.deletionEpoch },
        { write: true },
      );
      await refreshNoteReads(cache, api.vaultId, "restore");
      setConfirm(false);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="notes-restore-notice">
      <p role="status">恢复的知识已隔离。无法证明旧备份含有后续全部删除记录。</p>
      <Button onClick={() => setConfirm(true)}>核对恢复治理</Button>
      <DialogPresence>
        {(presentation) =>
          confirm && (
            <Dialog
              compact
              {...presentation}
              title="确认恢复治理"
              initialFocusRef={cancel}
              error={error}
              onClose={() => {
                if (!busy) setConfirm(false);
              }}
              actions={
                <>
                  <Button ref={cancel} disabled={busy} onClick={() => setConfirm(false)}>
                    取消
                  </Button>
                  <Button loading={busy} onClick={() => void acknowledge()}>
                    确认已核对
                  </Button>
                </>
              }
            >
              <p>确认后可在本机查看恢复的受管内容。已有遗忘记录继续生效，来源用途、外部主体和自动化计划须重新配置。</p>
            </Dialog>
          )
        }
      </DialogPresence>
    </div>
  );
}
