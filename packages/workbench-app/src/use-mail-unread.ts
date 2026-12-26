import type { PluginStatus } from "@huhu/contracts";
import { useCapability, useEngineEvents, useHasCapability } from "@huhu/workbench";

/** 与邮件账号栏共用同一个查询。未启动、未授权或任一账号的摘要未知时不推测未读数。 */
export function useMailUnread() {
  const plugins = useCapability<PluginStatus[]>("plugins.list");
  const permitted = useHasCapability("mail.accounts.list");
  const enabled =
    permitted && plugins.data?.some((plugin) => plugin.id === "mail" && plugin.runtimeState === "active") === true;
  const accounts = useCapability<{ accounts: { mailbox?: { unread: number } | null }[] }>(
    "mail.accounts.list",
    { includeMailboxSummary: true },
    { enabled },
  );
  useEngineEvents((event) => {
    if (!enabled || event.type !== "entity.changed" || !("kind" in event.payload)) return;
    const { kind } = event.payload;
    if (kind === "mail-message" || kind === "mail-mailbox" || kind === "mail-account" || kind === "mail-cache")
      void accounts.refetch({ cancelRefetch: false });
  });
  const rows = accounts.data?.accounts;
  if (!enabled || accounts.isError || !rows?.every((row) => row.mailbox)) return null;
  return rows.reduce((total, row) => total + (row.mailbox?.unread ?? 0), 0);
}
