import { Button } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import type { SyncStatus } from "./types.js";

// A successful read can legitimately describe an offline, unconfigured or
// unknown last operation. A failed read with cached data cannot attest write access.
export function useSyncStatus() {
  const status = useCapability<SyncStatus>("sync.status", {});
  const current = status.isSuccess && !status.isError && !status.isPaused ? status.data : undefined;
  const writable = !!current && current.name !== "read-only";
  const notice =
    status.isError || status.isPaused ? (
      <p role="alert" className="version-status-danger">
        无法确认同步状态
        <Button onClick={() => void status.refetch()} disabled={status.isFetching}>
          重试读取
        </Button>
      </p>
    ) : !current ? (
      <p role="status">正在读取同步状态</p>
    ) : null;
  return { current, writable, ready: writable && !status.isFetching, notice };
}
