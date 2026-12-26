import { Button, useWorkbenchFeedback } from "@huhu/ui";
import { useCapability, useEngine, useHasCapability, useQueryClient } from "@huhu/workbench";
import { RefreshCw, X } from "lucide-react";
import { useRef, useState } from "react";

/** Rebuild the same Vault text index used by the command palette and the file filter. */
export function VaultTextIndex() {
  const engine = useEngine();
  const info = useCapability<{ readOnly: boolean; indexing: boolean }>("vault.info", { view: "metadata" });
  const cache = useQueryClient();
  const feedback = useWorkbenchFeedback();
  const allowed = useHasCapability("vault.reindex");
  const cancellable = useHasCapability("vault.reindexCancel");
  const running = useRef(false);
  const cancelling = useRef(false);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  if (engine.endpoint.host.kind !== "desktop" || !allowed || info.error || info.data?.readOnly !== false) return null;
  const rebuild = async () => {
    if (running.current || info.data?.indexing) return;
    running.current = true;
    setBusy(true);
    try {
      const { completed } = await engine.call<{ completed: boolean }>("vault.reindex", {}, { write: true });
      feedback(completed ? "资料库全文索引已重建" : "已取消重建全文索引", completed ? "success" : "info");
    } catch (error) {
      feedback(error instanceof Error ? error.message : String(error), "error");
    } finally {
      running.current = false;
      setBusy(false);
      void cache.invalidateQueries({ queryKey: [engine.vaultId, "vault.search"] });
      void cache.invalidateQueries({ queryKey: [engine.vaultId, "vault.info"] });
    }
  };
  const cancel = async () => {
    if (cancelling.current || !cancellable) return;
    cancelling.current = true;
    setStopping(true);
    try {
      const { cancelled } = await engine.call<{ cancelled: boolean }>("vault.reindexCancel", {}, { write: true });
      if (!cancelled) feedback("当前没有可取消的重建。首次建立索引时无法取消。", "info");
    } catch (error) {
      feedback(error instanceof Error ? error.message : String(error), "error");
    } finally {
      cancelling.current = false;
      setStopping(false);
      void cache.invalidateQueries({ queryKey: [engine.vaultId, "vault.info"] });
    }
  };
  return busy || info.data.indexing ? (
    <Button controlSize="compact" icon={X} loading={stopping} disabled={!cancellable} onClick={() => void cancel()}>
      取消重建全文索引
    </Button>
  ) : (
    <Button controlSize="compact" icon={RefreshCw} onClick={() => void rebuild()}>
      重建全文索引
    </Button>
  );
}
