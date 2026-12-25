import { useWebSelection } from "@huhu/workbench/web-location";
import { EVENT_PAYLOADS } from "@huhu/contracts";
import {
  DialogPresence,
  controlMotion,
  copyDeferredText,
  copyText,
  readClipboardText,
  Badge,
  Button,
  CopyFeedbackButton,
  ConfirmDialog,
  EmptyState,
  Field,
  IconButton,
  PageHead,
  SearchBox,
} from "@huhu/ui";
import { MasterDetailPane, type MasterDetailLayout } from "@huhu/ui/master-detail";
import { SwipeActionRow } from "@huhu/ui/swipe-row";
import { InitialAvatar, useInitialTransition } from "@huhu/ui/controls";
import {
  CapabilityError,
  host,
  useEngine,
  useEngineEvents,
  type EngineClient,
  type ModuleProps,
} from "@huhu/workbench";
import { Eye, EyeOff, KeyRound, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import {
  Fragment,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { z } from "zod";
import type {
  EntryDetail,
  EntrySummaryList,
  SafeSession,
  Tag,
  TagList,
  UpdateEntryReceipt,
} from "../engine/personal.js";
import { EntryEditor, type EditTarget, type SaveReceipt } from "./EntryEditor.js";
import { clearClipboardProof, createClipboardProof, matchesCopy, type ClipboardProof } from "./clipboard-proof.js";
import { TagBadge, TagManager } from "./SafeTags.js";

export type PersonalEntry = z.output<typeof EntryDetail>;
type Catalog = { revision: number; entries: PersonalEntry[]; tags: Tag[] };
type Selection = { entryId: string; accountId?: string };
type RemoveTarget = Extract<EditTarget, { kind: "entry" | "account" }>;
type TagFilter = string[] | null;
type Pane = "entries" | "accounts" | "detail";
/** 已收起、但转场层仍可能保留的详情不得再显示明文：由工作区在每次渲染里决定，沿上下文穿过转场保留的旧节点。 */
const SecretGate = createContext<"hidden" | "masked" | "available">("hidden");

function CurrentDetail({ children }: { children: ReactNode }) {
  return useContext(SecretGate) === "hidden" ? null : children;
}

/** 已从目录移除的行，仅为收缩动画保留原位置。 */
type Leaving =
  | { kind: "entry"; row: PersonalEntry; index: number }
  | { kind: "account"; entryId: string; row: PersonalEntry["accounts"][number]; index: number };
const OUTER_BREAKPOINT = 768;
const INNER_BREAKPOINT = 480;
const NEVER_SPLIT = Number.MAX_SAFE_INTEGER;

function matchesTags(entry: PersonalEntry, filter: TagFilter): boolean {
  return filter === null ? entry.tagIds.length === 0 : filter.every((id) => entry.tagIds.includes(id));
}

function sessionEnded(error: unknown): boolean {
  return (
    error instanceof CapabilityError &&
    ["SAFE_LOCKED", "PLUGIN_DISABLED", "ENGINE_CLOSING", "UNAUTHENTICATED", "PERMISSION_DENIED"].includes(error.code)
  );
}

async function readCatalog(engine: EngineClient, session: SafeSession, signal: AbortSignal): Promise<Catalog> {
  for (let attempt = 0; attempt < 3; attempt++) {
    signal.throwIfAborted();
    const [summary, directory] = await Promise.all([
      engine.call<z.output<typeof EntrySummaryList>>("safe.entries.summaryList", { session }, { signal }),
      engine.call<z.output<typeof TagList>>("safe.tags.list", { session }, { signal }),
    ]);
    signal.throwIfAborted();
    if (directory.revision === summary.revision)
      return { revision: summary.revision, entries: summary.entries.toReversed(), tags: directory.tags };
  }
  throw new Error("Safe changed while reading");
}

export function PersonalWorkspace({
  headerActions,
  instanceId,
  generation,
  onSessionEnded,
  registerLeaveGuard,
}: SafeSession & {
  headerActions?: ReactNode;
  onSessionEnded(): void;
  registerLeaveGuard?: ModuleProps["registerLeaveGuard"];
}) {
  const engine = useEngine();
  const session = { instanceId, generation };
  const lifetime = useRef<AbortController | null>(null);
  const catalogEpoch = useRef(0);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [query, setQuery] = useState("");
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [mask, setMask] = useState(0);
  useLayoutEffect(() => {
    const hide = () => {
      setPageVisible(false);
      setMask((value) => value + 1);
    };
    const sync = () => (document.hidden ? hide() : setPageVisible(true));
    const onDialogFocus = (event: FocusEvent) => {
      const dialog = event.target instanceof Element && event.target.closest("dialog[open]");
      if (dialog && !(event.relatedTarget instanceof Node && dialog.contains(event.relatedTarget)))
        setMask((value) => value + 1);
    };
    document.addEventListener("focusin", onDialogFocus);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", sync);
    return () => {
      document.removeEventListener("focusin", onDialogFocus);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", sync);
    };
  }, []);
  const [tagFilter, setTagFilter] = useState<TagFilter>([]);
  const [managingTags, setManagingTags] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [pane, setPane] = useState<Pane>("entries");
  const [editor, setEditor] = useState<EditTarget | null>(null);
  const [removal, setRemoval] = useState<RemoveTarget | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [outerLayout, setOuterLayout] = useState<MasterDetailLayout>("split");
  const [innerLayout, setInnerLayout] = useState<MasterDetailLayout>("split");
  const rows = useRef(new Map<string, HTMLButtonElement>());
  const search = useRef<HTMLDivElement>(null);
  const entryHeading = useRef<HTMLHeadingElement>(null);
  const accountHeading = useRef<HTMLHeadingElement>(null);
  const selectedAccount = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<string | null>(null);
  const focusWithin = useRef<{
    target: "entry-heading" | "account-heading" | "account-row";
    from: Element | null;
  } | null>(null);

  const pendingDialogFocus = useRef(false);

  /** 锁库或会话结束：同一次提交里丢掉目录、选择和所有对话框，离场层与分栏里不会留下明文。 */
  function clearSensitive() {
    ++catalogEpoch.current;
    lifetime.current?.abort();
    pendingDialogFocus.current = false;
    focusWithin.current = null;
    setCatalog(null);
    setQuery("");
    setTagFilter([]);
    setSaved(false);
    returnTo.current = null;
    setSelection(null);
    setPane("entries");
    setEditor(null);
    setRemoval(null);
    setManagingTags(false);
    setLeaving(null);
  }

  function endSession() {
    clearSensitive();
    onSessionEnded();
  }

  function handleError(error: unknown) {
    if (!sessionEnded(error)) return false;
    endSession();
    return true;
  }

  useEngineEvents((event) => {
    if (event.vaultId !== engine.vaultId) return;
    if (event.type === "safe.locked") {
      const lock = EVENT_PAYLOADS["safe.locked"].safeParse(event.payload);
      if (lock.success && instanceId === lock.data.instanceId && generation <= lock.data.generation) endSession();
    }
    if (event.type === "engine.closing") endSession();
    if (event.type === "plugin.stateChanged") {
      const plugin = EVENT_PAYLOADS["plugin.stateChanged"].safeParse(event.payload);
      if (plugin.success && plugin.data.id === "safe" && plugin.data.state !== "active") endSession();
    }
  });

  async function reload(signal: AbortSignal) {
    const epoch = catalogEpoch.current;
    const current = await readCatalog(engine, session, signal);
    signal.throwIfAborted();
    if (epoch !== catalogEpoch.current) return current;
    setCatalog(current);
    const available = new Set(current.tags.map((tag) => tag.tagId));
    setTagFilter((filter) =>
      filter && !filter.every((id) => available.has(id)) ? filter.filter((id) => available.has(id)) : filter,
    );
    setLoadError(false);
    return current;
  }

  function load(signal: AbortSignal) {
    void reload(signal).catch((error: unknown) => {
      if (signal.aborted) return;
      if (!handleError(error)) setLoadError(true);
    });
  }

  useLayoutEffect(() => {
    clearSensitive();
    const controller = new AbortController();
    lifetime.current = controller;
    setRemoving(false);
    setRemoveError(null);
    setLoadError(false);
    load(controller.signal);
    return () => {
      controller.abort();
      lifetime.current = null;
    };
  }, [engine, instanceId, generation]);

  const tags = catalog?.tags ?? [];
  const tagsById = new Map(tags.map((tag) => [tag.tagId, tag]));
  const tagCounts = new Map<string, number>();
  for (const item of catalog?.entries ?? []) {
    for (const id of item.tagIds) tagCounts.set(id, (tagCounts.get(id) ?? 0) + 1);
  }

  function restoreSelectionFocus() {
    if (!pendingDialogFocus.current && focusWithin.current && entry) {
      const { target, from } = focusWithin.current;
      const element =
        target === "entry-heading"
          ? entryHeading.current
          : target === "account-heading"
            ? accountHeading.current
            : selectedAccount.current;
      if (element) {
        focusWithin.current = null;
        const doc = element.ownerDocument;
        // A save may wait for a catalog read before its target exists. Keep focus the user moved meanwhile.
        if (doc.activeElement === from || doc.activeElement === doc.body) element.focus();
      }
    }
    if (returnTo.current !== null) {
      const row = rows.current.get(returnTo.current);
      returnTo.current = null;
      (row ?? search.current?.querySelector("input"))?.focus();
    }
  }

  function afterDialogClose() {
    if (!pendingDialogFocus.current) return;
    pendingDialogFocus.current = false;
    if (focusWithin.current) focusWithin.current.from = document.activeElement;
    restoreSelectionFocus();
  }

  const term = query.trim().toLowerCase();
  function match(item: PersonalEntry, needle: string) {
    const matches = (value: string) => value.toLowerCase().includes(needle);
    const hitIndex = needle
      ? item.accounts.findIndex((candidate) =>
          [candidate.account, candidate.phone, candidate.email, candidate.note].some(matches),
        )
      : -1;
    const hit = item.accounts[hitIndex];
    const tagMatches = item.tagIds.some((id) => matches(tagsById.get(id)?.name ?? ""));
    return matches(item.name) || matches(item.url) || tagMatches || hit ? { item, hit, hitIndex } : null;
  }
  const entryRows = catalog?.entries ?? [];
  const shownEntries = leaving?.kind === "entry" ? entryRows.toSpliced(leaving.index, 0, leaving.row) : entryRows;
  const list = shownEntries.flatMap((item) => {
    if (!matchesTags(item, tagFilter)) return [];
    const result = match(item, term);
    return result ? [result] : [];
  });
  const selected = list.find(({ item }) => item.entryId === selection?.entryId && item !== leaving?.row);
  const entry = selected?.item;
  const account = selection?.accountId
    ? entry?.accounts.find((item) => item.accountId === selection.accountId)
    : entry?.accounts[0];
  const view = entry ? pane : "entries";
  useLayoutEffect(restoreSelectionFocus, [selection, entry, view]);
  const accountRows = entry?.accounts ?? [];
  const shownAccounts =
    leaving?.kind === "account" && leaving.entryId === entry?.entryId
      ? accountRows.toSpliced(leaving.index, 0, leaving.row)
      : accountRows;

  function searchEntries(value: string) {
    setMask((version) => version + 1);
    setQuery(value);
    if (!entry) return;
    const result = match(entry, value.trim().toLowerCase());
    if (!result) {
      setSelection(null);
      setPane("entries");
    } else if (result.hit) {
      setSelection({ entryId: entry.entryId, accountId: result.hit.accountId });
    }
  }

  function filterTags(filter: TagFilter) {
    setMask((version) => version + 1);
    if (entry && !matchesTags(entry, filter)) {
      setSelection(null);
      setPane("entries");
    }
    setTagFilter(filter);
  }

  function renderTags(item: PersonalEntry) {
    return item.tagIds.flatMap((id) => {
      const tag = tagsById.get(id);
      return tag ? [<TagBadge key={id} tag={tag} />] : [];
    });
  }

  function select(next: Selection, nextPane: "accounts" | "detail") {
    setMask((version) => version + 1);
    focusWithin.current = {
      target: nextPane === "accounts" ? "entry-heading" : "account-heading",
      from: document.activeElement,
    };
    setSelection(next);
    setPane(nextPane);
  }

  useWebSelection(
    "safe",
    pane === "entries" || !selection
      ? "all"
      : ["all", selection.entryId, ...(pane === "detail" && selection.accountId ? [selection.accountId] : [])].join(
          "/",
        ),
    (path) => {
      const [section, entryId, accountId] = (path ?? "").split("/");
      const item = catalog?.entries.find((row) => row.entryId === entryId);
      if (section === "all" && item) {
        setQuery("");
        setTagFilter([]);
        if (accountId && item.accounts.some((row) => row.accountId === accountId))
          select({ entryId: item.entryId, accountId }, "detail");
        else select({ entryId: item.entryId }, "accounts");
      } else {
        setSelection(null);
        setPane("entries");
      }
    },
    !!catalog,
  );
  function openEditor(target: EditTarget) {
    setSaved(false);
    setEditor(target);
  }

  function finishSave(receipt: SaveReceipt) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted) return;
    catalogEpoch.current++;
    pendingDialogFocus.current = true;
    setEditor(null);
    setSaved(true);
    const sameEntry = entry?.entryId === receipt.entryId;
    const accountId = receipt.accountId ?? (sameEntry ? account?.accountId : undefined);
    const nextPane = receipt.accountId || (sameEntry && pane === "detail") ? "detail" : "accounts";
    select({ entryId: receipt.entryId, ...(accountId ? { accountId } : {}) }, nextPane);
    const epoch = catalogEpoch.current;
    void reload(signal)
      .then((current) => {
        if (signal.aborted || epoch !== catalogEpoch.current) return;
        const item = current.entries.find((candidate) => candidate.entryId === receipt.entryId);
        if (!item) return;
        if (!matchesTags(item, tagFilter)) setTagFilter((filter) => (filter === tagFilter ? [] : filter));
        if (!match(item, term)) setQuery((value) => (value === query ? "" : value));
      })
      .catch((error: unknown) => {
        if (!signal.aborted && !handleError(error)) setLoadError(true);
      });
  }

  function confirmRemove(target: RemoveTarget) {
    setSaved(false);
    setRemoveError(null);
    setRemoval(target);
  }

  async function remove() {
    const signal = lifetime.current?.signal;
    if (!removal || removing || !signal || signal.aborted) return;
    const { entry: target } = removal;
    const input = { session, entryId: target.entryId, expectedRevision: target.revision };
    setRemoving(true);
    setRemoveError(null);
    try {
      if (removal.kind === "entry") {
        await engine.call(
          "safe.entries.delete",
          { ...input, confirmedAccountCount: target.accounts.length },
          { write: true, signal },
        );
        signal.throwIfAborted();
        catalogEpoch.current++;
        setCatalog(
          (current) =>
            current && { ...current, entries: current.entries.filter(({ entryId }) => entryId !== target.entryId) },
        );
        if (selection?.entryId === target.entryId) {
          setSelection(null);
          setPane("entries");
        }
        setLeaving({
          kind: "entry",
          row: target,
          index: entryRows.findIndex(({ entryId }) => entryId === target.entryId),
        });
      } else {
        const { account: removed } = removal;
        const receipt = await engine.call<z.output<typeof UpdateEntryReceipt>>(
          "safe.accounts.delete",
          { ...input, accountId: removed.accountId },
          { write: true, signal },
        );
        signal.throwIfAborted();
        catalogEpoch.current++;
        setCatalog(
          (current) =>
            current && {
              ...current,
              entries: current.entries.map((item) =>
                item.entryId === target.entryId
                  ? {
                      ...item,
                      revision: Math.max(item.revision, receipt.revision),
                      accounts: item.accounts.filter(({ accountId }) => accountId !== removed.accountId),
                    }
                  : item,
              ),
            },
        );
        pendingDialogFocus.current = true;
        if (
          !match({ ...target, accounts: target.accounts.filter((item) => item.accountId !== removed.accountId) }, term)
        )
          setQuery("");
        const index = target.accounts.findIndex(({ accountId }) => accountId === removed.accountId);
        const neighbor = target.accounts[index + 1] ?? target.accounts[index - 1];
        const keep = account && account.accountId !== removed.accountId ? account : neighbor;
        select({ entryId: target.entryId, ...(keep && { accountId: keep.accountId }) }, "accounts");
        setLeaving({ kind: "account", entryId: target.entryId, row: removed, index });
      }
      setRemoval(null);
    } catch (error) {
      if (signal.aborted || handleError(error)) return;
      if (error instanceof CapabilityError && (error.code === "VERSION_CONFLICT" || error.code === "NOT_FOUND")) {
        setRemoveError("条目已在另一处变化。请重新打开详情后确认删除。");
        load(signal);
      } else setRemoveError(error instanceof Error ? error.message : "删除结果待核实，请重新读取保险箱");
    } finally {
      if (!signal.aborted) setRemoving(false);
    }
  }

  function finishLeaving() {
    const signal = lifetime.current?.signal;
    if (leaving?.kind === "entry" && document.activeElement === document.body)
      search.current?.querySelector("input")?.focus();
    setLeaving(null);
    if (signal && !signal.aborted) load(signal);
  }

  function backToEntries() {
    if (entry) returnTo.current = entry.entryId;
    setMask((version) => version + 1);
    setPane("entries");
  }

  function backToAccounts() {
    setMask((version) => version + 1);
    focusWithin.current = { target: "account-row", from: document.activeElement };
    setPane("accounts");
  }

  const lastAccount = removal?.kind === "account" && removal.entry.accounts.length === 1;
  // 分栏时三列都在屏幕上；单栏时只有当前层可见。已收起的层不再显示明文，转场留下的旧节点同样如此。
  const outerVisible = outerLayout === "split" || view !== "entries";
  const innerVisible = innerLayout === "split" || view === "detail";
  const detailVisible = outerVisible && innerVisible && !!account;
  const secretsVisible = pageVisible && detailVisible && editor === null && !managingTags && removal === null;
  const initial = useInitialTransition({
    active: secretsVisible && view === "detail",
    value: account?.accountId,
    revision: mask,
  });
  const entriesVisible = outerLayout === "split" || view === "entries";
  const catalogError = loadError ? (
    <div className="hu-stack safe-detail-body">
      <p role="alert" className="hu-field-error">
        {saved ? "已保存，暂时无法刷新条目。" : "暂时无法读取保险箱条目。"}
      </p>
      <div className="safe-panel-actions">
        <Button
          onClick={() => {
            const signal = lifetime.current?.signal;
            if (!signal || signal.aborted) return;
            setLoadError(false);
            load(signal);
          }}
        >
          重新读取
        </Button>
      </div>
    </div>
  ) : null;

  return (
    <div className="safe-layout">
      <PageHead
        title="保险箱"
        actions={
          <>
            <span role="status" className="safe-save-status">
              {saved ? "已保存到保险箱" : null}
            </span>
            <Button
              icon={Tags}
              aria-label="标签管理"
              title="标签管理"
              disabled={!catalog}
              onClick={() => setManagingTags(true)}
            >
              <span className="safe-action-label">标签管理</span>
            </Button>
            {headerActions}
          </>
        }
      />
      <SecretGate.Provider value={!detailVisible ? "hidden" : secretsVisible ? "available" : "masked"}>
        <div className={`safe-grid ${controlMotion.fadeIn}`} data-view={view} data-testid="safe-unlocked">
          <MasterDetailPane
            testId="safe-pane"
            breakpoint={OUTER_BREAKPOINT}
            masterWidth="clamp(11rem, 28%, 20rem)"
            open={view !== "entries"}
            backLabel="条目"
            onBack={backToEntries}
            onLayoutChange={setOuterLayout}
            resolveReturnFocus={() => search.current?.querySelector("input")}
            master={
              <section className="hu-panel-frame safe-entries" aria-label="个人条目">
                <div className="shell-card-head">
                  <h2>个人条目 {catalog && <Badge>{list.length}</Badge>}</h2>
                  <IconButton
                    icon={Plus}
                    label="新建条目"
                    disabled={!catalog}
                    data-testid="safe-new"
                    onClick={() => catalog && openEditor({ kind: "create", revision: catalog.revision })}
                  />
                </div>
                <div ref={search} className="hu-system-pane-search" data-control-toolbar="">
                  <SearchBox
                    label="搜索个人条目"
                    value={query}
                    onChange={searchEntries}
                    placeholder="搜索名称、账号、标签或备注…"
                  />
                </div>
                {catalog ? (
                  <div className="safe-tag-strip safe-tag-filters" role="group" aria-label="筛选标签">
                    <Button aria-pressed={tagFilter?.length === 0} onClick={() => filterTags([])}>
                      全部
                    </Button>
                    <Button
                      aria-pressed={tagFilter === null}
                      onClick={() => filterTags(tagFilter === null ? [] : null)}
                    >
                      无标签
                    </Button>
                    {tags.map((tag) => (
                      <Button
                        key={tag.tagId}
                        aria-pressed={tagFilter?.includes(tag.tagId) ?? false}
                        onClick={() =>
                          filterTags(
                            tagFilter?.includes(tag.tagId)
                              ? tagFilter.filter((id) => id !== tag.tagId)
                              : [...(tagFilter ?? []), tag.tagId],
                          )
                        }
                      >
                        <TagBadge tag={tag} />
                      </Button>
                    ))}
                  </div>
                ) : null}
                {entriesVisible && catalogError}
                {!loadError && !catalog ? (
                  <p role="status" className="safe-detail-body">
                    正在读取条目…
                  </p>
                ) : null}
                {catalog && !loadError && !list.length ? (
                  <EmptyState
                    icon={KeyRound}
                    title={term || tagFilter?.length !== 0 ? "没有符合条件的条目" : "还没有个人条目"}
                    action={
                      term || tagFilter?.length !== 0 ? (
                        <Button
                          variant="ghost"
                          controlSize="compact"
                          onClick={() => {
                            setQuery("");
                            filterTags([]);
                            search.current?.querySelector("input")?.focus();
                          }}
                        >
                          清除筛选
                        </Button>
                      ) : null
                    }
                  />
                ) : null}
                {list.map(({ item, hit, hitIndex }) => (
                  <SwipeActionRow
                    key={item.entryId}
                    variant="divided"
                    label={item.name}
                    testId="safe-entry-row"
                    moreAction="delete"
                    onEdit={() => openEditor({ kind: "entry", entry: item })}
                    collapsing={leaving?.kind === "entry" && leaving.row.entryId === item.entryId}
                    onCollapsed={finishLeaving}
                    onDelete={() => confirmRemove({ kind: "entry", entry: item })}
                  >
                    <Button
                      ref={(node) => {
                        if (node) rows.current.set(item.entryId, node);
                        else rows.current.delete(item.entryId);
                      }}
                      type="button"
                      layout="preview"
                      rowAppearance="inset"
                      aria-current={item.entryId === entry?.entryId || undefined}
                      data-testid="safe-item"
                      onClick={() => {
                        const accountId =
                          hit?.accountId ?? (selection?.entryId === item.entryId ? selection.accountId : undefined);
                        select(
                          { entryId: item.entryId, ...(accountId ? { accountId } : {}) },
                          hit ? "detail" : "accounts",
                        );
                      }}
                    >
                      <KeyRound size={18} aria-hidden />
                      <span className="hu-flex-fill safe-entry-label">
                        <strong title={item.name}>{item.name}</strong>
                        <small title={item.url}>
                          {item.url || "未填网址"} · {item.accounts.length} 个账号
                        </small>
                        {item.tagIds.length ? (
                          <span className="safe-tag-strip safe-row-tags">{renderTags(item)}</span>
                        ) : null}
                        {hit ? (
                          <small className="safe-match">
                            命中账号 · {hitIndex + 1}. {hit.account}
                          </small>
                        ) : null}
                      </span>
                    </Button>
                  </SwipeActionRow>
                ))}
              </section>
            }
            detail={
              <MasterDetailPane
                testId="safe-account-pane"
                breakpoint={outerLayout === "split" ? INNER_BREAKPOINT : NEVER_SPLIT}
                masterWidth="clamp(11rem, 40%, 18rem)"
                open={view === "detail"}
                backLabel="账号"
                onBack={backToAccounts}
                onLayoutChange={setInnerLayout}
                resolveReturnFocus={() => selectedAccount.current}
                master={
                  <section className="hu-panel-frame safe-summary" aria-label="条目和账号" data-testid="safe-accounts">
                    {entry ? (
                      <>
                        <div className="shell-card-head">
                          <h2 ref={entryHeading} title={entry.name} tabIndex={-1} data-detail-focus="">
                            {entry.name}
                          </h2>
                          <div className="safe-panel-actions">
                            <IconButton
                              icon={Pencil}
                              label="编辑条目"
                              onClick={() => openEditor({ kind: "entry", entry })}
                            />
                            <IconButton
                              icon={Trash2}
                              label="删除条目"
                              onClick={() => confirmRemove({ kind: "entry", entry })}
                            />
                          </div>
                        </div>
                        {!entriesVisible && view === "accounts" && catalogError}
                        <div className="hu-stack safe-detail-body">
                          <Field label="网址">
                            <CopyableValue value={entry.url} label="网址" empty="未填网址" />
                          </Field>
                          {entry.tagIds.length ? <div className="safe-tag-strip">{renderTags(entry)}</div> : null}
                          <div className="safe-account-head">
                            <h3>
                              账号 <Badge>{entry.accounts.length}</Badge>
                            </h3>
                            <Button icon={Plus} onClick={() => openEditor({ kind: "add-account", entry })}>
                              新增账号
                            </Button>
                          </div>
                          <ul className="safe-account-list" aria-label="账号列表">
                            {shownAccounts.map((item, index) => (
                              <li key={item.accountId}>
                                <SwipeActionRow
                                  variant="divided"
                                  label={item.account}
                                  testId="safe-account-swipe-row"
                                  moreAction="delete"
                                  onEdit={() => openEditor({ kind: "account", entry, account: item })}
                                  collapsing={leaving?.kind === "account" && leaving.row.accountId === item.accountId}
                                  onCollapsed={finishLeaving}
                                  onDelete={() => confirmRemove({ kind: "account", entry, account: item })}
                                >
                                  <Button
                                    type="button"
                                    layout="choice"
                                    variant="ghost"
                                    rowAppearance="inset"
                                    {...(item.accountId === account?.accountId ? { ref: selectedAccount } : {})}
                                    aria-pressed={item.accountId === account?.accountId}
                                    data-testid="safe-account-row"
                                    data-account-id={item.accountId}
                                    onClick={(event) => {
                                      initial.capture(event.currentTarget);
                                      select({ entryId: entry.entryId, accountId: item.accountId }, "detail");
                                    }}
                                  >
                                    <InitialAvatar name={item.account} />
                                    <span className="safe-account-label">
                                      <strong title={item.account}>
                                        {index + 1}. {item.account}
                                      </strong>
                                      <small>{item.hasPassword ? "已设置密码" : "未设置密码"}</small>
                                    </span>
                                    {selected?.hit === item && <Badge>匹配</Badge>}
                                  </Button>
                                </SwipeActionRow>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </>
                    ) : (
                      <EmptyState icon={KeyRound} title="选择一个条目查看账号" />
                    )}
                  </section>
                }
                detail={
                  <section
                    className="hu-panel-frame safe-detail"
                    aria-label="账号详情"
                    data-testid="safe-account-detail"
                  >
                    {entry && account ? (
                      <CurrentDetail>
                        <div className="shell-card-head">
                          <h2 ref={accountHeading} title={account.account} tabIndex={-1} data-detail-focus="">
                            {account.account}
                          </h2>
                          <div className="safe-panel-actions">
                            <IconButton
                              icon={Pencil}
                              label="编辑账号"
                              onClick={() => openEditor({ kind: "account", entry, account })}
                            />
                            <IconButton
                              icon={Trash2}
                              label="删除账号"
                              onClick={() => confirmRemove({ kind: "account", entry, account })}
                            />
                          </div>
                        </div>
                        {!entriesVisible && view === "detail" && catalogError}
                        <div className="safe-record" key={`${entry.entryId}:${account.accountId}`}>
                          <div className="safe-identity">
                            <InitialAvatar name={account.account} detail ref={initial.destination} />
                            <span>
                              {entry.name} · 第 {accountRows.indexOf(account) + 1} 个账号
                            </span>
                          </div>
                          <Field divided label="账号">
                            <CopyableValue value={account.account} label="账号" />
                          </Field>
                          <Field divided label="密码">
                            <PasswordValue
                              mask={mask}
                              hasPassword={account.hasPassword}
                              getSessionSignal={() => lifetime.current?.signal}
                              onSessionEnded={endSession}
                              request={(signal) =>
                                engine.call(
                                  "safe.accounts.reveal",
                                  { session, entryId: entry.entryId, accountId: account.accountId },
                                  { signal },
                                )
                              }
                              authorizeClear={async (signal) => {
                                // This personal read rechecks the caller and session without returning the current password.
                                const current = await engine.call<PersonalEntry>(
                                  "safe.entries.get",
                                  { session, entryId: entry.entryId },
                                  { signal },
                                );
                                if (!current.accounts.some((item) => item.accountId === account.accountId))
                                  throw new Error("账号已移除");
                              }}
                            />
                          </Field>
                          <Field divided label="手机号">
                            <CopyableValue value={account.phone} label="手机号" />
                          </Field>
                          <Field divided label="邮箱">
                            <CopyableValue value={account.email} label="邮箱" />
                          </Field>
                          <Field divided label="备注">
                            <CopyableValue value={account.note} label="备注" empty="未填写" />
                          </Field>
                        </div>
                      </CurrentDetail>
                    ) : (
                      <EmptyState icon={KeyRound} title="选择一个账号查看详情" />
                    )}
                  </section>
                }
              />
            }
          />
        </div>
      </SecretGate.Provider>
      {catalog && (
        <Fragment key={JSON.stringify([instanceId, generation])}>
          <DialogPresence>
            {(presentation) =>
              managingTags && catalog ? (
                <TagManager
                  registerLeaveGuard={registerLeaveGuard}
                  presentation={presentation}
                  tags={tags}
                  counts={tagCounts}
                  revision={catalog.revision}
                  session={session}
                  getSignal={() => lifetime.current?.signal}
                  reload={reload}
                  onError={handleError}
                  onClose={() => setManagingTags(false)}
                />
              ) : null
            }
          </DialogPresence>
          <DialogPresence afterClose={afterDialogClose}>
            {(presentation) =>
              editor && (
                <EntryEditor
                  key={JSON.stringify([
                    editor.kind,
                    "entry" in editor && editor.entry.entryId,
                    editor.kind === "account" && editor.account.accountId,
                  ])}
                  presentation={presentation}
                  target={editor}
                  registerLeaveGuard={registerLeaveGuard}
                  tags={tags}
                  session={session}
                  getSessionSignal={() => lifetime.current?.signal}
                  reload={reload}
                  onSaved={finishSave}
                  onClose={() => setEditor(null)}
                  onError={handleError}
                />
              )
            }
          </DialogPresence>
          <DialogPresence afterClose={afterDialogClose}>
            {(presentation) =>
              removal ? (
                <ConfirmDialog
                  key={removal.kind}
                  {...presentation}
                  title={removal.kind === "entry" ? "删除整个条目" : "删除账号"}
                  testId="safe-remove-confirmation"
                  error={removeError}
                  loading={removing}
                  danger={!lastAccount}
                  onCancel={() => setRemoval(null)}
                  confirmLabel={
                    lastAccount ? "删除整个条目…" : removal.kind === "entry" ? "确认删除条目" : "确认删除账号"
                  }
                  onConfirm={() =>
                    lastAccount ? confirmRemove({ kind: "entry", entry: removal.entry }) : void remove()
                  }
                >
                  {removal.kind === "entry" ? (
                    <p>
                      「{removal.entry.name}」及其 {removal.entry.accounts.length} 个账号将从保险箱移除。
                    </p>
                  ) : lastAccount ? (
                    <p>
                      「{removal.account.account}」是「{removal.entry.name}
                      」仅剩的账号。你可以继续确认删除整个条目，或取消。
                    </p>
                  ) : (
                    <p>
                      从「{removal.entry.name}」移除账号「{removal.account.account}」。
                    </p>
                  )}
                </ConfirmDialog>
              ) : null
            }
          </DialogPresence>
        </Fragment>
      )}
    </div>
  );
}

function CopyableValue({ value, label, empty = "未设置" }: { value: string; label: string; empty?: string }) {
  return (
    <div className="safe-readable-field">
      <span>{value || empty}</span>
      {value ? (
        <CopyFeedbackButton
          label={`复制${label}`}
          onCopy={async () => (await copyDeferredText(async () => value, host()?.copyText)) === "copied"}
        />
      ) : null}
    </div>
  );
}

function PasswordValue({
  mask,
  hasPassword,
  request,
  authorizeClear,
  getSessionSignal,
  onSessionEnded,
}: {
  mask: number;
  hasPassword: boolean;
  request(signal: AbortSignal): Promise<{ password: string }>;
  authorizeClear(signal: AbortSignal): Promise<void>;
  getSessionSignal(): AbortSignal | undefined;
  onSessionEnded(): void;
}) {
  const [revealed, setRevealed] = useState<{ value: string; mask: number } | null>(null);
  const password = revealed?.mask === mask ? revealed.value : null;
  const [pending, setPending] = useState<"reveal" | "copy" | "clear" | null>(null);
  const [proof, setProof] = useState<ClipboardProof | null>(null);
  useLayoutEffect(() => () => clearClipboardProof(proof), [proof]);
  const [feedback, setFeedback] = useState("");
  const [clearAt, setClearAt] = useState(0);
  const [clipboardSeconds, setClipboardSeconds] = useState(0);
  const active = useRef<AbortController | null>(null);
  const visible = useContext(SecretGate) === "available";
  useEffect(() => {
    if (!visible || !clearAt) return;
    function tick() {
      const remaining = Math.max(0, Math.ceil((clearAt - Date.now()) / 1000));
      setClipboardSeconds(remaining);
      if (!remaining) setClearAt(0);
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [clearAt, visible]);
  useLayoutEffect(
    () => () => {
      const controller = active.current;
      active.current = null;
      controller?.abort();
    },
    [],
  );
  // 这一层不再可见（返回上一层、打开对话框、锁库）：同一次渲染里丢掉明文，转场保留的旧节点也读到这个上下文。
  const previousMask = useRef(mask);
  useLayoutEffect(() => {
    const changed = previousMask.current !== mask;
    previousMask.current = mask;
    if (visible && !changed) return;
    setRevealed(null);
    setFeedback("");
    if (active.current) {
      const controller = active.current;
      active.current = null;
      controller.abort();
      setPending(null);
    }
  }, [visible, mask]);

  async function act(action: "reveal" | "copy" | "clear") {
    if (!visible || active.current) return false;
    if (action === "reveal" && password !== null) {
      setRevealed(null);
      return;
    }
    const sessionSignal = getSessionSignal();
    if (!sessionSignal || sessionSignal.aborted) return false;
    const desktop = host();
    const controller = new AbortController();
    const signal = AbortSignal.any([sessionSignal, controller.signal]);
    active.current = controller;
    setFeedback("");
    setPending(action);
    async function readPassword() {
      const result = await request(signal);
      signal.throwIfAborted();
      return result.password;
    }
    try {
      if (action === "reveal") {
        const value = await readPassword();
        signal.throwIfAborted();
        setRevealed({ value, mask });
        return;
      }
      if (action === "clear") {
        if (!proof) return;
        await authorizeClear(signal);
        signal.throwIfAborted();
        const current = await readClipboardText();
        signal.throwIfAborted();
        if (current.status !== "read") throw new Error("Clipboard unavailable");
        const matches = await matchesCopy(proof, current.text);
        signal.throwIfAborted();
        if (!matches) setFeedback("剪贴板内容已改变，未清空。");
        else {
          if ((await copyText("")) !== "copied") throw new Error("Clipboard write failed");
          signal.throwIfAborted();
          setFeedback("已清空剪贴板。");
        }
        setProof(null);
        return;
      }
      let pendingProof: Promise<ClipboardProof | null> | undefined;
      const result = await copyDeferredText(
        async () => {
          const value = await readPassword();
          signal.throwIfAborted();
          if (!desktop?.copyText) {
            pendingProof = createClipboardProof(value, signal);
            // Abort also runs in finally on a denied write. A late digest still belongs to this operation.
            signal.addEventListener("abort", () => void pendingProof?.then(clearClipboardProof), { once: true });
          }
          return value;
        },
        desktop?.copyText
          ? async (value) => {
              signal.throwIfAborted();
              if (value.length > 100_000) throw new Error("Clipboard limit exceeded");
              await desktop.copyText(value, { clearAfterMs: 30_000 });
            }
          : undefined,
      );
      if (result !== "copied")
        throw new DOMException(
          "Clipboard write failed",
          result === "unavailable" ? "NotSupportedError" : "NotAllowedError",
        );
      signal.throwIfAborted();
      if (!desktop?.copyText) {
        const copied = await pendingProof;
        signal.throwIfAborted();
        setProof(copied ?? null);
        pendingProof = undefined; // The component now owns the proof.
        if (!copied) setFeedback("此浏览器无法核对剪贴板内容，请手动复制其他文本覆盖。");
      } else {
        setClipboardSeconds(30);
        setClearAt(Date.now() + 30_000);
      }
      return true;
    } catch (cause) {
      if (signal.aborted) return false;
      if (sessionEnded(cause)) onSessionEnded();
      else if (action === "reveal") setFeedback("无法显示当前账号的密码，请重试。");
      else if (action === "clear") setFeedback("无法清空剪贴板，请检查权限或手动复制其他文本覆盖。");
      else throw cause;
      return false;
    } finally {
      controller.abort();
      if (active.current === controller) {
        active.current = null;
        setPending(null);
      }
    }
  }

  if (!hasPassword) return <span data-testid="secret-value">未设置</span>;
  return (
    <>
      <div className="safe-secret-value" data-control-toolbar="">
        <code data-testid="secret-value">{visible && password !== null ? password || "未设置" : "••••••••"}</code>
        <Button
          controlSize="compact"
          icon={password === null ? Eye : EyeOff}
          disabled={!visible || pending === "copy" || pending === "clear"}
          loading={pending === "reveal"}
          onClick={() => void act("reveal")}
        >
          {pending === "reveal" ? "正在读取" : password === null ? "显示密码" : "隐藏密码"}
        </Button>
        {visible && (
          <CopyFeedbackButton
            label="复制密码"
            text="复制密码"
            disabled={pending === "reveal" || pending === "clear"}
            onCopy={() => act("copy")}
            successMessage="已复制密码。"
            errorMessage={(cause) => {
              if (cause instanceof DOMException && cause.name === "NotSupportedError")
                return "当前页面无法访问剪贴板。可选择「显示密码」后手动复制。";
              if (cause instanceof DOMException && cause.name === "NotAllowedError")
                return "剪贴板访问被拒绝。可选择「显示密码」后手动复制。";
              return "无法复制密码。可重试，或选择「显示密码」后手动复制。";
            }}
          />
        )}
      </div>
      {visible && !host()?.copyText && (
        <div className="safe-readable-field">
          <span>Web 端请手动清空剪贴板。关闭页面或拒绝授权后，无法保证自动清空。</span>
          <Button
            controlSize="compact"
            disabled={!proof || !!pending}
            loading={pending === "clear"}
            onClick={() => void act("clear")}
          >
            清空剪贴板
          </Button>
        </div>
      )}
      {visible && clearAt && clipboardSeconds > 0 ? (
        <Badge>
          <span className="safe-time" data-testid="safe-clipboard-countdown">
            剪贴板将在 {clipboardSeconds} 秒后自动清除
          </span>
        </Badge>
      ) : null}
      <div role="status">{visible ? feedback : ""}</div>
    </>
  );
}
