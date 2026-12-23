import { Button } from "@huhu/ui";
import { Unplug } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { MachineStatus } from "../shared/machines.js";

export function MachineOfflineNotice({
  machine,
  hasLayout,
  onConnect,
  onManage,
  checkUpdate,
}: {
  machine?: MachineStatus | undefined;
  hasLayout?: boolean;
  onConnect?: (() => Promise<void>) | undefined;
  onManage?: (() => void) | undefined;
  checkUpdate?: ReactNode;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<string>();
  const needsLogin = ["needs_login", "needs_fingerprint", "host_key", "auth_failed"].includes(machine?.state ?? "");
  const needsUpdate = ["needs_update", "incompatible", "hc_missing"].includes(machine?.state ?? "");

  async function connect() {
    if (!onConnect || pending.current) return;
    pending.current = true;
    setBusy(true);
    setReason(undefined);
    try {
      await onConnect();
    } catch (error) {
      setReason(error instanceof Error ? error.message : String(error));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="homecli-relay-notice">
      <Unplug aria-hidden size={16} />
      <span role="status">
        {machine
          ? hasLayout
            ? "显示上次布局，终端状态待核对。"
            : "目标机未连接，终端状态待核对。"
          : "目标机器待绑定。"}
      </span>
      {needsUpdate && checkUpdate
        ? checkUpdate
        : needsLogin || !machine
          ? onManage && (
              <Button variant="secondary" onClick={onManage}>
                机器管理
              </Button>
            )
          : onConnect && (
              <Button
                variant="secondary"
                disabled={busy || machine.state === "connecting"}
                onClick={() => void connect()}
              >
                {busy || machine.state === "connecting" ? "连接中…" : "重新连接"}
              </Button>
            )}
      {(reason ?? machine?.why) && <small role="status">{reason ?? machine?.why}</small>}
    </div>
  );
}
