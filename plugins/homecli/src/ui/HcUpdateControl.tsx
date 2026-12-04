import { Button, IconButton } from "@huhu/ui";
import { queryKey, useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { RefreshCw } from "lucide-react";
import { useRef, type ReactNode } from "react";
import type { MachineSelection, MachineStatus, MachineUpdateState } from "../shared/machines.js";
import { usePolling } from "./WorkbenchAgentTree.js";

export function HcUpdateControl({
  machine,
  row = false,
  menuTarget,
  fallback,
  showResult = true,
  onChanged,
}: {
  machine?: (MachineSelection & Partial<Pick<MachineStatus, "state">>) | undefined;
  row?: boolean;
  menuTarget?: (status: ReactNode) => ReactNode;
  fallback?: string;
  showResult?: boolean;
  onChanged?(): void;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const query = useCapability<Record<string, MachineUpdateState>>("homecli.machines.updateState", {});
  const key = queryKey(engine.vaultId, "homecli.machines.updateState", {});
  const id = machine?.id ?? "local";
  const current = query.data?.[id];
  const busy = current?.phase === "checking" || current?.phase === "updating";
  const pending = useRef(false);
  usePolling(query.refetch, busy ? 500 : 3000);
  const summary =
    current?.phase === "checking"
      ? "检测中…"
      : current?.phase === "updating"
        ? "更新中…"
        : current?.phase === "latest"
          ? `已是最新 · HC ${current.version}`
          : current?.phase === "ahead"
            ? `当前 HC ${current.version} · 官方 HC ${current.latest}`
            : current?.phase === "updated"
              ? `已更新至 HC ${current.version}`
              : current?.reason && `${current.version ? `上次核实 · HC ${current.version} · ` : ""}${current.reason}`;

  const offline = machine?.state && machine.state !== "connected";
  const display = offline && !busy && current?.phase !== "failed" && current?.version ? `上次核实 · HC ${current.version}` : summary;
  const note = display ?? fallback;

  async function check() {
    if (busy || pending.current) return;
    pending.current = true;
    const save = (state: MachineUpdateState) => qc.setQueryData<Record<string, MachineUpdateState>>(key, (prior) => ({ ...prior, [id]: state }));
    save({ ...current, phase: "checking" });
    try {
      save(await engine.call<MachineUpdateState>("homecli.machines.checkUpdate", machine ? { target: { id: machine.id, name: machine.name } } : {}, { write: true }));
      onChanged?.();
    } catch (failure) {
      save({ ...current, phase: "failed", reason: failure instanceof Error ? failure.message : String(failure) });
    } finally {
      pending.current = false;
    }
  }

  const result = (
    <small role="status" className="homecli-hc-check-status" data-failed={current?.phase === "failed" || undefined}>
      {note}
    </small>
  );
  if (row || menuTarget) {
    return (
      <>
        {menuTarget?.(
          <small className="homecli-hc-check-status" data-failed={current?.phase === "failed" || undefined} aria-hidden>
            {note}
          </small>,
        )}
        <IconButton
          {...(menuTarget && { role: "menuitem", tabIndex: -1 })}
          icon={RefreshCw}
          label="检测与更新"
          className="homecli-hc-check"
          aria-description={`${machine?.name ?? "本机"} 的 HC`}
          aria-disabled={busy}
          onClick={() => void check()}
        />
        {menuTarget ? (
          <small role="status" className="homecli-hc-check-announcement">
            {note}
          </small>
        ) : (
          result
        )}
      </>
    );
  }

  return (
    <div className="homecli-hc-update">
      <Button variant="ghost" icon={RefreshCw} aria-label="检测与更新" title="检测与更新" aria-disabled={busy} onClick={() => void check()}>
        检测与更新
      </Button>
      {showResult && result}
    </div>
  );
}
