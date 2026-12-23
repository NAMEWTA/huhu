import { useWorkbenchTimeZone } from "@huhu/workbench";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import type { ReconnectProgress } from "../shared/preferences.js";

export function ReconnectSchedule({ progress }: { progress: ReconnectProgress }) {
  const { zone } = useWorkbenchTimeZone();
  return (
    <span role="status">
      {progress.nextAt ? (
        <>
          第 {progress.attempt} / {progress.total} 次重试安排在{" "}
          <time dateTime={progress.nextAt}>{formatVaultInstant(progress.nextAt, zone, { seconds: true })}</time>
        </>
      ) : (
        <>
          正在进行第 {progress.attempt} / {progress.total} 次重连
        </>
      )}
    </span>
  );
}
