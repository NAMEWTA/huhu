import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { useWorkbenchTimeZone } from "./WorkbenchTimeZone.js";
import { Button, SettingsGroup } from "@huhu/ui";
import { useCapability } from "../engine-client/react.js";

export function StoragePendingOperations() {
  const { zone } = useWorkbenchTimeZone();
  const pending = useCapability<
    { opId: string; kind: string; state: string; createdAt: string; attention: string[] }[]
  >("vault.pendingOperations", {});
  return (
    <SettingsGroup title="未完成的操作" data-testid="storage-pending-ops">
      {pending.isError ? (
        <div role="alert">
          无法读取未完成的操作。 <Button onClick={() => void pending.refetch()}>重试读取</Button>
        </div>
      ) : pending.isPending ? (
        <p role="status">正在读取未完成的操作…</p>
      ) : (pending.data ?? []).length === 0 ? (
        <p className="hu-hint-text">没有未完成的操作。</p>
      ) : (
        <ul>
          {(pending.data ?? []).map((o) => (
            <li key={o.opId} data-testid="storage-pending-op">
              <code>{o.kind}</code> · {o.state === "needs_attention" ? "需要人工处理" : "写入中断"} ·{" "}
              {formatVaultInstant(o.createdAt, zone)}
              {o.attention.length > 0 ? <small className="hu-hint-text">（{o.attention.join("、")}）</small> : null}
            </li>
          ))}
        </ul>
      )}
      <p className="hu-hint-text">
        多文件操作（如重命名带链接的笔记）写到一半被中断时会记在这里；启动时会尝试回滚，无法回滚的需要你确认文件内容。
      </p>
    </SettingsGroup>
  );
}
