import type { Settings } from "@huhu/contracts";
import { isValidVaultTimeZone } from "@huhu/contracts/vault-time";
import { Button } from "@huhu/ui";
import { useCapability } from "../engine-client/react.js";

export function useWorkbenchTimeZone() {
  const query = useCapability<Settings>("settings.get");
  const configured = query.data?.dateTime?.zone;
  const lastKnownZone = isValidVaultTimeZone(configured) ? configured : null;
  const error =
    query.error ??
    (query.data && !query.isFetching && !lastKnownZone ? new Error("请在全局设置中选择有效时区。") : null);
  return { zone: query.isError || query.isFetching ? null : lastKnownZone, lastKnownZone, error, retry: query.refetch };
}

export function WorkbenchTimeZoneStatus({ status }: { status: ReturnType<typeof useWorkbenchTimeZone> }) {
  if (status.zone) return null;
  if (!status.error) return <p role="status">正在读取工作台时区…</p>;
  return (
    <div>
      <p role="alert" className="hu-field-error">
        无法读取工作台时区。{status.error.message}
      </p>
      <Button type="button" onClick={() => void status.retry()}>
        重试
      </Button>
    </div>
  );
}

const timeZoneOptions = ["Asia/Taipei", "Asia/Shanghai", "UTC", "America/New_York", "Europe/London", "Asia/Tokyo"];

export function workbenchTimeZoneOptions(current: string | null): string[] {
  const available = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
  return [...new Set([...timeZoneOptions, ...(current ? [current] : []), ...available])];
}
