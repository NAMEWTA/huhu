import type { Settings } from "@huhu/contracts";
import { isValidVaultTimeZone } from "@huhu/contracts/vault-time";
import { useWorkbenchFeedback } from "@huhu/ui";
import {
  mailCacheObservation,
  browserSessionLifetime,
  queryKey,
  registerExitParticipant,
  localExitRequest,
  registerFlusher,
  takeAutomationSource,
  useCapability,
  useEngine,
  useQueryClient,
  type ExitParticipant,
  type ModuleProps,
} from "@huhu/workbench";
import { useCallback, useSyncExternalStore, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { DraftContent } from "../engine/draft-content.js";
import type { LocatedMessage } from "../engine/conversations.js";
import { type MailProvider } from "../shared/presets.js";
import type { MailPeriod } from "../shared/mail-calendar.js";
import { type RemovalTarget } from "./MailAccountRemovalDialog.js";
import { type MailComposerLeave } from "./MailComposer.js";
import { useMailColumn } from "./MailPaneSeparator.js";
import { type SyncState } from "./MailSyncSettings.js";
import type { DeliverySummary, Draft, DraftSummary, MailAccountRowData } from "./mail-types.js";
import { useMailPaneWidths } from "./useMailPaneWidths.js";
import { useMailDayWindow, useMailReadObservation } from "./mail-observation.js";
import { type AccountDialog } from "./mail-module-model.js";
import { useMailPresentation } from "./useMailPresentation.js";
import { useMailAccountActions } from "./useMailAccountActions.js";
import { useMailLocation } from "./useMailLocation.js";
import { useMailComposeActions } from "./useMailComposeActions.js";
import { useMailViewModel } from "./useMailViewModel.js";

const vaultView = { view: "metadata" } as const;

function useMailModuleState() {
  const engine = useEngine();
  const query = useQueryClient();
  const cacheObservation = useMemo(() => mailCacheObservation(query, engine.vaultId), [query, engine]);
  const cacheRevision = useSyncExternalStore(
    cacheObservation.subscribe,
    cacheObservation.getSnapshot,
    cacheObservation.getSnapshot,
  );
  const access = useCapability<{ readOnly: boolean }>("vault.info", vaultView);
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

  return {
    engine,
    query,
    cacheObservation,
    cacheRevision,
    access,
    accounts,
    syncSettings,
    drafts,
    deliveries,
    settings,
    zone,
    period,
    setPeriod,
    time,
    readRevision,
    searchOpen,
    setSearchOpen,
    settingsOpen,
    setSettingsOpen,
    settingsFromPlan,
    setSettingsFromPlan,
    sourceAccount,
    syncTrigger,
    navigation,
    setNavigation,
    noticeNavigation,
    library,
    setLibrary,
    accountId,
    setAccountId,
    selectedFolder,
    setSelectedFolder,
    draftId,
    setDraftId,
    operationId,
    setOperationId,
    dialog,
    setDialog,
    accountsOpen,
    setAccountsOpen,
    contactWidth,
    resizePane,
    paneSaveFailed,
    retryPaneSaves,
    drainPaneSaves,
    paneSavesSettled,
    paneVersion,
    accountColumn,
    accountPaneId,
    rowRequests,
    rowSync,
    setRowSync,
    collapsed,
    setCollapsed,
    composer,
    composerRef,
    composerVersion,
    setComposer,
    readingTarget,
    setReadingTarget,
    restoringTarget,
    setRestoringTarget,
    routeLookup,
    readingMessage,
    setReadingMessage,
    accountEpoch,
    setAccountEpoch,
    searchRevision,
    setSearchRevision,
    composing,
    returnToComposeTrigger,
    composerSender,
    feedback,
  };
}
export type MailModuleState = ReturnType<typeof useMailModuleState>;
export function useMailModuleController({
  registerLeaveGuard,
  registerProtection,
  onNavigate,
}: Pick<ModuleProps, "registerLeaveGuard" | "registerProtection" | "onNavigate">) {
  const state = useMailModuleState();
  const {
    engine,
    query,
    drainPaneSaves,
    paneSavesSettled,
    paneVersion,
    composer,
    composerRef,
    composerVersion,
    setComposer,
    composing,
    composerSender,
  } = state;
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
        query.getQueryData<{ readOnly: boolean }>(queryKey(engine.vaultId, "vault.info", vaultView))?.readOnly;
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

  const presentation = useMailPresentation(state);
  const actions = useMailAccountActions(state, presentation);
  const routes = useMailLocation(state, presentation, actions);
  const compose = useMailComposeActions(state, presentation, registerComposerGuard, onNavigate);
  return useMailViewModel(state, presentation, actions, routes, compose, onNavigate);
}
export type MailModuleViewModel = ReturnType<typeof useMailModuleController>;
