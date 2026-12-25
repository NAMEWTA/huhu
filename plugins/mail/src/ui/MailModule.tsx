import { useWebSelection } from "@huhu/workbench/web-location";
import type { Settings } from "@huhu/contracts";
import { isValidVaultTimeZone } from "@huhu/contracts/vault-time";
import {
  ActionMenu,
  IconButton,
  useTextCopy,
  type DialogPresentation,
  DialogPresence,
  Banner,
  controlMotion,
  CopyFeedbackButton,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  PageLayout,
  SearchBox,
  Select,
  SlideDrawer,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { MasterDetailPane } from "@huhu/ui/master-detail";
import { Button, ContentButton } from "@huhu/ui/controls";
import {
  useHasCapability,
  ModuleReadsActive,
  mailCacheObservation,
  browserSessionLifetime,
  queryKey,
  CapabilityError,
  host,
  onOpenMailDeliveryRequest,
  registerExitParticipant,
  localExitRequest,
  registerFlusher,
  takeAutomationSource,
  useCapability,
  useEngine,
  useEngineEvents,
  useQueryClient,
  type ExitParticipant,
  type ModuleProps,
} from "@huhu/workbench";
import { ChevronRight, Folder, Mail, MoreHorizontal, Plus, Search } from "lucide-react";
import {
  useCallback,
  useContext,
  useSyncExternalStore,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import type { DraftContent } from "../engine/draft-content.js";
import type {
  ConversationMessage,
  ConversationMessagesPage,
  ConversationSummary,
  ConversationsPage,
  LocatedMessage,
  MailLocationTarget,
} from "../engine/conversations.js";
import type { MailFolderSyncStatus } from "../engine/message-cache.js";
import { mailPreset, type MailProvider } from "../shared/presets.js";
import type { mailDayWindow, MailPeriod } from "../shared/mail-calendar.js";
import { isPublicMailFolder } from "../shared/mail-folder-visibility.js";
import { MailAccountDialog } from "./MailAccountDialog.js";
import { MailAccountNameDialog } from "./MailAccountNameDialog.js";
import { MailAccountRemovalDialog, type RemovalTarget } from "./MailAccountRemovalDialog.js";
import { MailAccountRow, type MailAccountAction, type MailAccountStatus } from "./MailAccountRow.js";
import { MailCacheSettings } from "./MailCacheSettings.js";
import { MailAiApprovals } from "./MailAiApprovals.js";
import { MailAiSettings } from "./MailAiSettings.js";
import { submissionPending } from "./outbox-recovery.js";
import { MailDraftPlans } from "./MailDraftPlans.js";
import { MailComposer, type MailComposerLeave } from "./MailComposer.js";
import { MailAvatar, MailTime } from "./MailPresentation.js";
import { MailReader, type ReaderCommand, type RelatedDraft } from "./MailReader.js";
import { deliveryLabels, MailOutbox, RecipientDeliveryList } from "./MailOutbox.js";
import { MailPaneSeparator, useMailColumn } from "./MailPaneSeparator.js";
import { MailSearch } from "./MailSearch.js";
import { MailSyncSettings, type SyncState } from "./MailSyncSettings.js";
import { MailSubsetSettings } from "./MailSubsetSettings.js";
import { onMailNotificationRequest } from "./mail-notification-command.js";
import { onMailSearchRequest } from "./mail-search-command.js";
import type { DeliverySummary, Draft, DraftSummary, MailAccount, MailAccountRowData } from "./mail-types.js";
import { useMailPaneWidths } from "./useMailPaneWidths.js";
import {
  MailReadRevision,
  useMailDayWindow,
  useMailDocumentVisible,
  useMailReadObservation,
} from "./mail-observation.js";

const emptyAccounts: MailAccountRowData[] = [];
const isMailboxQuery = (name: unknown) =>
  name === "mail.messages.latest" || name === "mail.sync.status" || String(name).startsWith("mail.conversations.");
const refreshErrors: Record<string, string> = {
  "oauth-reauthorize": "服务已拒绝当前授权，请重新授权。",
  "oauth-not-configured": "当前 Engine 主机没有此邮箱的授权客户端配置。",
  "gmail-api-account": "Gmail 返回的账号与当前邮箱不一致。",
  "gmail-api-unavailable": "Gmail API 暂时不可用，已同步邮件仍可查看，请稍后重试。",
  "graph-api-auth": "Microsoft Graph 未接受当前授权，请重新授权。",
  "graph-api-unavailable": "Microsoft Graph 暂时不可用，已同步邮件仍可查看，请稍后重试。",
};
const graphFallbackLabels = {
  "grant-unavailable": "当前账号没有可用的 Graph 授权",
  "graph-metadata-only": "Graph 权限仅覆盖邮件基本信息",
  "wrong-resource": "Graph 授权返回了其他资源的凭据",
  "graph-api-auth": "Graph 未接受当前授权",
  "graph-api-permission": "Graph 拒绝访问收件箱",
  "graph-api-unavailable": "Graph 暂时无法连接",
};

function syncLabel(sync: MailFolderSyncStatus | null | undefined, exchange: boolean) {
  if (!sync) return "等待首次同步";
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
const accountTitle = ({ definition: { settings } }: MailAccount) => settings.label || settings.email;
const canRefreshAccount = (account: MailAccount) =>
  account.authState["account-password"] === "configured" && account.definition.folders.length > 0;
const refreshErrorMessage = (err: unknown) =>
  err instanceof CapabilityError ? (refreshErrors[String(err.details?.reason)] ?? err.message) : "无法刷新此目录。";

function accountStatus(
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

type AccountDialog =
  | { kind: "add" }
  | { kind: "repair" | "rename"; account: MailAccount }
  | { kind: "remove"; target: RemovalTarget };
type ConversationSelection = { id: string; offset: number; contactFilter: string };
type MailTimeWindow = ReturnType<typeof mailDayWindow>;
const conversationPageSize = 20;

function relatedDraft(draft: RelatedDraft, original: string): DraftContent {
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

export function MailModule({
  registerLeaveGuard,
  registerProtection,
  onNavigate,
}: Pick<ModuleProps, "registerLeaveGuard" | "registerProtection" | "onNavigate">) {
  const engine = useEngine();
  const active = useContext(ModuleReadsActive);
  const visible = useMailDocumentVisible();
  return (
    <ModuleReadsActive.Provider value={active && visible}>
      <MailWorkspace
        key={engine.vaultId}
        {...(registerLeaveGuard && { registerLeaveGuard })}
        {...(registerProtection && { registerProtection })}
        {...(onNavigate && { onNavigate })}
      />
    </ModuleReadsActive.Provider>
  );
}

function MailWorkspace({
  registerLeaveGuard,
  registerProtection,
  onNavigate,
}: Pick<ModuleProps, "registerLeaveGuard" | "registerProtection" | "onNavigate">) {
  const engine = useEngine();
  const query = useQueryClient();
  const cacheObservation = useMemo(() => mailCacheObservation(query, engine.vaultId), [query, engine]);
  const cacheRevision = useSyncExternalStore(
    cacheObservation.subscribe,
    cacheObservation.getSnapshot,
    cacheObservation.getSnapshot,
  );
  const access = useCapability<{ readOnly: boolean }>("vault.info");
  const accounts = useCapability<{
    available: boolean;
    accounts: MailAccountRowData[];
    pendingRemovals?: RemovalTarget[];
  }>("mail.accounts.list", { includeMailboxSummary: true });
  const syncSettings = useCapability<SyncState>("mail.sync.settings");
  const drafts = useCapability<{ drafts: DraftSummary[] }>("mail.drafts.list");
  const deliveries = useCapability<{ operations: DeliverySummary[] }>("mail.outbox.list");
  const settings = useCapability<Settings>("settings.get");
  const configuredZone = settings.data?.dateTime?.zone;
  const zone = isValidVaultTimeZone(configuredZone) ? configuredZone : null;
  const [period, setPeriod] = useState<MailPeriod>("all");
  const time = useMailDayWindow(period, zone);
  const readRevision = useMailReadObservation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsFromPlan, setSettingsFromPlan] = useState(false);
  const [sourceAccount, setSourceAccount] = useState<string>();
  const syncTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const source = takeAutomationSource(engine, "mail")?.source.object;
    if (!source) return;
    if (source.kind === "mail-draft") {
      setDraftId(source.id);
      setLibrary("drafts");
      return;
    }
    if (source.kind === "mail-outbox") {
      setOperationId(source.id);
      setLibrary("outbox");
      return;
    }
    setSourceAccount(source.id);
    setSettingsFromPlan(true);
    setSettingsOpen(true);
  }, [engine]);
  const [navigation, setNavigation] = useState<{
    revision: number;
    location: LocatedMessage | null;
    cacheRevision?: number;
  }>({
    revision: 0,
    location: null,
  });
  const noticeNavigation = useRef<AbortController | null>(null);
  const [library, setLibrary] = useState<"drafts" | "outbox" | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<{ accountId: string; path: string } | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [operationId, setOperationId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<AccountDialog | null>(null);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const {
    accountWidth,
    contactWidth,
    resize: resizePane,
    failed: paneSaveFailed,
    retry: retryPaneSaves,
    drain: drainPaneSaves,
    settled: paneSavesSettled,
    version: paneVersion,
  } = useMailPaneWidths(settings.data, access);
  const accountColumn = useMailColumn("accountWidth", accountWidth);
  const accountPaneId = useId();
  const rowRequests = useRef(new Map<string, AbortController>());
  const [rowSync, setRowSync] = useState<ReadonlyMap<string, { busy: boolean; failure?: string; failedAt?: number }>>(
    () => new Map(),
  );
  const [collapsed, setCollapsed] = useState<Set<MailProvider>>(() => new Set());
  const [composer, setComposerState] = useState<{ draft: Draft | null; seed?: DraftContent; inline: boolean } | null>(
    null,
  );
  const composerRef = useRef<typeof composer>(null);
  const composerVersion = useRef(0);
  const setComposer = useCallback((next: typeof composer) => {
    if (composerRef.current !== next) composerVersion.current++;
    composerRef.current = next;
    setComposerState(next);
  }, []);
  const [readingTarget, setReadingTarget] = useState<string | null>(null);
  const [restoringTarget, setRestoringTarget] = useState<string | null>(null);
  useEffect(() => {
    if (restoringTarget && readingTarget === restoringTarget) setRestoringTarget(null);
  }, [readingTarget, restoringTarget]);
  const routeLookup = useRef<AbortController | null>(null);
  useEffect(() => () => routeLookup.current?.abort(), []);
  const [readingMessage, setReadingMessage] = useState<string | null>(null);
  const [accountEpoch, setAccountEpoch] = useState(0);
  const [searchRevision, setSearchRevision] = useState(0);
  const composing = useRef(false);
  const returnToComposeTrigger = useRef(false);
  const composerSender = useRef<string | null>(null);
  const feedback = useWorkbenchFeedback("mail");
  // The workbench stores one navigation guard per module, so Mail checks both kinds of saves here.
  const composerGuard = useRef<(MailComposerLeave & { owner: NonNullable<typeof composer>; live: boolean }) | null>(
    null,
  );
  const registerComposerGuard = useCallback((owner: NonNullable<typeof composer>, leave: MailComposerLeave) => {
    const guard = { ...leave, owner, live: true };
    composerGuard.current = guard;
    return () => {
      // Activity hides effects, not the underlying editor state. Keep the exact
      // owner's live refs available to the outer retained ModuleProtection.
      if (composerGuard.current === guard) guard.live = false;
    };
  }, []);
  const leaveEpoch = useRef(0);
  useLayoutEffect(
    () =>
      engine.onSessionObservation((event) => {
        if (!event || event.type === "knowledge.policyChanged" || event.type === "engine.closing") leaveEpoch.current++;
      }),
    [engine],
  );
  const checkLeave = useCallback<ExitParticipant>(
    async (request) => {
      const epoch = leaveEpoch.current;
      const permission = () =>
        query.getQueryData<{ readOnly: boolean }>(queryKey(engine.vaultId, "vault.info"))?.readOnly;
      const initialPermission = permission();
      if (request.signal.aborted || !(await drainPaneSaves()) || request.signal.aborted) return false;
      const guardedComposer = composerRef.current;
      const guard = guardedComposer ? composerGuard.current : null;
      // A replacement can be queued before its effects register. Do not use the
      // preceding editor's result to approve or consume this one.
      if (guardedComposer && (guard?.owner !== guardedComposer || !guard.live)) return false;
      if ((await guard?.check(request)) === false || request.signal.aborted) return false;
      if (!(await drainPaneSaves()) || request.signal.aborted) return false;
      const approvedPermission = permission();
      const current = () => {
        const latest = composerGuard.current;
        return (
          !request.signal.aborted &&
          epoch === leaveEpoch.current &&
          permission() === approvedPermission &&
          !browserSessionLifetime(engine.endpoint)?.signal.aborted &&
          paneSavesSettled() &&
          composerRef.current === guardedComposer &&
          (!guardedComposer || (latest?.owner === guardedComposer && latest.live && latest.canLeave(request.reason)))
        );
      };
      // Every exit reason must recheck the actual latest edit and guard after all
      // awaits, not only the asynchronous cross-module admission.
      if ((initialPermission !== undefined && approvedPermission !== initialPermission) || !current()) return false;
      request.requireCurrent?.(current);
      request.onNavigationCommitted?.(current, () => {
        // The store has already checked current() immediately before commit.
        // Unknown but recoverable receipts keep their original parked editor.
        const latest = composerGuard.current;
        if (
          !guardedComposer ||
          composerRef.current !== guardedComposer ||
          latest?.owner !== guardedComposer ||
          !latest.canClear()
        )
          return;
        composing.current = false;
        composerSender.current = null;
        setComposer(null);
      });
      return true;
    },
    [drainPaneSaves, engine, paneSavesSettled, query, setComposer],
  );
  useLayoutEffect(() => registerLeaveGuard?.(checkLeave), [registerLeaveGuard, checkLeave]);
  const protection = useMemo(
    () => ({
      isProtected: () => {
        const owner = composerRef.current;
        const guard = composerGuard.current;
        return !paneSavesSettled() || (!!owner && (guard?.owner !== owner || !guard.canLeave("navigation")));
      },
      version: () => {
        const owner = composerRef.current;
        const guard = composerGuard.current;
        return JSON.stringify([
          composerVersion.current,
          owner && guard?.owner === owner ? guard.version() : null,
          paneVersion(),
        ]);
      },
      // Never create a second background writer using a disconnected Activity
      // editor. If it was parked by an exceptional action, the user can return to
      // the same retained page to save; normal live settlement uses the real guard.
      save: () => checkLeave(localExitRequest("vault")),
    }),
    [checkLeave, paneSavesSettled, paneVersion],
  );
  useLayoutEffect(() => registerProtection?.(protection), [registerProtection, protection]);
  useLayoutEffect(() => {
    const offExit = registerExitParticipant(checkLeave);
    const offFlush = registerFlusher(async () => {
      if (!(await drainPaneSaves())) throw new Error("无法保存邮件分栏宽度。");
    });
    return () => {
      offFlush();
      offExit();
    };
  }, [checkLeave, drainPaneSaves]);
  const [error, setError] = useState("");
  const composeTrigger = useRef<HTMLElement | null>(null);
  const accountActionTrigger = useRef<HTMLButtonElement | null>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const detailSearch = useRef<HTMLButtonElement>(null);
  const searchReturn = useRef<HTMLButtonElement | null>(null);
  const openSearch = useCallback(() => {
    const detail = detailSearch.current;
    searchReturn.current =
      detail?.getClientRects().length && !detail.closest("[inert]") ? detail : searchTrigger.current;
    setSearchOpen(true);
  }, []);
  const periodControl = useRef<HTMLSelectElement>(null);
  const accountList = useRef<HTMLElement>(null);
  const rememberedConversations = useRef(new Map<string, ConversationSelection>());
  const rememberedCacheRevision = useRef(cacheRevision);
  useEffect(() => {
    if (rememberedCacheRevision.current === cacheRevision) return;
    rememberedCacheRevision.current = cacheRevision;
    rememberedConversations.current.clear();
  }, [cacheRevision]);
  const switchAccounts = useRef<HTMLButtonElement>(null);
  const draftsTrigger = useRef<HTMLButtonElement>(null);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const rows = accounts.data?.accounts ?? emptyAccounts;
  const accountVersions = JSON.stringify(rows.map(({ accountId, revision }) => [accountId, revision]).sort());
  const account = rows.find((row) => row.accountId === accountId);
  const folder =
    selectedFolder &&
    selectedFolder.accountId === account?.accountId &&
    account.definition.folders.some(({ path }) => path === selectedFolder.path)
      ? selectedFolder.path
      : "INBOX";
  const conversationScope = account?.accountId ?? "";
  const selectionKey = JSON.stringify([conversationScope, time, cacheRevision]);
  const location =
    navigation.cacheRevision === cacheRevision &&
    navigation.location?.message.accountId === accountId &&
    period === "all"
      ? navigation.location
      : null;
  const groups = new Map<MailProvider, MailAccountRowData[]>();
  for (const row of rows) {
    const { provider } = row.definition.settings;
    const members = groups.get(provider);
    if (members) members.push(row);
    else groups.set(provider, [row]);
  }
  const draft = draftId ? drafts.data?.drafts.find((row) => row.draftId === draftId) : drafts.data?.drafts[0];
  const operation =
    deliveries.data?.operations.find((row) => row.operationId === operationId) ?? deliveries.data?.operations[0];
  const activeOperationId = operationId ?? operation?.operationId;
  const readOnly = access.data?.readOnly !== false;
  const accountSetup = useHasCapability("mail.accounts.save");
  const canManageAccounts = useHasCapability("mail.accounts.rename");
  const aiSettings = useHasCapability("mail.ai.saveSettings");
  const scheduledSync = new Map(syncSettings.data?.accounts.map((state) => [state.accountId, state]));
  const isSyncing = (id: string) => rowSync.get(id)?.busy || scheduledSync.get(id)?.phase === "refreshing";
  const canRefreshAll = !readOnly && rows.some((row) => canRefreshAccount(row) && !isSyncing(row.accountId));

  const refetchAccounts = accounts.refetch;
  // EngineSession owns precise Mail query invalidation, including parked panels.
  // These effects only settle local presentation against the authoritative receipt.
  useEffect(() => {
    const data = syncSettings.data;
    if (!data) return;
    setRowSync((current) => {
      const recovered = data.accounts.filter(
        ({ accountId, phase, at }) =>
          phase === "ready" && at !== null && Date.parse(at) > (current.get(accountId)?.failedAt ?? Infinity),
      );
      return recovered.length
        ? new Map([...current].filter(([accountId]) => !recovered.some((entry) => entry.accountId === accountId)))
        : current;
    });
  }, [syncSettings.data]);
  useEngineEvents((event) => {
    if (event.type !== "entity.changed" || !("kind" in event.payload)) return;
    if (event.payload.kind === "mail-account") {
      noticeNavigation.current?.abort();
      setAccountEpoch((epoch) => epoch + 1);
    }
    if (event.payload.kind === "mail-mailbox") {
      noticeNavigation.current?.abort();
      setAccountEpoch((epoch) => epoch + 1);
      setNavigation(({ revision }) => ({ revision, location: null }));
    }
    if (event.payload.kind === "mail-cache") {
      noticeNavigation.current?.abort();
      setAccountEpoch((epoch) => epoch + 1);
      setNavigation(({ revision }) => ({ revision: revision + 1, location: null }));
    }
    // The search is an imperative local-cache read. New messages can change its
    // result without changing an account's configuration revision.
    if (searchOpen && event.payload.kind === "mail-message") setSearchRevision((current) => current + 1);
  });
  useEffect(() => {
    const requests = rowRequests.current;
    setRowSync(new Map());
    return () => {
      for (const request of requests.values()) request.abort();
      requests.clear();
    };
  }, [engine]);
  useEffect(() => onMailSearchRequest(openSearch), [openSearch]);

  const changed = useCallback(
    (message: string, kind: "success" | "info" = "success") => {
      if (message) feedback(message, kind);
      void query.invalidateQueries({
        predicate: (entry) => entry.queryKey[0] === engine.vaultId && String(entry.queryKey[1]).startsWith("mail."),
      });
    },
    [engine, feedback, query],
  );

  function closeComposer() {
    composing.current = false;
    composerSender.current = null;
    setComposer(null);
    returnToComposeTrigger.current = true;
    if (inlineComposer) requestAnimationFrame(restoreComposerFocus);
  }
  function restoreComposerFocus() {
    if (!returnToComposeTrigger.current || composing.current) return;
    returnToComposeTrigger.current = false;
    (composeTrigger.current?.isConnected ? composeTrigger.current : draftsTrigger.current)?.focus();
  }

  function closeAccountDialog() {
    if (dialog?.kind !== "add") void accounts.refetch();
    setDialog(null);
  }

  function manageAccount(row: MailAccount, kind: MailAccountAction, trigger: HTMLButtonElement) {
    accountActionTrigger.current = trigger;
    if (kind === "remove")
      setDialog({
        kind,
        target: { accountId: row.accountId, expectedRevision: row.revision, label: accountTitle(row) },
      });
    else setDialog({ kind, account: row });
  }

  const setSync = useCallback((id: string, state: { busy: boolean; failure?: string }) => {
    setRowSync((current) => {
      const next = new Map(current);
      if (state.busy || state.failure) next.set(id, { ...state, ...(state.failure && { failedAt: Date.now() }) });
      else next.delete(id);
      return next;
    });
  }, []);

  async function refreshAccount(row: MailAccount) {
    const { accountId: id } = row;
    if (readOnly || !canRefreshAccount(row) || isSyncing(id) || rowRequests.current.has(id)) return;
    const controller = new AbortController();
    rowRequests.current.set(id, controller);
    setSync(id, { busy: true });
    let failure: string | undefined;
    try {
      for (const { path: folder } of row.definition.folders) {
        if (controller.signal.aborted) return;
        try {
          await engine.call("mail.sync.refresh", { accountId: id, folder }, { write: true, signal: controller.signal });
        } catch (err) {
          failure ??= refreshErrorMessage(err);
        }
      }
    } finally {
      if (rowRequests.current.get(id) === controller) rowRequests.current.delete(id);
      if (!controller.signal.aborted) {
        setSync(id, { busy: false, ...(failure && { failure }) });
        void query.invalidateQueries({
          predicate: (entry) => entry.queryKey[0] === engine.vaultId && isMailboxQuery(entry.queryKey[1]),
        });
        void refetchAccounts();
      }
    }
  }

  function restoreAccountFocus() {
    if (dialog || !accountActionTrigger.current) return;
    const trigger = accountActionTrigger.current;
    accountActionTrigger.current = null;
    (trigger.isConnected && trigger.getClientRects().length
      ? trigger
      : accountsOpen || !switchAccounts.current?.getClientRects().length
        ? accountList.current?.querySelector<HTMLElement>("[data-mail-all-accounts], [data-mail-add-account]")
        : switchAccounts.current
    )?.focus();
  }

  function expandProvider(provider: MailProvider) {
    setCollapsed((current) =>
      current.has(provider) ? new Set([...current].filter((entry) => entry !== provider)) : current,
    );
  }

  function closeAccounts() {
    setAccountsOpen(false);
    requestAnimationFrame(() => {
      if (switchAccounts.current?.getClientRects().length) switchAccounts.current.focus();
    });
  }

  function chooseAccount(row: MailAccount) {
    routeLookup.current?.abort();
    setRestoringTarget(null);
    expandProvider(row.definition.settings.provider);
    if (row.accountId !== accountId) setSelectedFolder(null);
    setAccountId(row.accountId);
    if (accountsOpen) closeAccounts();
  }

  useWebSelection(
    "mail",
    restoringTarget ?? readingTarget ?? accountId,
    (path) => {
      routeLookup.current?.abort();
      setRestoringTarget(null);
      const [id, kind, object, identity, number, ...folders] = (path ?? "").split("/");
      const row = rows.find((item) => item.accountId === id);
      if (!row) {
        setAccountId(null);
        setSelectedFolder(null);
        return;
      }
      if (!kind) {
        chooseAccount(row);
        setNavigation(({ revision }) => ({ revision: revision + 1, location: null }));
        return;
      }
      const folder = folders.join("/");
      const source = { accountId: row.accountId, folder, localMessageId: object ?? "" };
      let target: MailLocationTarget;
      if (kind === "sent" && object) target = { source: "sent", accountId: row.accountId, operationId: object };
      else if (!identity || !row.definition.folders.some((item) => item.path === folder && isPublicMailFolder(item))) {
        chooseAccount(row);
        setNavigation(({ revision }) => ({ revision: revision + 1, location: null }));
        setError("此邮件目录不可访问。");
        return;
      } else if (kind === "imap") target = { ...source, source: kind, uidValidity: identity, uid: Number(number) };
      else if (kind === "gmail" || kind === "graph") {
        try {
          target = { ...source, source: kind, nativeId: decodeURIComponent(identity) };
        } catch {
          return;
        }
      } else return;
      const controller = new AbortController();
      routeLookup.current = controller;
      setRestoringTarget(path);
      void engine
        .capabilities(controller.signal)
        .then((caps) => {
          if (controller.signal.aborted || !caps.some(({ name }) => name === "mail.conversations.findMessage"))
            return null;
          return locate(target, controller.signal);
        })
        .then((open) => {
          if (controller.signal.aborted) return;
          if (open) open();
          else {
            setRestoringTarget(null);
            setError("此邮件不存在或当前身份无法访问。");
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRestoringTarget(null);
            setError("无法读取邮件位置。");
          }
        });
    },
    accounts.isSuccess,
  );

  async function locate(target: MailLocationTarget, signal: AbortSignal) {
    const observedCache = cacheObservation.getSnapshot();
    const result = await engine.call<LocatedMessage | null>(
      "mail.conversations.findMessage",
      { target, limit: conversationPageSize },
      { signal },
    );
    const owner = rows.find(({ accountId }) => accountId === target.accountId);
    if (!result || !owner || signal.aborted || observedCache !== cacheObservation.getSnapshot()) return null;
    return () => {
      if (observedCache !== cacheObservation.getSnapshot()) return;
      rememberedConversations.current.set(JSON.stringify([target.accountId, undefined, observedCache]), {
        id: result.conversationId,
        offset: result.contactOffset,
        contactFilter: "",
      });
      expandProvider(owner.definition.settings.provider);
      setAccountId(owner.accountId);
      const message = result.message;
      if (message.source === "sent")
        setSelectedFolder((current) => (current?.accountId === owner.accountId ? current : null));
      else setSelectedFolder({ accountId: owner.accountId, path: message.folder });
      setAccountsOpen(false);
      setError("");
      setLibrary(null);
      setPeriod("all");
      setNavigation(({ revision }) => ({ revision: revision + 1, location: result, cacheRevision: observedCache }));
    };
  }

  const locateNotice = useRef(locate);
  locateNotice.current = locate;
  useEffect(() => {
    if (!accounts.isSuccess) return;
    const unregister = onMailNotificationRequest(
      { vaultId: engine.vaultId, endpoint: engine.endpoint.baseUrl },
      (id) => {
        noticeNavigation.current?.abort();
        const controller = new AbortController();
        noticeNavigation.current = controller;
        void (async () => {
          try {
            const target = await engine.call<MailLocationTarget | null>(
              "mail.notifications.target",
              { id },
              { signal: controller.signal },
            );
            const location = target && (await locateNotice.current(target, controller.signal));
            if (location && !controller.signal.aborted) {
              location();
              return;
            }
          } catch {
            // Show one unavailable state for a retired account, folder or message.
          }
          if (!controller.signal.aborted) setError("这条邮件通知的目标已不可用。");
        })();
      },
    );
    return () => {
      unregister();
      noticeNavigation.current?.abort();
    };
  }, [engine, accounts.isSuccess]);

  function clearLocation() {
    if (navigation.location) setNavigation(({ revision }) => ({ revision, location: null }));
  }

  function toggleAccounts() {
    if (accountsOpen) {
      closeAccounts();
      return;
    }
    if (account) expandProvider(account.definition.settings.provider);
    setAccountsOpen(true);
    requestAnimationFrame(() => {
      const selector = accountId
        ? `[data-mail-account="${CSS.escape(accountId)}"]`
        : "[data-mail-all-accounts], [data-mail-add-account]";
      accountList.current?.querySelector<HTMLElement>(selector)?.focus();
    });
  }

  function showComposer(draft: Draft | null, seed?: DraftContent, trigger = document.activeElement) {
    if (composing.current) {
      document.querySelector<HTMLElement>('.hu-mail-compose [contenteditable="true"]')?.focus();
      feedback("请先完成当前草稿。", "info");
      return;
    }
    returnToComposeTrigger.current = false;
    composing.current = true;
    composerSender.current = draft
      ? draft.accountId
      : seed
        ? seed.accountId
        : account?.definition.settings.smtpEnabled
          ? account.accountId
          : null;
    composeTrigger.current = trigger instanceof HTMLElement ? trigger : null;
    // Keep this editor mounted when navigation changes the active message.
    const inline = !!seed?.reply || (readingMessage !== null && draft?.reply?.localMessageId === readingMessage);
    setComposer({ draft, ...(seed && { seed }), inline });
  }

  function composeFromMessage(draft: RelatedDraft, quote: string, trigger: HTMLElement | null) {
    showComposer(null, relatedDraft(draft, quote), trigger);
  }

  async function resume(id: string) {
    setError("");
    setLoadingDraft(true);
    try {
      const { draft: saved } = await engine.call<{ draft: Draft | null }>("mail.drafts.get", { draftId: id });
      if (!saved) throw new Error("此草稿已被丢弃或移除。");
      setLibrary(null);
      showComposer(saved, undefined, draftsTrigger.current);
    } catch (err) {
      setError(err instanceof Error ? err.message : "无法打开草稿。");
    } finally {
      setLoadingDraft(false);
    }
  }

  function openDelivery(id: string) {
    setOperationId(id);
    setLibrary("outbox");
  }

  useEffect(
    () =>
      onOpenMailDeliveryRequest(({ vaultId, operationId }) => {
        if (vaultId === engine.vaultId) openDelivery(operationId);
      }),
    [engine.vaultId],
  );

  function showDelivery(id: string) {
    openDelivery(id);
    changed("投递请求已受理，请查看逐收件人结果。", "info");
  }

  const accountSetupAvailable = accountSetup && !readOnly && accounts.data?.available;
  const accountNames = useMemo(() => new Map(rows.map((row) => [row.accountId, accountTitle(row)])), [rows]);
  const libraryQuery = library === "drafts" ? drafts : deliveries;
  const libraryError = library && error;

  function addAccount(trigger: HTMLButtonElement) {
    accountActionTrigger.current = trigger;
    setDialog({ kind: "add" });
  }

  const pendingRemovals =
    canManageAccounts &&
    accountSetupAvailable &&
    accounts.data?.pendingRemovals?.map((target) => (
      <Button
        key={target.accountId}
        onClick={(event) => {
          accountActionTrigger.current = event.currentTarget;
          setDialog({ kind: "remove", target });
        }}
      >
        继续清理 {target.label}
      </Button>
    ));

  const libraryButtons = (
    <>
      <Button type="button" ref={draftsTrigger} onClick={() => setLibrary("drafts")}>
        草稿
      </Button>
      <Button onClick={() => setLibrary("outbox")}>发件箱</Button>
    </>
  );
  const inlineAccounts = accountColumn.space === 0 || accountColumn.space >= 920;
  const accountSidebar = (
    <aside ref={accountList} id={accountPaneId} aria-label="邮箱账号" className="hu-mail-account-sidebar">
      {inlineAccounts && (
        <header className="hu-mail-column-head">
          <h2>邮箱</h2>
        </header>
      )}
      <div className="hu-mail-account-scroll">
        <MailAccountRow
          title="全部账号"
          selected={!account}
          unread={
            accounts.data && rows.every((row) => row.mailbox)
              ? rows.reduce((count, row) => count + (row.mailbox?.unread ?? 0), 0)
              : undefined
          }
          busy={rows.some((row) => !!isSyncing(row.accountId))}
          {...(canRefreshAll && { onRefresh: () => rows.forEach((row) => void refreshAccount(row)) })}
          onSelect={() => {
            setAccountId(null);
            setSelectedFolder(null);
            clearLocation();
            if (accountsOpen) closeAccounts();
          }}
        />
        {[...groups].map(([provider, members]) => (
          <div key={provider} className="hu-mail-provider">
            <Button
              variant="ghost"
              layout="item"
              aria-expanded={!collapsed.has(provider)}
              onClick={() =>
                setCollapsed((current) =>
                  current.has(provider)
                    ? new Set([...current].filter((item) => item !== provider))
                    : new Set([...current, provider]),
                )
              }
            >
              <ChevronRight className={controlMotion.chevron} size={14} aria-hidden="true" />
              {mailPreset(provider).label}
            </Button>
            <div className="hu-mail-provider-accounts" hidden={collapsed.has(provider)}>
              {members.map((row) => (
                <div key={row.accountId}>
                  <MailAccountRow
                    accountId={row.accountId}
                    title={accountTitle(row)}
                    selected={row.accountId === account?.accountId}
                    unread={row.mailbox?.unread}
                    busy={!!isSyncing(row.accountId)}
                    status={accountStatus(
                      row,
                      !!isSyncing(row.accountId),
                      rowSync.get(row.accountId)?.failure,
                      scheduledSync.get(row.accountId),
                      accounts.isError,
                    )}
                    {...(!readOnly && canRefreshAccount(row) && { onRefresh: () => void refreshAccount(row) })}
                    {...(canManageAccounts &&
                      accountSetupAvailable && {
                        onManage: (kind: MailAccountAction, trigger: HTMLButtonElement) =>
                          manageAccount(row, kind, trigger),
                      })}
                    onSelect={() => {
                      if (row.accountId !== accountId) clearLocation();
                      chooseAccount(row);
                    }}
                  />
                  {row.accountId === accountId && row.definition.folders.length > 0 && (
                    <nav className="hu-mail-folder-list" aria-label="邮箱文件夹">
                      {row.definition.folders.map(({ path, name }) => (
                        <Button
                          key={path}
                          variant="ghost"
                          layout="item"
                          aria-current={folder === path ? "true" : undefined}
                          title={path}
                          onClick={() => {
                            clearLocation();
                            setSelectedFolder({ accountId: row.accountId, path });
                            if (accountsOpen) closeAccounts();
                          }}
                        >
                          <Folder size={13} aria-hidden="true" />
                          <span>{name || path}</span>
                        </Button>
                      ))}
                    </nav>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
        {pendingRemovals}
      </div>
      <footer className="hu-mail-column-foot">
        <Button
          data-mail-add-account
          disabled={!accountSetupAvailable}
          onClick={(event) => addAccount(event.currentTarget)}
        >
          添加邮箱
        </Button>
      </footer>
    </aside>
  );
  const listActions = (
    <div className="hu-mail-list-actions">
      <span className="hu-mail-switch-accounts">
        <Button
          type="button"
          aria-haspopup="dialog"
          ref={switchAccounts}
          aria-expanded={accountsOpen}
          aria-controls={accountPaneId}
          onClick={toggleAccounts}
        >
          切换邮箱
        </Button>
      </span>
      <Button
        type="button"
        aria-label="搜索邮件"
        layout="item"
        rowAppearance="search"
        ref={searchTrigger}
        onClick={openSearch}
      >
        <Search size={14} aria-hidden="true" />
        <span>搜索邮件</span>
        <kbd className="hu-mail-search-shortcut" aria-hidden="true">
          {host()?.windowChrome?.platform === "darwin" ? "⌘ K" : "Ctrl K"}
        </kbd>
      </Button>
      <Button
        variant="primary"
        disabled={readOnly}
        onClick={(event) => showComposer(null, undefined, event.currentTarget)}
      >
        写信
      </Button>
    </div>
  );

  const inlineComposer = composer?.inline === true;
  const renderComposer = (presentation?: DialogPresentation) =>
    composer && (
      <MailComposer
        key={composer.draft ? JSON.stringify([engine.vaultId, composer.draft.draftId, composer.draft.revision]) : "new"}
        {...(presentation && { presentation })}
        onNavigate={onNavigate}
        draft={composer.draft}
        {...(composer.seed && { seed: composer.seed })}
        inline={inlineComposer}
        accounts={rows}
        initialAccountId={account?.definition.settings.smtpEnabled ? account.accountId : null}
        readOnly={readOnly}
        priorDeliveryPending={!!composer.draft && (!deliveries.isSuccess || deliveries.fetchStatus !== "idle")}
        previousDelivery={
          !!composer.draft && !!deliveries.data?.operations.some((record) => record.draftId === composer.draft?.draftId)
        }
        registerLeaveGuard={(leave) => registerComposerGuard(composer, leave)}
        onChanged={changed}
        onSenderChange={(sender) => {
          composerSender.current = sender;
        }}
        onClose={closeComposer}
        onSent={(id) => {
          composing.current = false;
          composerSender.current = null;
          setComposer(null);
          showDelivery(id);
        }}
      />
    );
  return (
    <div
      className="hu-mail-workspace"
      data-testid="mail-workspace"
      style={
        {
          "--mail-account-width": `${accountColumn.width}px`,
          "--mail-contact-width": `${contactWidth}px`,
        } as CSSProperties
      }
      onKeyDown={(event) => {
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
        const inDialog = event.target instanceof Element && !!event.target.closest("dialog");
        const searchKey =
          (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k";
        if (searchKey && searchOpen) event.preventDefault();
        else if (
          searchKey &&
          !inDialog &&
          !(event.target instanceof Element && event.target.closest("[contenteditable]"))
        ) {
          event.preventDefault();
          openSearch();
        }
      }}
    >
      <PageLayout
        title="邮件"
        actions={
          <>
            {!rows.length && accounts.isSuccess && (
              <>
                <Button ref={searchTrigger} variant="ghost" icon={Search} onClick={openSearch}>
                  搜索邮件
                </Button>
                <Button
                  variant="ghost"
                  disabled={readOnly}
                  onClick={(event) => showComposer(null, undefined, event.currentTarget)}
                >
                  写信
                </Button>
              </>
            )}
            {libraryButtons}
            <Button variant="ghost" onClick={() => setSettingsOpen(true)}>
              邮件设置
            </Button>
            <MailAiApprovals key={engine.endpoint.baseUrl} readOnly={readOnly} />
          </>
        }
      >
        <Dialog
          open={settingsOpen}
          wide
          title="邮件设置"
          {...(settingsFromPlan && { initialFocusRef: syncTrigger })}
          onClose={() => {
            setSettingsOpen(false);
            setSettingsFromPlan(false);
          }}
        >
          <div className="hu-mail-settings">
            <MailSyncSettings
              selectedAccount={sourceAccount}
              readOnly={readOnly}
              accountNames={accountNames}
              settings={syncSettings}
              onNavigate={onNavigate}
              {...(settingsFromPlan && { openInitially: true, triggerRef: syncTrigger })}
            />
            <MailAiSettings key={engine.endpoint.baseUrl} readOnly={readOnly} desktop={aiSettings} />
            <MailCacheSettings readOnly={readOnly} />
            <MailSubsetSettings
              readOnly={readOnly}
              canRestore={accounts.data?.available === true}
              accounts={accountNames}
            />
          </div>
        </Dialog>
        <MailSearch
          open={searchOpen}
          zone={zone}
          accounts={rows}
          sourceRevision={`${accountEpoch}:${accountVersions}:${searchRevision}:${readRevision}:${cacheRevision}`}
          returnFocusRef={searchReturn}
          onClose={() => setSearchOpen(false)}
          onLocate={locate}
        />
        {error && !library && <Banner tone="danger">{error}</Banner>}
        {paneSaveFailed && (
          <Banner tone="danger" action={<Button onClick={retryPaneSaves}>重试保存分栏</Button>}>
            无法保存邮件分栏宽度。
          </Banner>
        )}
        {accounts.isError && (
          <Banner tone="danger" action={<Button onClick={() => void accounts.refetch()}>重试</Button>}>
            无法读取邮件工作区。
          </Banner>
        )}
        {access.isError && (
          <Banner tone="danger" action={<Button onClick={() => void access.refetch()}>重试</Button>}>
            无法确认资料库的写入状态。
          </Banner>
        )}
        {accounts.isPending && <Banner>正在读取邮箱…</Banner>}
        {!zone && !settings.isPending && (
          <Banner
            tone="warning"
            action={
              <>
                <Button onClick={() => void settings.refetch()}>重试</Button>
                {period !== "all" && <Button onClick={() => setPeriod("all")}>查看全部时间</Button>}
              </>
            }
          >
            无法读取资料库时区，请检查全局设置。
          </Banner>
        )}
        {rows.length && (zone || period === "all") ? (
          <div ref={accountColumn.attachGrid} className="hu-mail-account-columns" data-accounts-inline={inlineAccounts}>
            {inlineAccounts ? (
              accountSidebar
            ) : (
              <SlideDrawer
                open={accountsOpen && !inlineAccounts}
                onClose={closeAccounts}
                title="邮箱账号"
                side="left"
                variant="navigation"
                returnFocusRef={switchAccounts}
                keepMounted
              >
                {accountSidebar}
              </SlideDrawer>
            )}
            {inlineAccounts && (
              <MailPaneSeparator
                label="调整账号栏宽度"
                controls={accountPaneId}
                column={accountColumn}
                onResize={(width) => resizePane("accountWidth", width)}
              />
            )}
            <MailReadRevision.Provider value={readRevision}>
              <Mailbox
                key={`${selectionKey}:${navigation.revision}`}
                account={account}
                folder={folder}
                accounts={rows}
                zone={zone}
                period={period}
                time={time}
                location={location}
                periodControl={periodControl}
                onPeriod={(next) => {
                  clearLocation();
                  setPeriod(next);
                  requestAnimationFrame(() => periodControl.current?.focus());
                }}
                readOnly={readOnly}
                contactWidth={contactWidth}
                onContactWidth={(width) => resizePane("contactWidth", width)}
                externalSyncing={account ? !!isSyncing(account.accountId) : false}
                onFolderSync={setSync}
                onCompose={composeFromMessage}
                onCheckDelivery={openDelivery}
                onReading={setReadingMessage}
                onReadingTarget={setReadingTarget}
                remembered={rememberedConversations.current.get(selectionKey)}
                onConversation={(selection) => rememberedConversations.current.set(selectionKey, selection)}
                listActions={listActions}
                detailActions={
                  <div className="hu-mail-detail-actions">
                    <Button ref={detailSearch} icon={Search} onClick={openSearch}>
                      搜索邮件
                    </Button>
                    <Button
                      variant="primary"
                      disabled={readOnly}
                      onClick={(event) => showComposer(null, undefined, event.currentTarget)}
                    >
                      写信
                    </Button>
                  </div>
                }
              />
            </MailReadRevision.Provider>
          </div>
        ) : accounts.isSuccess && !rows.length ? (
          <section className="hu-mail-no-accounts" data-testid="mail-no-accounts" aria-labelledby={accountPaneId}>
            <header>
              <h2 id={accountPaneId}>邮箱账户</h2>
              {accountSetupAvailable && (
                <Button
                  variant="primary"
                  icon={Plus}
                  data-mail-add-account
                  onClick={(event) => addAccount(event.currentTarget)}
                >
                  添加第一个邮箱
                </Button>
              )}
            </header>
            <div className="hu-mail-account-empty-card">
              <EmptyState
                icon={Mail}
                variant="page"
                title="还没有邮箱账户"
                hint={
                  !accountSetup
                    ? "当前连接无法添加邮箱。"
                    : readOnly
                      ? "此 Vault 为只读。"
                      : accounts.data?.available
                        ? "添加账户后，在这里查看已接入的邮箱。"
                        : "此主机的本机邮箱凭据存储不可用。"
                }
              />
            </div>
            {pendingRemovals}
          </section>
        ) : null}
        <Dialog
          open={library !== null}
          title={library === "drafts" ? "草稿" : "发件箱"}
          wide
          error={libraryError}
          onClose={() => {
            setLibrary(null);
            setError("");
          }}
        >
          {libraryQuery.isPending && <Banner>正在读取邮件工作区…</Banner>}
          {libraryQuery.isError && (
            <Banner tone="danger" action={<Button onClick={() => void libraryQuery.refetch()}>重试</Button>}>
              无法读取邮件工作区。
            </Banner>
          )}
          {library === "drafts" && drafts.isSuccess && (
            <div className="hu-mail-library">
              <aside className="hu-mail-list" aria-label="草稿列表">
                {drafts.data.drafts.map((row) => (
                  <Button
                    layout="choice"
                    key={row.draftId}
                    aria-pressed={row.draftId === draft?.draftId}
                    onClick={() => setDraftId(row.draftId)}
                  >
                    {row.subject || "未填写主题"}
                  </Button>
                ))}
                {!draft && <p>暂无草稿。</p>}
              </aside>
              {draft && (
                <article className="hu-mail-detail">
                  <h3>{draft.subject || "未填写主题"}</h3>
                  <p>
                    {rows.find((row) => row.accountId === draft.accountId)?.definition.settings.email ?? "未选发件人"}
                  </p>
                  <MailDraftPlans
                    key={draft.draftId}
                    draftId={draft.draftId}
                    revision={draft.revision}
                    writable={
                      !readOnly &&
                      !submissionPending(engine.vaultId, draft.draftId, draft.revision) &&
                      !deliveries.data?.operations.some((record) => record.draftId === draft.draftId)
                    }
                    onNavigate={onNavigate}
                  />
                  <Button variant="primary" loading={loadingDraft} onClick={() => void resume(draft.draftId)}>
                    {readOnly ? "查看草稿" : "继续编辑"}
                  </Button>
                </article>
              )}
            </div>
          )}
          {library === "outbox" && deliveries.isSuccess && (
            <div className="hu-mail-library">
              <aside className="hu-mail-list" aria-label="投递记录列表">
                {deliveries.data.operations.map((row) => (
                  <Button
                    layout="choice"
                    key={row.operationId}
                    aria-pressed={row.operationId === activeOperationId}
                    onClick={() => setOperationId(row.operationId)}
                  >
                    {row.retained ? "保留的投递记录" : row.subject || "未填写主题"} · {deliveryLabels[row.state]}
                    {row.retained && <MailTime date={row.claimedAt} zone={zone} />}
                  </Button>
                ))}
                {!activeOperationId && <p>暂无投递记录。</p>}
              </aside>
              {activeOperationId && (
                <MailOutbox
                  key={activeOperationId}
                  operationId={activeOperationId}
                  zone={zone}
                  accounts={rows}
                  readOnly={readOnly}
                  onChanged={changed}
                  onRetry={showDelivery}
                  onDeleted={() => {
                    setOperationId(null);
                    changed("已删除本机投递记录。");
                  }}
                />
              )}
            </div>
          )}
        </Dialog>
        <DialogPresence afterClose={restoreAccountFocus}>
          {(presentation) =>
            dialog?.kind === "add" && (
              <MailAccountDialog
                presentation={presentation}
                onClose={closeAccountDialog}
                onSaved={(id) => {
                  closeAccountDialog();
                  setLibrary(null);
                  setAccountId(id);
                  if (accountsOpen) closeAccounts();
                  changed("邮箱已保存。");
                }}
              />
            )
          }
        </DialogPresence>
        <DialogPresence afterClose={restoreAccountFocus}>
          {(presentation) =>
            dialog?.kind === "repair" && (
              <MailAccountDialog
                presentation={presentation}
                key={dialog.account.accountId}
                repair={dialog.account}
                onClose={closeAccountDialog}
                onSaved={() => {
                  setSync(dialog.account.accountId, { busy: false });
                  closeAccountDialog();
                  changed("邮箱认证已更新。");
                }}
              />
            )
          }
        </DialogPresence>
        <DialogPresence afterClose={restoreAccountFocus}>
          {(presentation) =>
            dialog?.kind === "rename" && (
              <MailAccountNameDialog
                presentation={presentation}
                key={dialog.account.accountId}
                account={dialog.account}
                onClose={closeAccountDialog}
                onSaved={() => {
                  closeAccountDialog();
                  changed("邮箱名称已更新。");
                }}
              />
            )
          }
        </DialogPresence>
        <DialogPresence afterClose={restoreAccountFocus}>
          {(presentation) =>
            dialog?.kind === "remove" && (
              <MailAccountRemovalDialog
                presentation={presentation}
                key={dialog.target.accountId}
                target={dialog.target}
                onClose={closeAccountDialog}
                onProgress={(state) => {
                  if (state) {
                    setSync(dialog.target.accountId, { busy: false });
                    if (composerSender.current === dialog.target.accountId) {
                      composing.current = false;
                      composerSender.current = null;
                      setComposer(null);
                    }
                    if (accountId === dialog.target.accountId) {
                      setAccountId(null);
                    }
                  }
                  if (state === "removed") {
                    accountActionTrigger.current =
                      accountList.current?.querySelector<HTMLButtonElement>("[data-mail-all-accounts]") ?? null;
                    closeAccountDialog();
                  }
                  changed(state === "removed" ? "已删除该邮箱的本机资料。" : "");
                }}
              />
            )
          }
        </DialogPresence>
        {inlineComposer ? (
          renderComposer()
        ) : (
          <DialogPresence afterClose={restoreComposerFocus}>{renderComposer}</DialogPresence>
        )}
      </PageLayout>
    </div>
  );
}

export function Mailbox({
  account,
  folder,
  accounts,
  zone,
  period,
  time,
  location,
  periodControl,
  onPeriod,
  readOnly,
  listActions,
  detailActions,
  onReading,
  onReadingTarget,
  remembered,
  onConversation,
  onCompose,
  onCheckDelivery,
  contactWidth,
  onContactWidth,
  externalSyncing,
  onFolderSync,
}: {
  account: MailAccount | undefined;
  folder: string;
  accounts: MailAccount[];
  zone: string | null;
  period: MailPeriod;
  time: MailTimeWindow;
  location: LocatedMessage | null;
  periodControl: Ref<HTMLSelectElement>;
  onPeriod(period: MailPeriod): void;
  readOnly: boolean;
  listActions: ReactNode;
  detailActions?: ReactNode;
  onReadingTarget(path: string | null): void;
  onReading(id: string | null): void;
  remembered?: ConversationSelection | undefined;
  onConversation(selection: ConversationSelection): void;
  onCompose(draft: RelatedDraft, quote: string, trigger: HTMLElement | null): void;
  onCheckDelivery(operationId: string): void;
  contactWidth: number;
  onContactWidth(width: number): void;
  externalSyncing: boolean;
  onFolderSync(accountId: string, state: { busy: boolean; failure?: string }): void;
}) {
  const engine = useEngine();
  const query = useQueryClient();
  const contactColumn = useMailColumn("contactWidth", contactWidth);
  const contactPaneId = useId();
  const periodId = useId();
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState<ConversationMessage | null>(location?.message ?? null);
  const [ordinary, setOrdinary] = useState<ReceivedSummary | null>(null);
  const [contactFilter, setContactFilter] = useState(location ? "" : (remembered?.contactFilter ?? ""));
  const contact = contactFilter.trim();
  const [offset, setOffset] = useState(location?.contactOffset ?? remembered?.offset ?? 0);
  const [conversationId, setConversationId] = useState(location?.conversationId ?? remembered?.id ?? "");
  const request = useRef<{ controller: AbortController; accountId: string } | null>(null);
  const contactsHeading = useRef<HTMLHeadingElement>(null);
  const [showConversation, setShowConversation] = useState(!!location);
  const previousFolder = useRef(folder);
  const sync = useCapability<MailFolderSyncStatus | null>(
    "mail.sync.status",
    { accountId: account?.accountId, folder },
    { enabled: !!account },
  );
  const list = useCapability<ConversationsPage>("mail.conversations.list", {
    ...(contact && { contact }),
    ...(account && { accountId: account.accountId }),
    ...(time && { time }),
    offset,
    limit: conversationPageSize,
  });
  const conversations = list.data?.conversations ?? [];
  const conversation = conversations.find((row) => row.conversationId === conversationId) ?? conversations[0];
  const owner = opened && accounts.find((row) => row.accountId === opened.accountId);
  const visible =
    opened &&
    owner &&
    (opened.source === "sent" ||
      owner.definition.folders.some((row) => row.path === opened.folder && isPublicMailFolder(row)));
  const activeMessage = visible && conversation?.conversationId === conversationId ? opened : null;
  const ordinaryMessage =
    ordinary &&
    ordinary.accountId === account?.accountId &&
    ordinary.folder === folder &&
    account.definition.folders.some(({ path }) => path === ordinary.folder)
      ? ordinary
      : null;
  const reading = showConversation || !!(activeMessage || ordinaryMessage);

  const revokeOpened = useCallback(() => {
    setOpened(null);
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) contactsHeading.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (previousFolder.current === folder) return;
    previousFolder.current = folder;
    setOpened(null);
    setOrdinary(null);
    setShowConversation(false);
  }, [folder]);

  useEffect(() => {
    if (opened && (!visible || (list.isSuccess && !list.isFetching && activeMessage === null))) revokeOpened();
  }, [activeMessage, list.isFetching, list.isSuccess, opened, revokeOpened, visible]);
  useEffect(() => {
    if (ordinary && !ordinaryMessage) setOrdinary(null);
  }, [ordinary, ordinaryMessage]);

  useEffect(() => {
    if (!ordinaryMessage && activeMessage?.source === "sent") {
      onReadingTarget([activeMessage.accountId, "sent", activeMessage.operationId].join("/"));
      return;
    }
    const message = ordinaryMessage ?? (activeMessage?.source === "sent" ? null : activeMessage);
    if (!message) {
      onReadingTarget(null);
      return;
    }
    if (message.transport === "imap") {
      onReadingTarget(
        [message.accountId, "imap", message.localMessageId, message.uidValidity, message.uid, message.folder].join("/"),
      );
    } else {
      onReadingTarget(
        [
          message.accountId,
          message.transport,
          message.localMessageId,
          encodeURIComponent(message.nativeId),
          "id",
          message.folder,
        ].join("/"),
      );
    }
  }, [ordinaryMessage, activeMessage, onReadingTarget]);
  useEffect(() => {
    onReading(
      ordinaryMessage?.localMessageId ??
        (activeMessage && activeMessage.source !== "sent" ? activeMessage.localMessageId : null),
    );
    return () => onReading(null);
  }, [onReading, activeMessage, ordinaryMessage]);

  // A refresh can renew this account's credentials and change its revision while the same mailbox stays open.
  useEffect(() => {
    setError("");
    setRefreshing(false);
    return () => {
      if (request.current) {
        request.current.controller.abort();
        onFolderSync(request.current.accountId, { busy: false });
      }
      request.current = null;
    };
  }, [engine, account?.accountId, folder, onFolderSync]);

  useEngineEvents((event) => {
    if (event.type !== "entity.changed" || !("kind" in event.payload) || event.payload.kind !== "mail-mailbox") return;
    const { id } = event.payload;
    setOpened((current) => (current && current.accountId === id && current.source !== "sent" ? null : current));
    setOrdinary((current) => (current?.accountId === id ? null : current));
  });

  async function refresh(sourceFolder = folder, sourceAccount = account?.accountId) {
    if (request.current || !sourceAccount || externalSyncing) return;
    const controller = new AbortController();
    request.current = { controller, accountId: sourceAccount };
    setRefreshing(true);
    onFolderSync(sourceAccount, { busy: true });
    setError("");
    let failure: string | undefined;
    try {
      const result = await engine.call<{ mailboxChanged: boolean }>(
        "mail.sync.refresh",
        { accountId: sourceAccount, folder: sourceFolder },
        { write: true, signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      await query.invalidateQueries({
        predicate: (entry) => entry.queryKey[0] === engine.vaultId && isMailboxQuery(entry.queryKey[1]),
      });
      if (!controller.signal.aborted && result.mailboxChanged) {
        setOpened((current) =>
          current && current.source !== "sent" && current.accountId === sourceAccount && current.folder === sourceFolder
            ? null
            : current,
        );
        setOrdinary((current) =>
          current?.accountId === sourceAccount && current.folder === sourceFolder ? null : current,
        );
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        failure = refreshErrorMessage(err);
        setError(failure);
      }
    } finally {
      if (request.current?.controller === controller) request.current = null;
      if (!controller.signal.aborted) {
        setRefreshing(false);
        onFolderSync(sourceAccount, { busy: false, ...(failure && { failure }) });
      }
    }
  }

  function changePage(nextOffset: number) {
    setOpened(null);
    setShowConversation(false);
    setConversationId("");
    setOffset(nextOffset);
    onConversation({ id: "", offset: nextOffset, contactFilter });
    contactsHeading.current?.focus();
  }

  // 阅读栏的三种同级内容：本目录里单封邮件、联系人对话、空占位。按种类淡入淡出，同一种类内换对象就地更新。
  const readingKind = ordinaryMessage ? "message" : conversation ? "conversation" : "empty";
  const readingNode = (
    <>
      {ordinaryMessage ? (
        <MailReader
          key={JSON.stringify([ordinaryMessage.accountId, ordinaryMessage.folder, ordinaryMessage.localMessageId])}
          view="mailbox"
          message={ordinaryMessage}
          readOnly={readOnly}
          onCompose={onCompose}
          onRefresh={refresh}
          onRevoked={() => setOrdinary(null)}
          onRead={async () => {
            const latest = await engine.call<{ message: ReceivedSummary | null }>("mail.messages.latest", {
              accountId: ordinaryMessage.accountId,
              folder: ordinaryMessage.folder,
            });
            setOrdinary((current) =>
              current?.localMessageId === latest.message?.localMessageId ? latest.message : current,
            );
            return list.refetch();
          }}
        />
      ) : conversation ? (
        <ConversationTimeline
          key={conversation.conversationId}
          conversation={conversation}
          accountId={account?.accountId}
          accounts={accounts}
          time={time}
          zone={zone}
          location={location?.conversationId === conversation.conversationId ? location : null}
          opened={activeMessage}
          readOnly={readOnly}
          onCompose={onCompose}
          onCheckDelivery={onCheckDelivery}
          onRefresh={refresh}
          onChanged={list.refetch}
          onRevoked={revokeOpened}
          onOpen={(message) => {
            setConversationId(conversation.conversationId);
            onConversation({ id: conversation.conversationId, offset, contactFilter });
            setOpened(message);
          }}
        />
      ) : (
        <div className="hu-mail-reading-empty">
          <EmptyState icon={Mail} title="选择一段对话" />
        </div>
      )}
    </>
  );

  // 单栏时「返回邮件列表」：目录一直挂着，滚动位置与选中项不变，焦点由 MasterDetailPane 交还给打开它的那一行。
  function leaveReading() {
    setShowConversation(false);
    setOpened(null);
    setOrdinary(null);
  }

  return (
    <div
      ref={contactColumn.attachGrid}
      className="hu-mail-contact-columns"
      style={{ "--mail-contact-width": `${contactColumn.width}px` } as CSSProperties}
    >
      <MasterDetailPane
        breakpoint={700}
        containerSelector=".hu-mail-workspace"
        masterWidth="calc(min(var(--mail-contact-width), 55%) + var(--pane-separator-size))"
        open={reading}
        backLabel="邮件列表"
        onBack={leaveReading}
        resolveReturnFocus={() => contactsHeading.current}
        testId="mail-pane"
        master={
          <>
            <aside id={contactPaneId} className="hu-mail-conversation-list" aria-label="联系人对话">
              {listActions}
              <div className="hu-mail-conversation-scroll">
                <div className="hu-mail-list-filters">
                  <h2 ref={contactsHeading} tabIndex={-1}>
                    {account ? accountTitle(account) : "全部账号"}
                  </h2>
                  <div className="hu-mail-period">
                    <label htmlFor={periodId}>时间</label>
                    <Select
                      id={periodId}
                      ref={periodControl}
                      disabled={!zone}
                      value={period}
                      onChange={(event) => onPeriod(event.target.value as MailPeriod)}
                    >
                      <option value="all">全部时间</option>
                      <option value="today">今天</option>
                      <option value="yesterday">昨天</option>
                      <option value="last3">近三天</option>
                    </Select>
                  </div>
                  {account && (
                    <>
                      <p className="hu-mail-help">
                        {account.definition.settings.email}
                        {account.definition.oauth && " · OAuth"}
                        {account.definition.settings.smtpEnabled ? "" : " · 只接收"}
                      </p>
                      <div className="hu-mail-row">
                        <span title={folder}>{folder}</span>
                        <Button
                          loading={refreshing}
                          disabled={
                            readOnly || externalSyncing || account.authState["account-password"] !== "configured"
                          }
                          onClick={() => void refresh()}
                        >
                          同步目录
                        </Button>
                        <FolderLatestButton
                          accountId={account.accountId}
                          folder={folder}
                          onOpen={(message) => {
                            setOpened(null);
                            setOrdinary(message);
                          }}
                        />
                      </div>
                      <p role="status">
                        {sync.isError
                          ? "无法读取目录同步状态"
                          : syncLabel(
                              sync.data,
                              account.definition.settings.provider === "outlook" && !!account.definition.oauth,
                            )}
                        {account.definition.oauth?.graphFallback &&
                          ` · ${graphFallbackLabels[account.definition.oauth.graphFallback]}`}
                      </p>
                      {account.authState["account-password"] !== "configured" && (
                        <p>本机邮箱凭据当前不可用，已有缓存仍可查看。</p>
                      )}
                    </>
                  )}
                  <SearchBox
                    type="search"
                    placeholder="按联系人筛选"
                    value={contactFilter}
                    maxLength={254}
                    onChange={(value) => {
                      setContactFilter(value);
                      setOffset(0);
                      onConversation({ id: conversationId, offset: 0, contactFilter: value });
                    }}
                  />
                  {error && <Banner tone="danger">{error}</Banner>}
                  {list.isError && (
                    <Banner tone="danger" action={<Button onClick={() => void list.refetch()}>重试读取</Button>}>
                      无法读取本机邮件缓存。
                    </Banner>
                  )}
                </div>
                {list.isPending && <p role="status">正在读取联系人。</p>}
                <ul className="hu-mail-conversation-rows" role="list">
                  {conversations.map((row) => {
                    const participants = row.participants.join("、");
                    return (
                      <li key={row.conversationId} className={`hu-mail-conversation-item ${controlMotion.highlight}`}>
                        <ContentButton
                          variant="selectable"
                          data-testid="mail-conversation-row"
                          aria-current={row.conversationId === conversation?.conversationId ? "true" : undefined}
                          onClick={() => {
                            setOpened(null);
                            setOrdinary(null);
                            setConversationId(row.conversationId);
                            onConversation({ id: row.conversationId, offset, contactFilter });
                            setShowConversation(true);
                          }}
                        >
                          <span className="hu-mail-conversation-row">
                            <MailAvatar name={row.participants[0] ?? ""} group={row.participants.length > 1} />
                            <span className="hu-mail-contact-label">
                              <span className="hu-mail-contact-heading">
                                <strong title={participants}>{participants}</strong>
                                <MailTime date={row.latest.date} zone={zone} />
                              </span>
                              <span className="hu-mail-contact-subject" title={row.latest.subject}>
                                {row.latest.source === "imap" && row.latest.pendingBytes ? "待下载 · " : ""}
                                {row.latest.subject || "无主题"}
                              </span>
                              <span className="hu-mail-contact-summary hu-mail-help">
                                <span>
                                  {row.count} 封邮件 · {row.latest.source === "sent" ? "本机已发" : row.latest.folder}
                                </span>
                                {row.unread > 0 && <span className="hu-mail-unread">{row.unread} 封未读</span>}
                              </span>
                            </span>
                          </span>
                        </ContentButton>
                      </li>
                    );
                  })}
                </ul>
                {list.isSuccess && !conversations.length && (
                  <EmptyState
                    icon={Mail}
                    title={
                      contact
                        ? "没有匹配的会话"
                        : period === "all"
                          ? "此邮箱暂无已缓存的公开对话。"
                          : "所选时间没有缓存对话"
                    }
                    action={
                      period === "all" ? null : (
                        <Button variant="ghost" controlSize="compact" onClick={() => onPeriod("all")}>
                          查看全部时间
                        </Button>
                      )
                    }
                  />
                )}
                {list.data && (offset > 0 || list.data.nextOffset !== null) && (
                  <nav className="hu-mail-row" aria-label="联系人分页">
                    <Button disabled={!offset} onClick={() => changePage(Math.max(0, offset - conversationPageSize))}>
                      上页
                    </Button>
                    <Button disabled={list.data.nextOffset === null} onClick={() => changePage(list.data!.nextOffset!)}>
                      下页
                    </Button>
                  </nav>
                )}
              </div>
            </aside>
            <MailPaneSeparator
              label="调整联系人栏宽度"
              controls={contactPaneId}
              column={contactColumn}
              onResize={onContactWidth}
            />
          </>
        }
        detail={
          <div className="hu-mail-reading-column">
            {detailActions}
            <CrossfadeSwitch
              className="hu-mail-reading-switch"
              activeKey={readingKind}
              panes={[{ key: readingKind, node: readingNode }]}
            />
          </div>
        }
      />
    </div>
  );
}

type ReceivedSummary =
  | Omit<Extract<ConversationMessage, { source: "imap" }>, "source" | "date" | "delivery">
  | Omit<Extract<ConversationMessage, { source: "gmail" }>, "source" | "date" | "delivery">
  | Omit<Extract<ConversationMessage, { source: "graph" }>, "source" | "date" | "delivery">;

function FolderLatestButton({
  accountId,
  folder,
  onOpen,
}: {
  accountId: string;
  folder: string;
  onOpen(message: ReceivedSummary): void;
}) {
  const latest = useCapability<{ message: ReceivedSummary | null }>("mail.messages.latest", { accountId, folder });
  return (
    <Button
      disabled={!latest.data?.message}
      onClick={() => {
        if (latest.data?.message) onOpen(latest.data.message);
      }}
    >
      阅读目录最新邮件
    </Button>
  );
}

function conversationMessageKey(message: ConversationMessage) {
  return message.source === "sent" ? message.operationId : message.localMessageId;
}

function ConversationTimeline({
  conversation,
  accountId,
  accounts,
  time,
  zone,
  location,
  opened,
  readOnly,
  onCompose,
  onCheckDelivery,
  onRefresh,
  onChanged,
  onOpen,
  onRevoked,
}: {
  conversation: ConversationSummary;
  accountId: string | undefined;
  accounts: MailAccount[];
  time: MailTimeWindow;
  zone: string | null;
  location: LocatedMessage | null;
  opened: ConversationMessage | null;
  readOnly: boolean;
  onCompose(draft: RelatedDraft, quote: string, trigger: HTMLElement | null): void;
  onCheckDelivery(operationId: string): void;
  onRefresh(folder: string, accountId: string): Promise<void>;
  onChanged(): Promise<unknown>;
  onOpen(message: ConversationMessage | null, trigger: HTMLButtonElement): void;
  onRevoked(): void;
}) {
  const engine = useEngine();
  const feedback = useWorkbenchFeedback("mail");
  const clipboard = useTextCopy(host()?.copyText);
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menu, setMenu] = useState<{ key: string; anchor: HTMLButtonElement } | null>(null);
  const [command, setCommand] = useState<(ReaderCommand & { id: string }) | null>(null);
  const [marking, setMarking] = useState(false);
  const [offset, setOffset] = useState(location?.messageOffset ?? 0);
  const [highlighted, setHighlighted] = useState(false);
  const [atEnd, setAtEnd] = useState(true);
  const timeline = useRef<HTMLDivElement>(null);
  const timelineEnd = useRef<HTMLDivElement>(null);
  const targetReader = useRef<HTMLDivElement>(null);
  const hasFocused = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const page = useCapability<ConversationMessagesPage>("mail.conversations.messages", {
    ...(accountId && { accountId }),
    ...(time && { time }),
    conversationId: conversation.conversationId,
    offset,
    limit: conversationPageSize,
  });
  const current = opened && conversationMessageKey(opened);
  const reader = current ? page.data?.messages.find((message) => conversationMessageKey(message) === current) : null;
  const readerDelivery = reader?.delivery;
  const latest = conversationMessageKey(conversation.latest);
  const isTarget = !!reader && !!location && current === conversationMessageKey(location.message);

  useEffect(() => {
    if (current && page.isSuccess && !page.isFetching && !reader) onRevoked();
  }, [current, onRevoked, page.isFetching, page.isSuccess, reader]);

  useLayoutEffect(() => {
    if (!isTarget || hasFocused.current) return;
    const frame = requestAnimationFrame(() => {
      targetReader.current?.scrollIntoView({ block: "center" });
      targetReader.current?.focus({ preventScroll: true });
      hasFocused.current = true;
      setHighlighted(true);
    });
    const timer = setTimeout(() => setHighlighted(false), 4300);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [isTarget]);

  useLayoutEffect(() => {
    if (!page.isSuccess || !timeline.current) return;
    if (location) {
      const target = Array.from(
        timeline.current.querySelectorAll<HTMLButtonElement>("[data-mail-timeline-message]"),
      ).find((button) => button.dataset["mailTimelineMessage"] === conversationMessageKey(location.message));
      if (target) {
        timeline.current.scrollTop += target.getBoundingClientRect().top - timeline.current.getBoundingClientRect().top;
        return;
      }
    }
    timeline.current.scrollTop = timeline.current.scrollHeight;
  }, [location, offset, page.isSuccess]);

  useEffect(() => {
    if (!page.isSuccess || !timelineEnd.current || !timeline.current) return;
    const observer = new IntersectionObserver(([entry]) => setAtEnd(entry?.isIntersecting === true), {
      root: timeline.current,
    });
    observer.observe(timelineEnd.current);
    return () => observer.disconnect();
  }, [page.isSuccess]);

  const menuMessage = menu && page.data?.messages.find((item) => conversationMessageKey(item) === menu.key);

  function act(message: ConversationMessage, action: ReaderCommand["action"], trigger: HTMLButtonElement) {
    if (readOnly || message.source === "sent") return;
    if (conversationMessageKey(message) === current || action === "reply") {
      setCommand({ action, trigger, id: conversationMessageKey(message) });
      onOpen(message, trigger);
      return;
    }
    // Updating a collapsed message must not open its body and trigger automatic reading.
    const { accountId, folder, localMessageId } = message;
    setMarking(true);
    const capability = action === "unread" ? "mail.messages.markUnread" : "mail.messages.markRead";
    void engine
      .call<{ state: string; remoteSynced: boolean }>(
        capability,
        { accountId, folder, localMessageId },
        { write: true },
      )
      .then((result) => {
        if (result.state === "needs-refresh") feedback("邮件定位已变化，请重新同步目录。", "info");
        else if (!result.remoteSynced) feedback(action === "unread" ? "仅在本机标为未读" : "仅在本机标为已读", "info");
        void onChanged();
        void page.refetch();
      })
      .catch(() => feedback("无法更新读信状态，请重试。", "info"))
      .finally(() => setMarking(false));
  }

  function movePage(next: number, trigger: HTMLButtonElement) {
    setCommand(null);
    onOpen(null, trigger);
    setOffset(next);
    heading.current?.focus();
  }

  return (
    <section className="hu-mail-timeline-pane" aria-label="缓存邮件往来">
      <header className="hu-mail-timeline-head" data-control-toolbar="">
        <h3 tabIndex={-1} ref={heading}>
          往来 · {conversation.count} 封邮件
        </h3>
        {conversation.participants.length > 0 && (
          <div className="hu-mail-row" aria-label="公开参与者" role="group">
            {conversation.participants.map((address) => (
              <CopyFeedbackButton
                key={address}
                text={address}
                label={`复制 ${address}`}
                value={address}
                writeText={host()?.copyText}
                successMessage="已复制地址。"
                errorMessage="无法复制地址。"
              />
            ))}
          </div>
        )}
      </header>
      {page.isPending && <p role="status">正在读取缓存邮件。</p>}
      {page.isError && (
        <Banner tone="danger" action={<Button onClick={() => void page.refetch()}>重试读取</Button>}>
          无法读取此对话。
        </Banner>
      )}
      {page.data && (
        <div ref={timeline} className="hu-mail-timeline" role="region" aria-label="往来邮件" tabIndex={0}>
          {[...page.data.messages].reverse().map((message) => {
            const key = conversationMessageKey(message);
            const selected = key === current;
            const outgoing = message.source === "sent" || !!message.delivery;
            const address = outgoing
              ? (accounts.find((owner) => owner.accountId === message.accountId)?.definition.settings.email ?? "我")
              : conversation.participants.join("、");
            const subject = message.subject || "无主题";
            const avatar = <MailAvatar name={address} group={!outgoing && conversation.participants.length > 1} />;
            return (
              <article key={key} className="hu-mail-message" data-outgoing={outgoing}>
                <div className="hu-mail-bubble">
                  <div className="hu-mail-message-meta">
                    {avatar}
                    <span className="hu-mail-sender" title={address}>
                      {address}
                    </span>
                    <MailTime date={message.date} zone={zone} />
                    <IconButton
                      icon={MoreHorizontal}
                      label={`邮件操作 ${subject}`}
                      aria-haspopup="menu"
                      aria-expanded={menuOpen && menu?.key === key}
                      aria-controls={menuOpen && menu?.key === key ? menuId : undefined}
                      onClick={(event) => {
                        setMenu({ key, anchor: event.currentTarget });
                        setMenuOpen(!menuOpen || menu?.key !== key);
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== "ArrowDown") return;
                        event.preventDefault();
                        setMenuOpen(true);
                        setMenu({ key, anchor: event.currentTarget });
                      }}
                    />
                  </div>
                  <div className="hu-mail-subject-line">
                    <ContentButton
                      variant="text"
                      data-mail-timeline-message={key}
                      aria-expanded={selected}
                      onClick={(event) => {
                        setCommand(null);
                        onOpen(selected ? null : message, event.currentTarget);
                      }}
                    >
                      <span className="hu-mail-message-subject">
                        {message.source === "imap" && message.pendingBytes ? "待下载 · " : ""}
                        {subject}
                      </span>
                    </ContentButton>
                    {message.source !== "sent" && message.readState === "unread" && (
                      <span className="hu-mail-unread">未读</span>
                    )}
                  </div>
                  {selected && reader && (
                    <div
                      ref={targetReader}
                      {...(isTarget && {
                        tabIndex: -1,
                        role: "group",
                        "aria-label": "已定位邮件",
                        "data-mail-highlighted": highlighted,
                      })}
                    >
                      {readerDelivery && (
                        <>
                          <RecipientDeliveryList recipients={readerDelivery.recipients} />
                          {readerDelivery.recipients.some(({ state }) => state === "unknown") && (
                            <Button onClick={() => onCheckDelivery(readerDelivery.operationId)}>
                              在发件箱核对投递
                            </Button>
                          )}
                        </>
                      )}
                      {reader.source !== "sent" ? (
                        <MailReader
                          key={current}
                          view="conversation"
                          {...(command && command.id === current && { command })}
                          message={reader}
                          onRevoked={onRevoked}
                          readOnly={readOnly}
                          onRead={async () => {
                            void onChanged();
                            return page.refetch();
                          }}
                          onRefresh={() => onRefresh(reader.folder, reader.accountId)}
                          onCompose={onCompose}
                        />
                      ) : (
                        <SentConversationMessage key={reader.operationId} message={reader} />
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
          <div ref={timelineEnd} aria-hidden="true" />
        </div>
      )}
      {clipboard.dialog}
      {menu && menuMessage && (
        <ActionMenu
          id={menuId}
          anchor={menu.anchor}
          label={`邮件操作 ${menuMessage.subject || "无主题"}`}
          align="end"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          onClosed={() => setMenu(null)}
          items={[
            ...(menuMessage.source === "sent" || readOnly
              ? []
              : [
                  { id: "reply", label: "回复", run: () => act(menuMessage, "reply", menu.anchor) },
                  {
                    id: "mark",
                    label: menuMessage.readState === "unread" ? "标为已读" : "标为未读",
                    disabled: marking,
                    run: () => act(menuMessage, menuMessage.readState === "unread" ? "read" : "unread", menu.anchor),
                  },
                ]),
            {
              id: "copy",
              label: "复制地址",
              run: () =>
                void clipboard.copy(conversation.participants.join(", ")).then((result) => {
                  if (result === "copied") feedback("已复制地址。");
                }),
            },
          ]}
        />
      )}
      <footer className="hu-mail-timeline-actions">
        {!readOnly && page.data && (reader || !offset) && (reader ?? conversation.latest).source !== "sent" && (
          <Button onClick={(event) => act(reader ?? conversation.latest, "reply", event.currentTarget)}>回复</Button>
        )}
        {page.data && (offset > 0 || !atEnd || (current && current !== latest)) && (
          <Button
            type="button"
            onClick={(event) => {
              setCommand(null);
              setOffset(0);
              if (timeline.current) {
                timeline.current.scrollTop = timeline.current.scrollHeight;
                timeline.current.focus({ preventScroll: true });
              }
              onOpen(conversation.latest, event.currentTarget);
            }}
          >
            返回最新
          </Button>
        )}
        {page.data && (offset > 0 || page.data.nextOffset !== null) && (
          <nav className="hu-mail-row" aria-label="往来分页">
            <Button
              disabled={!offset}
              onClick={(event) => movePage(Math.max(0, offset - conversationPageSize), event.currentTarget)}
            >
              上页
            </Button>
            <Button
              disabled={page.data.nextOffset === null}
              onClick={(event) => movePage(page.data!.nextOffset!, event.currentTarget)}
            >
              下页
            </Button>
          </nav>
        )}
      </footer>
    </section>
  );
}

function SentConversationMessage({ message }: { message: Extract<ConversationMessage, { source: "sent" }> }) {
  const body = useCapability<{ text: string }>("mail.conversations.sentBody", {
    accountId: message.accountId,
    operationId: message.operationId,
  });
  return (
    <section className="hu-mail-reader" aria-label="本机已发正文">
      <h3>{message.subject || "无主题"}</h3>
      {body.isPending && <p>正在读取本机已发正文…</p>}
      {body.isError && <Banner>此邮件已不在公开对话中。</Banner>}
      {body.data && <p className="hu-mail-plain">{body.data.text || "没有可显示的正文。"}</p>}
    </section>
  );
}
