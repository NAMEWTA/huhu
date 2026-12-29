import { CapabilityError } from "@huhu/workbench";
import type { DraftContent } from "../engine/draft-content.js";
import type { MailFolderSyncStatus } from "../engine/message-cache.js";
import type { mailDayWindow } from "../shared/mail-calendar.js";
import { type RemovalTarget } from "./MailAccountRemovalDialog.js";
import { type MailAccountStatus } from "./MailAccountRow.js";
import { type RelatedDraft } from "./MailReader.js";
import { type SyncState } from "./MailSyncSettings.js";
import type { MailAccount, MailAccountRowData } from "./mail-types.js";

export const emptyAccounts: MailAccountRowData[] = [];
export const isMailboxQuery = (name: unknown) =>
  name === "mail.messages.latest" || name === "mail.sync.status" || String(name).startsWith("mail.conversations.");
const refreshErrors: Record<string, string> = {
  "oauth-reauthorize": "服务已拒绝当前授权，请重新授权。",
  "oauth-not-configured": "当前 Engine 主机没有此邮箱的授权客户端配置。",
  "gmail-api-account": "Gmail 返回的账号与当前邮箱不一致。",
  "gmail-api-unavailable": "Gmail API 暂时不可用，已同步邮件仍可查看，请稍后重试。",
  "graph-api-auth": "Microsoft Graph 未接受当前授权，请重新授权。",
  "graph-api-unavailable": "Microsoft Graph 暂时不可用，已同步邮件仍可查看，请稍后重试。",
};
export const graphFallbackLabels = {
  "grant-unavailable": "当前账号没有可用的 Graph 授权",
  "graph-metadata-only": "Graph 权限仅覆盖邮件基本信息",
  "wrong-resource": "Graph 授权返回了其他资源的凭据",
  "graph-api-auth": "Graph 未接受当前授权",
  "graph-api-permission": "Graph 拒绝访问收件箱",
  "graph-api-unavailable": "Graph 暂时无法连接",
};

export function syncLabel(
  sync: MailFolderSyncStatus | null | undefined,
  exchange: boolean,
  { refreshing, externalSyncing, isError }: { refreshing: boolean; externalSyncing: boolean; isError: boolean },
) {
  const progress = refreshing ? "正在同步目录…" : externalSyncing ? "正在同步邮箱…" : "";
  const history = isError ? "无法读取目录同步状态" : sync ? syncHistory(sync, exchange) : "";
  return [progress, history].filter(Boolean).join(" · ") || "等待首次同步";
}
function syncHistory(sync: MailFolderSyncStatus, exchange: boolean) {
  if (sync.transport === "gmail") {
    const recovery =
      sync.recovery === "history-expired"
        ? " · 已重新同步最新邮件"
        : sync.recovery === "history-window"
          ? " · 待同步变更较多，已重新扫描"
          : "";
    return `Gmail API · 收件箱 · 最近最多 ${sync.limit} 封${recovery}`;
  }
  if (sync.transport === "graph")
    return `Microsoft Graph · 收件箱 · 最近最多 ${sync.limit} 封${sync.recovery === "delta-expired" ? " · 已重新同步最新邮件" : ""}`;
  const fallback =
    sync.fallback === "gmail-api-permission"
      ? " · Gmail API 权限不足或未启用"
      : sync.fallback === "gmail-api-auth"
        ? " · Gmail API 未接受当前授权"
        : "";
  return `${exchange ? "Exchange IMAP" : "IMAP"} · 所选目录 · 最近最多 ${sync.limit} 封${fallback}`;
}
export const accountTitle = ({ definition: { settings } }: MailAccount) => settings.label || settings.email;
export const canRefreshAccount = (account: MailAccount) =>
  account.authState["account-password"] === "configured" && account.definition.folders.length > 0;
export const refreshErrorMessage = (err: unknown) =>
  err instanceof CapabilityError ? (refreshErrors[String(err.details?.reason)] ?? err.message) : "无法刷新此目录。";

export function accountStatus(
  row: MailAccountRowData,
  busy: boolean,
  failure: string | undefined,
  scheduled: SyncState["accounts"][number] | undefined,
  summaryError: boolean,
): MailAccountStatus {
  if (busy) return { text: "同步中…" };
  if (row.authState["account-password"] !== "configured")
    return { text: row.definition.oauth ? "需要检查授权" : "凭据待检查", warning: true };
  if (failure) return { text: failure, warning: true };
  if (scheduled?.phase === "retrying") return { text: "同步异常，等待重试", warning: true };
  if (summaryError || row.mailbox === null) return { text: "无法读取同步状态", warning: true };
  return { text: row.mailbox?.synced ? "已同步" : "等待首次同步" };
}

export type AccountDialog =
  | { kind: "add" }
  | { kind: "repair" | "rename"; account: MailAccount }
  | { kind: "remove"; target: RemovalTarget };
export type ConversationSelection = { id: string; offset: number; contactFilter: string };
export type MailTimeWindow = ReturnType<typeof mailDayWindow>;
export const conversationPageSize = 20;

export function relatedDraft(draft: RelatedDraft, original: string): DraftContent {
  const { kind, seed } = draft;
  const empty: DraftContent = {
    accountId: seed.accountId,
    to: [],
    cc: [],
    bcc: [],
    subject: "",
    body: { type: "doc", content: [{ type: "paragraph" }] },
  };
  if (kind === "new-topic") return { ...empty, ...seed };
  const excerpt = original.trimEnd().slice(0, 24_000).split(/\r?\n/);
  const lines = excerpt.slice(0, 300);
  if (original.length > 24_000 || excerpt.length > 300) lines.push("…（引用已截短）");
  const makeParagraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
  const attribution =
    kind === "forward" ? (seed.forward.from ? `转发自 ${seed.forward.from}` : "转发的原邮件") : "引用原邮件";
  const quoted = original.trim()
    ? [makeParagraph(attribution), ...lines.map((line) => makeParagraph(`> ${line}`))]
    : [];
  const writing =
    kind === "reply" && draft.suggestion
      ? draft.suggestion.split(/\r\n|[\n\r]/).map((line) => (line ? makeParagraph(line) : { type: "paragraph" }))
      : [{ type: "paragraph" }];
  return { ...empty, ...seed, body: { type: "doc", content: [...writing, ...quoted] } };
}
