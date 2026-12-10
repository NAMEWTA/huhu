import { useWebSelection } from "@huhu/workbench/web-location";
import { EVENT_PAYLOADS } from "@huhu/contracts";
import { DialogPresence, controlMotion, copyDeferredText, Badge, Button, CopyFeedbackButton, Dialog, EmptyState, Field, IconButton, MasterDetailPane, SearchBox, SwipeActionRow, type MasterDetailLayout } from "@huhu/ui";
import { CapabilityError, host, useEngine, useEngineEvents, type EngineClient } from "@huhu/workbench";
import { ChevronRight, Eye, EyeOff, KeyRound, Plus } from "lucide-react";
import { Fragment, createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { z } from "zod";
import type { EntryDetail, EntryIndex, SafeSession, Tag, TagList, UpdateEntryReceipt } from "../engine/personal.js";
import { EntryEditor, type EditTarget, type SaveReceipt } from "./EntryEditor.js";
import { TagBadge, TagManager } from "./SafeTags.js";

export type PersonalEntry = z.output<typeof EntryDetail>;
type Catalog = { revision: number; entries: PersonalEntry[]; tags: Tag[] };
type Selection = { entryId: string; accountId?: string };
type RemoveTarget = Extract<EditTarget, { kind: "entry" | "account" }>;
type TagFilter = string[] | null;
type Pane = "entries" | "accounts" | "detail";
/** 已收起、但转场层仍可能保留的详情不得再显示明文：由工作区在每次渲染里决定，沿上下文穿过转场保留的旧节点。 */
const SecretGate = createContext(false);
/** 已从目录移除的行，仅为收缩动画保留原位置。 */
type Leaving = { kind: "entry"; row: PersonalEntry; index: number } | { kind: "account"; entryId: string; row: PersonalEntry["accounts"][number]; index: number };
const OUTER_BREAKPOINT = 768;
const INNER_BREAKPOINT = 480;
const NEVER_SPLIT = Number.MAX_SAFE_INTEGER;

function matchesTags(entry: PersonalEntry, filter: TagFilter): boolean {
  return filter === null ? entry.tagIds.length === 0 : filter.every((id) => entry.tagIds.includes(id));
}

function sessionEnded(error: unknown): boolean {
  return error instanceof CapabilityError && ["SAFE_LOCKED", "PLUGIN_DISABLED", "ENGINE_CLOSING", "UNAUTHENTICATED", "PERMISSION_DENIED"].includes(error.code);
}

async function readCatalog(engine: EngineClient, session: SafeSession, signal: AbortSignal): Promise<Catalog> {
  // The index exposes IDs and revisions only. Fetch details for the unlocked list
  // and keep them in this workspace's memory for search and account switching.
  for (let attempt = 0; attempt < 3; attempt++) {
    signal.throwIfAborted();
    const [index, directory] = await Promise.all([engine.call<z.output<typeof EntryIndex>>("safe.entries.list", { session }, { signal }), engine.call<z.output<typeof TagList>>("safe.tags.list", { session }, { signal })]);
    if (directory.revision !== index.revision) continue;
    const entries: PersonalEntry[] = [];
    // Leave room for the workbench's other calls to the same engine.
    try {
      for (let start = 0; start < index.entries.length; start += 8) {
        signal.throwIfAborted();
        const batch = index.entries.slice(start, start + 8);
        entries.push(...(await Promise.all(batch.map(({ entryId }) => engine.call<PersonalEntry>("safe.entries.get", { session, entryId }, { signal })))));
      }
    } catch (error) {
      if (error instanceof CapabilityError && error.code === "NOT_FOUND") continue;
      throw error;
    }
    if (entries.every((entry, indexPosition) => entry.revision === index.entries[indexPosition]?.revision)) {
      return { revision: index.revision, entries: entries.reverse(), tags: directory.tags };
    }
  }
  throw new Error("Safe changed while reading");
}

export function PersonalWorkspace({ instanceId, generation, onSessionEnded }: SafeSession & { onSessionEnded(): void }) {
  const engine = useEngine();
  const session = { instanceId, generation };
  const lifetime = useRef<AbortController | null>(null);
  const catalogEpoch = useRef(0);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [query, setQuery] = useState("");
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
  const keepRemoval = useRef<HTMLButtonElement>(null);
  const rows = useRef(new Map<string, HTMLButtonElement>());
  const search = useRef<HTMLDivElement>(null);
  const entryHeading = useRef<HTMLHeadingElement>(null);
  const accountHeading = useRef<HTMLHeadingElement>(null);
  const selectedAccount = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<string | null>(null);
  const focusWithin = useRef<{ target: "entry-heading" | "account-heading" | "account-row"; from: Element | null } | null>(null);

  const pendingDialogFocus = useRef(false);

  /** 锁库或会话结束：同一次提交里丢掉目录、选择和所有对话框，离场层与分栏里不会留下明文。 */
  function clearSensitive() {
    lifetime.current?.abort();
    pendingDialogFocus.current = false;
    focusWithin.current = null;
    setCatalog(null);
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
      if (lock.success && instanceId === lock.data.instanceId && generation <= lock.data.generation) clearSensitive();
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
    setTagFilter((filter) => filter?.filter((id) => available.has(id)) ?? null);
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
    const controller = new AbortController();
    lifetime.current = controller;
    pendingDialogFocus.current = false;
    focusWithin.current = null;
    setCatalog(null);
    setQuery("");
    setTagFilter([]);
    setManagingTags(false);
    setSelection(null);
    setPane("entries");
    setEditor(null);
    setRemoval(null);
    setRemoving(false);
    setRemoveError(null);
    setSaved(false);
    setLoadError(false);
    load(controller.signal);
    return () => {
      controller.abort();
      lifetime.current = null;
    };
  }, [engine, instanceId, generation]);

  const entry = catalog?.entries.find((item) => item.entryId === selection?.entryId && matchesTags(item, tagFilter));
  const account = entry?.accounts.find((item) => item.accountId === selection?.accountId) ?? entry?.accounts[0];
  const view = entry ? pane : "entries";
  const tags = catalog?.tags ?? [];
  const tagsById = new Map(tags.map((tag) => [tag.tagId, tag]));
  const tagCounts = new Map<string, number>();
  for (const item of catalog?.entries ?? []) {
    for (const id of item.tagIds) tagCounts.set(id, (tagCounts.get(id) ?? 0) + 1);
  }

  function restoreSelectionFocus() {
    if (!pendingDialogFocus.current && focusWithin.current && entry) {
      const { target, from } = focusWithin.current;
      focusWithin.current = null;
      const element = target === "entry-heading" ? entryHeading.current : target === "account-heading" ? accountHeading.current : selectedAccount.current;
      if (element) {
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

  useLayoutEffect(restoreSelectionFocus, [selection, entry, view]);

  function afterDialogClose() {
    if (!pendingDialogFocus.current) return;
    pendingDialogFocus.current = false;
    if (focusWithin.current) focusWithin.current.from = document.activeElement;
    restoreSelectionFocus();
  }

  const term = query.trim().toLowerCase();
  const matches = (value: string) => value.toLowerCase().includes(term);
  const entryRows = catalog?.entries ?? [];
  const shownEntries = leaving?.kind === "entry" ? entryRows.toSpliced(leaving.index, 0, leaving.row) : entryRows;
  const list = shownEntries.flatMap((item) => {
    if (!matchesTags(item, tagFilter)) return [];
    const hitIndex = term ? item.accounts.findIndex((candidate) => [candidate.account, candidate.phone, candidate.email, candidate.note].some(matches)) : -1;
    const hit = item.accounts[hitIndex];
    const tagMatches = item.tagIds.some((id) => matches(tagsById.get(id)?.name ?? ""));
    return matches(item.name) || matches(item.url) || tagMatches || hit ? [{ item, hit, hitIndex }] : [];
  });
  const accountRows = entry?.accounts ?? [];
  const shownAccounts = leaving?.kind === "account" && leaving.entryId === entry?.entryId ? accountRows.toSpliced(leaving.index, 0, leaving.row) : accountRows;

  function filterTags(filter: TagFilter) {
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
    focusWithin.current = { target: nextPane === "accounts" ? "entry-heading" : "account-heading", from: document.activeElement };
    setSelection(next);
    setPane(nextPane);
  }

  useWebSelection(
    "safe",
    pane === "entries" || !selection ? "all" : ["all", selection.entryId, ...(pane === "detail" && selection.accountId ? [selection.accountId] : [])].join("/"),
    (path) => {
      const [section, entryId, accountId] = (path ?? "").split("/");
      const item = catalog?.entries.find((row) => row.entryId === entryId);
      if (section === "all" && item) {
        setQuery("");
        setTagFilter([]);
        if (accountId && item.accounts.some((row) => row.accountId === accountId)) select({ entryId: item.entryId, accountId }, "detail");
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
    load(signal);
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
        await engine.call("safe.entries.delete", { ...input, confirmedAccountCount: target.accounts.length }, { write: true, signal });
        signal.throwIfAborted();
        catalogEpoch.current++;
        setCatalog((current) => current && { ...current, entries: current.entries.filter(({ entryId }) => entryId !== target.entryId) });
        setSelection(null);
        setPane("entries");
        setLeaving({ kind: "entry", row: target, index: entryRows.findIndex(({ entryId }) => entryId === target.entryId) });
      } else {
        const { account: removed } = removal;
        const receipt = await engine.call<z.output<typeof UpdateEntryReceipt>>("safe.accounts.delete", { ...input, accountId: removed.accountId }, { write: true, signal });
        signal.throwIfAborted();
        catalogEpoch.current++;
        setCatalog(
          (current) =>
            current && {
              ...current,
              entries: current.entries.map((item) =>
                item.entryId === target.entryId ? { ...item, revision: Math.max(item.revision, receipt.revision), accounts: item.accounts.filter(({ accountId }) => accountId !== removed.accountId) } : item,
              ),
            },
        );
        pendingDialogFocus.current = true;
        select({ entryId: target.entryId }, "accounts");
        setLeaving({ kind: "account", entryId: target.entryId, row: removed, index: target.accounts.findIndex(({ accountId }) => accountId === removed.accountId) });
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
    if (leaving?.kind === "entry" && document.activeElement === document.body) search.current?.querySelector("input")?.focus();
    setLeaving(null);
    if (signal && !signal.aborted) load(signal);
  }

  function backToEntries() {
    if (entry) returnTo.current = entry.entryId;
    setPane("entries");
  }

  function backToAccounts() {
    focusWithin.current = { target: "account-row", from: document.activeElement };
    setPane("accounts");
  }

  const lastAccount = removal?.kind === "account" && removal.entry.accounts.length === 1;
  // 分栏时三列都在屏幕上；单栏时只有当前层可见。已收起的层不再显示明文，转场留下的旧节点同样如此。
  const outerVisible = outerLayout === "split" || view !== "entries";
  const innerVisible = innerLayout === "split" || view === "detail";
  const secretsVisible = outerVisible && innerVisible && editor === null && !managingTags && removal === null;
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
      <div className="safe-workspace-actions">
        <Button disabled={!catalog} onClick={() => setManagingTags(true)}>
          标签管理
        </Button>
        <div role="status">{saved ? "已保存到保险箱" : null}</div>
      </div>
      <SecretGate.Provider value={secretsVisible}>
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
              <section className="hu-panel-frame" aria-label="个人条目">
                <div className="shell-card-head">
                  <h2>
                    个人条目 <Badge>{catalog?.entries.length ?? 0}</Badge>
                  </h2>
                  <IconButton icon={Plus} label="新建条目" disabled={!catalog} data-testid="safe-new" onClick={() => catalog && openEditor({ kind: "create", revision: catalog.revision })} />
                </div>
                <div ref={search} className="hu-system-pane-search" data-control-toolbar="">
                  <SearchBox value={query} onChange={setQuery} placeholder="搜索名称、账号、标签或备注…" />
                </div>
                {catalog ? (
                  <div className="safe-tag-strip safe-tag-filters" role="group" aria-label="筛选标签">
                    <Button aria-pressed={tagFilter?.length === 0} onClick={() => filterTags([])}>
                      全部
                    </Button>
                    <Button aria-pressed={tagFilter === null} onClick={() => filterTags(tagFilter === null ? [] : null)}>
                      无标签
                    </Button>
                    {tags.map((tag) => (
                      <Button
                        key={tag.tagId}
                        aria-pressed={tagFilter?.includes(tag.tagId) ?? false}
                        onClick={() => filterTags(tagFilter?.includes(tag.tagId) ? tagFilter.filter((id) => id !== tag.tagId) : [...(tagFilter ?? []), tag.tagId])}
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
                    className="safe-swipe-row"
                    label={item.name}
                    testId="safe-entry-row"
                    collapsing={leaving?.kind === "entry" && leaving.row.entryId === item.entryId}
                    onCollapsed={finishLeaving}
                    onDelete={() => confirmRemove({ kind: "entry", entry: item })}
                  >
                    <Button
                      variant="ghost"
                      ref={(node) => {
                        if (node) rows.current.set(item.entryId, node);
                        else rows.current.delete(item.entryId);
                      }}
                      type="button"
                      className={`safe-secret-row ${item.entryId === entry?.entryId ? "active" : ""}`}
                      aria-current={item.entryId === entry?.entryId || undefined}
                      data-testid="safe-item"
                      onClick={() => {
                        const accountId = hit?.accountId ?? (selection?.entryId === item.entryId ? selection.accountId : undefined);
                        select({ entryId: item.entryId, ...(accountId ? { accountId } : {}) }, hit ? "detail" : "accounts");
                      }}
                    >
                      <KeyRound size={18} aria-hidden />
                      <span className="hu-flex-fill">
                        <strong>{item.name}</strong>
                        <small>
                          {item.url || "未填网址"} · {item.accounts.length} 个账号
                        </small>
                        {item.tagIds.length ? <span className="safe-tag-strip safe-row-tags">{renderTags(item)}</span> : null}
                        {hit ? (
                          <small>
                            命中账号 · {hitIndex + 1}. {hit.account}
                          </small>
                        ) : null}
                      </span>
                      <ChevronRight size={14} aria-hidden />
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
                          <h2 ref={entryHeading} tabIndex={-1} data-detail-focus="">
                            {entry.name}
                          </h2>
                          <div className="safe-panel-actions">
                            <Button onClick={() => openEditor({ kind: "entry", entry })}>编辑条目</Button>
                            <Button variant="ghost" onClick={() => confirmRemove({ kind: "entry", entry })}>
                              删除条目
                            </Button>
                          </div>
                        </div>
                        {!entriesVisible && view === "accounts" && catalogError}
                        <div className="hu-stack safe-detail-body">
                          <CopyableValue value={entry.url} label="网址" empty="未填网址" />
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
                                  className="safe-swipe-row"
                                  label={item.account}
                                  testId="safe-account-swipe-row"
                                  collapsing={leaving?.kind === "account" && leaving.row.accountId === item.accountId}
                                  onCollapsed={finishLeaving}
                                  onDelete={() => confirmRemove({ kind: "account", entry, account: item })}
                                >
                                  <Button
                                    variant="ghost"
                                    type="button"
                                    className="safe-account-row"
                                    {...(item.accountId === account?.accountId ? { ref: selectedAccount } : {})}
                                    aria-pressed={item.accountId === account?.accountId}
                                    data-testid="safe-account-row"
                                    data-account-id={item.accountId}
                                    onClick={() => select({ entryId: entry.entryId, accountId: item.accountId }, "detail")}
                                  >
                                    <strong>
                                      {index + 1}. {item.account}
                                    </strong>
                                    <small>{item.hasPassword ? "密码 · ••••••••" : "未设置密码"}</small>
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
                  <section className="hu-panel-frame hu-safe-detail" aria-label="账号详情" data-testid="safe-account-detail">
                    {entry && account ? (
                      <>
                        <div className="shell-card-head">
                          <h2 ref={accountHeading} tabIndex={-1} data-detail-focus="">
                            {account.account}
                          </h2>
                          <div className="safe-panel-actions">
                            <Button onClick={() => openEditor({ kind: "account", entry, account })}>编辑账号</Button>
                            <Button variant="ghost" onClick={() => confirmRemove({ kind: "account", entry, account })}>
                              删除账号
                            </Button>
                          </div>
                        </div>
                        {!entriesVisible && view === "detail" && catalogError}
                        <div className="hu-stack safe-detail-body">
                          <Field label="账号">
                            <CopyableValue value={account.account} label="账号" />
                          </Field>
                          <Field label="密码">
                            <PasswordValue
                              key={`${entry.entryId}:${account.accountId}`}
                              hasPassword={account.hasPassword}
                              getSessionSignal={() => lifetime.current?.signal}
                              onSessionEnded={endSession}
                              request={(signal) => engine.call("safe.accounts.reveal", { session, entryId: entry.entryId, accountId: account.accountId }, { signal })}
                            />
                          </Field>
                          <Field label="手机号">
                            <CopyableValue value={account.phone} label="手机号" />
                          </Field>
                          <Field label="邮箱">
                            <CopyableValue value={account.email} label="邮箱" />
                          </Field>
                          <Field label="备注">
                            <div className="safe-read-value">{account.note || "未填写"}</div>
                          </Field>
                        </div>
                      </>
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
                  key={JSON.stringify([editor.kind, "entry" in editor && editor.entry.entryId, editor.kind === "account" && editor.account.accountId])}
                  presentation={presentation}
                  target={editor}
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
                <Dialog
                  key={removal.kind}
                  {...presentation}
                  title={removal.kind === "entry" ? "删除整个条目" : "删除账号"}
                  testId="safe-remove-confirmation"
                  error={removeError}
                  busy={removing}
                  initialFocusRef={keepRemoval}
                  onClose={() => {
                    if (!removing) setRemoval(null);
                  }}
                  actions={
                    <>
                      <Button ref={keepRemoval} disabled={removing} onClick={() => setRemoval(null)}>
                        取消
                      </Button>
                      {lastAccount ? (
                        <Button onClick={() => confirmRemove({ kind: "entry", entry: removal.entry })}>删除整个条目…</Button>
                      ) : (
                        <Button variant="danger" loading={removing} onClick={() => void remove()}>
                          {removal.kind === "entry" ? "确认删除条目" : "确认删除账号"}
                        </Button>
                      )}
                    </>
                  }
                >
                  {removal.kind === "entry" ? (
                    <p>
                      「{removal.entry.name}」及其 {removal.entry.accounts.length} 个账号将从保险箱移除。
                    </p>
                  ) : lastAccount ? (
                    <p>
                      「{removal.account.account}」是「{removal.entry.name}」仅剩的账号。你可以继续确认删除整个条目，或取消。
                    </p>
                  ) : (
                    <p>
                      从「{removal.entry.name}」移除账号「{removal.account.account}」。
                    </p>
                  )}
                </Dialog>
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
    <div className="safe-read-value safe-readable-field">
      <span>{value || empty}</span>
      {value ? <CopyFeedbackButton label={`复制${label}`} onCopy={async () => (await copyDeferredText(async () => value, host()?.copyText)) === "copied"} /> : null}
    </div>
  );
}

function PasswordValue({ hasPassword, request, getSessionSignal, onSessionEnded }: { hasPassword: boolean; request(signal: AbortSignal): Promise<{ password: string }>; getSessionSignal(): AbortSignal | undefined; onSessionEnded(): void }) {
  const [password, setPassword] = useState<string | null>(null);
  const [pending, setPending] = useState<"reveal" | "copy" | null>(null);
  const [feedback, setFeedback] = useState("");
  const [clearAt, setClearAt] = useState(0);
  const [clipboardSeconds, setClipboardSeconds] = useState(0);
  const active = useRef<AbortController | null>(null);
  const visible = useContext(SecretGate);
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
  if (!visible && password !== null) setPassword(null);
  useLayoutEffect(() => {
    if (!visible && active.current) {
      const controller = active.current;
      active.current = null;
      controller.abort();
      setPending(null);
    }
  }, [visible]);

  async function act(action: "reveal" | "copy") {
    if (!visible || active.current) return false;
    if (action === "reveal" && password !== null) {
      setPassword(null);
      return;
    }
    const sessionSignal = getSessionSignal();
    if (!sessionSignal || sessionSignal.aborted) return false;
    const desktop = action === "copy" ? host() : undefined;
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
        setPassword(value);
        return;
      }
      const result = await copyDeferredText(readPassword, desktop?.copyText ? (value) => desktop.copyText(value, { clearAfterMs: 30_000 }) : undefined);
      if (result !== "copied") throw new DOMException("Clipboard write failed", result === "unavailable" ? "NotSupportedError" : "NotAllowedError");
      if (desktop?.copyText && !signal.aborted) {
        setClipboardSeconds(30);
        setClearAt(Date.now() + 30_000);
      }
      return !signal.aborted;
    } catch (cause) {
      if (signal.aborted) return false;
      if (sessionEnded(cause)) onSessionEnded();
      else if (action === "reveal") setFeedback("无法显示当前账号的密码，请重试。");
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

  return (
    <>
      <div className="hu-secret-value" data-control-toolbar="">
        <code data-testid="secret-value">{hasPassword ? (password === null ? "••••••••" : password || "未设置") : "未设置"}</code>
        <Button controlSize="compact" icon={password === null ? Eye : EyeOff} disabled={!hasPassword || pending === "copy"} loading={pending === "reveal"} onClick={() => void act("reveal")}>
          {pending === "reveal" ? "正在读取" : password === null ? "显示密码" : "隐藏密码"}
        </Button>
        {visible && (
          <CopyFeedbackButton
            label="复制密码"
            text="复制密码"
            disabled={!hasPassword || pending === "reveal"}
            onCopy={() => act("copy")}
            successMessage="已复制密码。"
            errorMessage={(cause) => {
              if (cause instanceof DOMException && cause.name === "NotSupportedError") return "当前页面无法访问剪贴板。可选择「显示密码」后手动复制。";
              if (cause instanceof DOMException && cause.name === "NotAllowedError") return "剪贴板访问被拒绝。可选择「显示密码」后手动复制。";
              return "无法复制密码。可重试，或选择「显示密码」后手动复制。";
            }}
          />
        )}
      </div>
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
