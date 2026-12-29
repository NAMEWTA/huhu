import { useHasCapability, useEngineEvents } from "@huhu/workbench";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type MailProvider } from "../shared/presets.js";
import { useMailRefreshMotion } from "./mail-observation.js";
import { onMailSearchRequest } from "./mail-search-command.js";
import type { MailAccountRowData } from "./mail-types.js";
import { emptyAccounts, canRefreshAccount, type ConversationSelection } from "./mail-module-model.js";
import type { MailModuleState } from "./MailModuleController.js";

export function useMailPresentation(state: MailModuleState) {
  const {
    engine,
    query,
    cacheRevision,
    access,
    accounts,
    syncSettings,
    drafts,
    deliveries,
    period,
    time,
    searchOpen,
    setSearchOpen,
    navigation,
    setNavigation,
    noticeNavigation,
    accountId,
    selectedFolder,
    draftId,
    operationId,
    rowRequests,
    rowSync,
    setRowSync,
    setAccountEpoch,
    setSearchRevision,
    feedback,
  } = state;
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
  const scheduledSync = useMemo(
    () => new Map(syncSettings.data?.accounts.map((state) => [state.accountId, state])),
    [syncSettings.data?.accounts],
  );
  const isSyncing = useCallback(
    (id: string) => rowSync.get(id)?.busy || scheduledSync.get(id)?.phase === "refreshing",
    [rowSync, scheduledSync],
  );
  const syncing = useMemo(() => {
    const busy = new Map<string, string | null>();
    for (const { accountId } of rows) {
      if (!isSyncing(accountId)) continue;
      const scheduled = scheduledSync.get(accountId);
      busy.set(accountId, scheduled?.phase === "refreshing" ? scheduled.at : null);
    }
    return busy;
  }, [isSyncing, rows, scheduledSync]);
  const spinning = useMailRefreshMotion(syncing);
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

  return {
    error,
    setError,
    composeTrigger,
    accountActionTrigger,
    searchTrigger,
    detailSearch,
    searchReturn,
    openSearch,
    periodControl,
    accountList,
    rememberedConversations,
    switchAccounts,
    draftsTrigger,
    loadingDraft,
    setLoadingDraft,
    rows,
    accountVersions,
    account,
    folder,
    selectionKey,
    location,
    groups,
    draft,
    activeOperationId,
    readOnly,
    accountSetup,
    canManageAccounts,
    aiSettings,
    scheduledSync,
    spinning,
    isSyncing,
    canRefreshAll,
    refetchAccounts,
    changed,
  };
}
export type MailPresentationState = ReturnType<typeof useMailPresentation>;
