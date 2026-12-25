import { useWebSelection } from "@huhu/workbench/web-location";
import type { Settings } from "@huhu/contracts";
import { isValidVaultTimeZone } from "@huhu/contracts/vault-time";
import { type DialogPresentation, useWorkbenchFeedback } from "@huhu/ui";
import {
  useHasCapability,
  mailCacheObservation,
  browserSessionLifetime,
  queryKey,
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
import { useCallback, useSyncExternalStore, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { DraftContent } from "../engine/draft-content.js";
import type { LocatedMessage, MailLocationTarget } from "../engine/conversations.js";
import { type MailProvider } from "../shared/presets.js";
import type { MailPeriod } from "../shared/mail-calendar.js";
import { isPublicMailFolder } from "../shared/mail-folder-visibility.js";
import { type RemovalTarget } from "./MailAccountRemovalDialog.js";
import { type MailAccountAction } from "./MailAccountRow.js";
import { MailComposer, type MailComposerLeave } from "./MailComposer.js";
import { type RelatedDraft } from "./MailReader.js";
import { useMailColumn } from "./MailPaneSeparator.js";
import { type SyncState } from "./MailSyncSettings.js";
import { onMailNotificationRequest } from "./mail-notification-command.js";
import { onMailSearchRequest } from "./mail-search-command.js";
import type { DeliverySummary, Draft, DraftSummary, MailAccount, MailAccountRowData } from "./mail-types.js";
import { useMailPaneWidths } from "./useMailPaneWidths.js";
import { useMailDayWindow, useMailReadObservation } from "./mail-observation.js";
import {
  emptyAccounts,
  isMailboxQuery,
  accountTitle,
  canRefreshAccount,
  refreshErrorMessage,
  conversationPageSize,
  relatedDraft,
  type AccountDialog,
  type ConversationSelection,
} from "./mail-module-model.js";

export function useMailModuleController({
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
  return {
    accountsView: {
      access,
      account,
      accountActionTrigger,
      accountColumn,
      accountId,
      accountList,
      accountNames,
      accountPaneId,
      accountSetup,
      accountSetupAvailable,
      accounts,
      accountsOpen,
      addAccount,
      canManageAccounts,
      canRefreshAll,
      chooseAccount,
      closeAccounts,
      collapsed,
      folder,
      groups,
      isSyncing,
      manageAccount,
      refreshAccount,
      rowSync,
      rows,
      scheduledSync,
      setAccountId,
      setCollapsed,
      setSelectedFolder,
      switchAccounts,
      toggleAccounts,
    },
    navigationView: {
      cacheRevision,
      clearLocation,
      contactWidth,
      location,
      navigation,
      onNavigate,
      paneSaveFailed,
      period,
      periodControl,
      readOnly,
      readRevision,
      rememberedConversations,
      resizePane,
      retryPaneSaves,
      selectionKey,
      setPeriod,
      setReadingMessage,
      setReadingTarget,
      time,
      zone,
    },
    searchView: {
      accountEpoch,
      accountVersions,
      detailSearch,
      locate,
      openSearch,
      searchOpen,
      searchReturn,
      searchRevision,
      searchTrigger,
      setSearchOpen,
    },
    libraryView: {
      activeOperationId,
      deliveries,
      draft,
      drafts,
      draftsTrigger,
      error,
      library,
      libraryError,
      libraryQuery,
      loadingDraft,
      openDelivery,
      resume,
      setDraftId,
      setError,
      setLibrary,
      setOperationId,
      showDelivery,
    },
    settingsView: {
      aiSettings,
      settings,
      settingsFromPlan,
      settingsOpen,
      setSettingsFromPlan,
      setSettingsOpen,
      sourceAccount,
      syncSettings,
      syncTrigger,
    },
    composeView: {
      composeFromMessage,
      composerSender,
      composing,
      inlineComposer,
      renderComposer,
      restoreComposerFocus,
      setComposer,
      showComposer,
    },
    dialogsView: { changed, closeAccountDialog, dialog, restoreAccountFocus, setDialog, setSync, engine },
  };
}

export type MailModuleViewModel = ReturnType<typeof useMailModuleController>;
