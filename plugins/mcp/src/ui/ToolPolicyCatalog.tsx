import type { CapabilityCatalogEntry, McpCatalogView, McpSourcesView, ToolAccessSnapshot } from "@huhu/contracts";
import {
  ActionMenu,
  Badge,
  Banner,
  Button,
  ChoiceSwitch,
  Dialog,
  EmptyState,
  SearchBox,
  useCrossfadePaneActive,
} from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { Activity, ChevronDown, Filter as FilterIcon, X } from "lucide-react";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CapabilityError, catalogReturn, useEngine, useQueryClient, tGateway as g } from "@huhu/workbench";
import {
  canChangeTool,
  toolStatus,
  type McpAvailability,
  matchTools,
  previewToolChanges,
  saveToolPlan,
  toolDirectory,
  type ToolChange,
  type ToolPlan,
  type ToolRow,
} from "./tool-directory.js";

export type BuiltinToolCatalog = {
  entries: CapabilityCatalogEntry[] | undefined;
  catalogFailed: boolean;
  policy: ToolAccessSnapshot | undefined;
  restriction: string | undefined;
  onInspect(plugin: string, capability: string): void;
  initialPublicQuery?: string;
  onPublicFilter?(capability: string | null): void;
};

type Choice = { id: string; label: string };
type Selection = { title: string; plans: ToolPlan[]; applied: number; reverse?: Undo; undo?: true };
type Undo = { changes: ToolChange[]; builtin?: number; external?: number };
type Failure = { message: string; refresh: boolean };
const states = [
  { id: "open", label: "已开放" },
  { id: "closed", label: "已关闭" },
];
const gatewayQueries = new Set(["gateway.get", "capabilities.list", "mcp.catalog.list", "mcp.sources.list"]);
function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function Filter({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Choice[];
  value: readonly string[];
  onChange(value: string[]): void;
}) {
  const [draft, setDraft] = useState<string[] | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setDraft(null);
  return (
    <>
      <Button ref={trigger} icon={FilterIcon} disabled={!options.length} onClick={() => setDraft([...value])}>
        {label}
        <ChevronDown size={13} aria-hidden />
      </Button>
      <Dialog
        open={draft !== null}
        title={`按${label}筛选`}
        dismissOnBackdrop
        onClose={close}
        returnFocusRef={trigger}
        actions={
          <>
            <Button onClick={close}>取消</Button>
            <Button
              variant="primary"
              onClick={() => {
                if (draft) onChange(draft);
                close();
              }}
            >
              应用
            </Button>
          </>
        }
      >
        <fieldset className="hu-tool-filter-options">
          <legend>{label}</legend>
          {options.map(({ id, label }) => (
            <label className="hu-tool-filter-choice" key={id}>
              <input
                type="checkbox"
                checked={draft?.includes(id) ?? false}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setDraft(
                    (current) => current && (checked ? [...current, id] : current.filter((entry) => entry !== id)),
                  );
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
      </Dialog>
    </>
  );
}

export function ToolPolicyCatalog({
  entries,
  catalogFailed,
  policy,
  restriction,
  external,
  sources,
  service,
  onInspect,
  initialPublicQuery,
  onPublicFilter,
  sourceFilter,
  onSourceFilter,
  externalFailed,
  externalWritable,
}: BuiltinToolCatalog & {
  external: McpCatalogView | undefined;
  sources: McpSourcesView["sources"];
  service: McpAvailability;
  sourceFilter: string[];
  onSourceFilter(value: string[]): void;
  externalFailed: boolean;
  externalWritable: boolean;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const active = useCrossfadePaneActive();
  const [query, setQuery] = useState(() => catalogReturn.get(engine) ?? initialPublicQuery ?? "");
  useLayoutEffect(() => {
    const builtin = entries?.find(
      (entry) => entry.name === query && entry.exposable && entry.availability === "active",
    );
    onPublicFilter?.(builtin?.name ?? null);
    return () => onPublicFilter?.(null);
  }, [entries, query, onPublicFilter]);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const detailTrigger = useRef<HTMLButtonElement>(null);
  const [restoreFocus, setRestoreFocus] = useState<string>();
  useLayoutEffect(() => {
    // 快速返回时目录可能仍在离场层中。等它恢复交互后再消费返回目标。
    if (!active) return;
    const capability = catalogReturn.get(engine);
    if (!capability) return;
    catalogReturn.delete(engine);
    setQuery(capability);
    setRestoreFocus(capability);
  }, [active, engine]);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [draft, setDraft] = useState<Selection | null>(null);
  const [working, setWorking] = useState(false);
  const operation = useRef(false);
  const [optimistic, setOptimistic] = useState<ToolChange | null>(null);
  const [error, setError] = useState<Failure | null>(null);
  const [notice, setNotice] = useState("");
  const [undo, setUndo] = useState<Undo | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const directory = useMemo(() => toolDirectory(entries ?? [], external, sources), [entries, external, sources]);
  const visibleSources = sourceFilter.filter((id) => directory.sources.some((source) => source.id === id));
  const list = matchTools(directory.rows, query, visibleSources, statusFilter);
  const editable = (row: ToolRow) =>
    row.kind === "builtin"
      ? policy?.state === "ready" && !restriction && !catalogFailed
      : !!external && externalWritable && !externalFailed;
  const selectable = (row: ToolRow) =>
    editable(row) && (canChangeTool(row, true, false) || canChangeTool(row, false, false));
  const matching = list.filter(selectable);
  const picked = directory.rows.filter((row) => selection.has(row.key) && selectable(row));
  const matchedCount = matching.filter((row) => selection.has(row.key)).length;
  const allMatching = matching.length > 0 && matchedCount === matching.length;
  const revision = policy?.state === "ready" ? policy.revision : undefined;
  const gatewayRefresh = () =>
    qc.invalidateQueries({
      predicate: ({ queryKey }) => queryKey[0] === engine.vaultId && gatewayQueries.has(String(queryKey[1])),
    });

  function changesFor(rows: ToolRow[], selected: boolean) {
    return rows
      .filter((row) => row.selected !== selected && editable(row) && canChangeTool(row, selected, true))
      .map((row) => ({ row, selected }));
  }
  const openPicked = changesFor(picked, true);
  const closePicked = changesFor(picked, false);

  function toggleSelection(keys: string[], checked: boolean) {
    setSelection((previous) => {
      const next = new Set(previous);
      for (const key of keys) {
        if (checked) next.add(key);
        else next.delete(key);
      }
      return next;
    });
  }

  function begin() {
    if (operation.current) return false;
    operation.current = true;
    setWorking(true);
    setError(null);
    return true;
  }

  function finish() {
    operation.current = false;
    setWorking(false);
  }

  async function toggle(row: ToolRow, selected: boolean, trigger: HTMLButtonElement) {
    if (!editable(row) || !canChangeTool(row, selected, false) || !begin()) return;
    const change = { row, selected };
    const restoreFocus = trigger.ownerDocument.activeElement === trigger;
    setNotice("");
    setOptimistic(change);
    try {
      const [plan] = await previewToolChanges(engine, [change], {
        ...(revision === undefined ? {} : { builtin: revision }),
        ...(external && { external }),
      });
      if (!plan) return;
      await saveToolPlan(engine, plan);
      setUndo(null);
      await gatewayRefresh();
      setNotice(`${selected ? "已开放" : "已关闭"} ${row.name}。`);
    } catch (failure) {
      setOptimistic(null);
      const rejected =
        failure instanceof CapabilityError && failure.code !== "INTERNAL" && failure.code !== "UNAUTHENTICATED";
      const detail =
        failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT"
          ? "策略或目录已变化，请核对当前状态后重试。"
          : message(failure);
      setError({ message: `${row.name} ${rejected ? "保存失败" : "保存未确认"}。${detail}`, refresh: false });
      await gatewayRefresh();
    } finally {
      setOptimistic(null);
      finish();
      if (restoreFocus)
        requestAnimationFrame(() => {
          if (trigger.ownerDocument.activeElement === trigger.ownerDocument.body) {
            (trigger.isConnected && !trigger.disabled ? trigger : moreTrigger.current)?.focus();
          }
        });
    }
  }

  async function openPreview(
    title: string,
    changes: ToolChange[],
    trigger: HTMLButtonElement | null,
    undoRequest?: Undo,
  ) {
    if (!changes.length || !begin()) return;
    previewTrigger.current = trigger;
    if (!undoRequest) setNotice("");
    try {
      const expected = undoRequest ? undoRequest.builtin : revision;
      const remote = undoRequest?.external;
      if (remote !== undefined && external?.policyRevision !== remote)
        throw new Error("外部发布策略已变化，请查看当前目录。");
      const plans = await previewToolChanges(engine, changes, {
        ...(expected === undefined ? {} : { builtin: expected }),
        ...(external && { external }),
      });
      setDraft({ title, plans, applied: 0, ...(undoRequest && { undo: true as const }) });
    } catch (failure) {
      setError({ message: message(failure), refresh: false });
      await gatewayRefresh();
    } finally {
      finish();
    }
  }

  async function refreshPreview() {
    if (!draft || draft.undo || !begin()) return;
    try {
      const remaining = draft.plans.flatMap((plan) => plan.changes);
      const currentExternal = draft.plans.some((plan) => plan.kind === "external")
        ? await engine.call<McpCatalogView>("mcp.catalog.list")
        : undefined;
      setDraft({
        ...draft,
        plans: await previewToolChanges(engine, remaining, { ...(currentExternal && { external: currentExternal }) }),
      });
    } catch (failure) {
      setError({ message: message(failure), refresh: true });
    } finally {
      finish();
    }
  }

  async function save() {
    if (!draft || error?.refresh || !begin()) return;
    const plans = [...draft.plans];
    let applied = draft.applied;
    const reverse: Undo = { ...draft.reverse, changes: [...(draft.reverse?.changes ?? [])] };
    try {
      for (const plan of draft.plans) {
        const saved = await saveToolPlan(engine, plan);
        applied += plan.targets.length;
        plans.shift();
        if (plan.kind === "builtin") reverse.builtin = saved.revision;
        else reverse.external = saved.revision;
        for (const [index, target] of plan.targets.entries()) {
          if (target.before === target.after) continue;
          const change =
            plan.kind === "builtin" ? plan.changes.find(({ row }) => row.name === target.name) : plan.changes[index];
          if (change) reverse.changes.push({ row: { ...change.row, selected: target.after }, selected: target.before });
        }
      }
      setDraft(null);
      setSelection(new Set());
      setUndo(
        !draft.undo &&
          reverse.changes.length &&
          reverse.changes.every(({ row, selected }) => canChangeTool(row, selected, true))
          ? reverse
          : null,
      );
      setNotice(`已保存 ${applied} 项工具选择。`);
      requestAnimationFrame(() => {
        const next = moreTrigger.current;
        if (next?.ownerDocument.activeElement === next?.ownerDocument.body) next?.focus();
      });
    } catch (failure) {
      setDraft({ ...draft, plans, applied, reverse });
      setUndo(null);
      const conflict = failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT";
      const uncertain =
        !(failure instanceof CapabilityError) || failure.code === "INTERNAL" || failure.code === "UNAUTHENTICATED";
      const details = conflict
        ? "策略或工具目录已变化。请刷新预览后核对剩余目标。"
        : uncertain
          ? "未收到保存确认。可用原请求核对结果。"
          : message(failure);
      setError({ message: `${applied ? `已保存 ${applied} 项工具选择。 ` : ""}${details}`, refresh: !uncertain });
    } finally {
      await gatewayRefresh();
      finish();
    }
  }

  function closePreview() {
    if (operation.current) return;
    if (draft?.applied) setNotice(`已保存 ${draft.applied} 项工具选择。`);
    setDraft(null);
    setError(null);
  }

  const batchPolicies = [
    {
      id: "enable-all-read",
      label: "启用全部只读",
      changes: changesFor(
        directory.rows.filter((row) => row.kind === "builtin" && row.capability.scope === "read"),
        true,
      ),
    },
    {
      id: "keep-standard-read",
      label: "仅保留常规只读",
      changes: [
        ...changesFor(
          directory.rows.filter(
            (row) => row.kind === "builtin" && row.capability.scope === "read" && row.capability.risk !== "high",
          ),
          true,
        ),
        ...changesFor(
          directory.rows.filter(
            (row) => row.kind !== "builtin" || row.capability.scope !== "read" || row.capability.risk === "high",
          ),
          false,
        ),
      ],
    },
    { id: "enable-filtered", label: "开启筛选结果", changes: changesFor(list, true) },
    { id: "disable-filtered", label: "关闭筛选结果", changes: changesFor(list, false) },
    { id: "enable-directory", label: "开启全目录", changes: changesFor(directory.rows, true) },
    { id: "disable-directory", label: "关闭全目录", changes: changesFor(directory.rows, false) },
    ...directory.sources.flatMap((source) => {
      const rows = directory.rows.filter((row) => row.source.id === source.id);
      const name = source.kind === "builtin" ? "插件" : "来源";
      return [
        { id: `enable:${source.id}`, label: `开启${name}全部 · ${source.label}`, changes: changesFor(rows, true) },
        { id: `disable:${source.id}`, label: `关闭${name}全部 · ${source.label}`, changes: changesFor(rows, false) },
      ];
    }),
  ];
  const targets = draft?.plans.flatMap((plan) => plan.targets) ?? [];
  const hasFilter = !!query.trim() || !!visibleSources.length || !!statusFilter.length;
  const selectedFilters = [
    ...directory.sources
      .filter(({ id }) => visibleSources.includes(id))
      .map((item) => ({ ...item, clear: () => onSourceFilter(visibleSources.filter((id) => id !== item.id)) })),
    ...states
      .filter(({ id }) => statusFilter.includes(id))
      .map((item) => ({ ...item, clear: () => setStatusFilter(statusFilter.filter((id) => id !== item.id)) })),
  ];
  const sshHosts = policy?.state === "ready" ? (policy.resources?.["ssh.hosts"] ?? []).length : undefined;
  const detail = directory.rows.find((row) => row.key === detailKey);
  const status = (row: ToolRow) =>
    row.kind === "builtin" && (catalogFailed || policy?.state !== "ready")
      ? "授权待核实"
      : row.kind === "external" && externalFailed
        ? "来源状态未知"
        : toolStatus(row, service, sshHosts);
  const incomplete = catalogFailed || externalFailed || !external || !entries;
  const count = list.filter((row) => status(row) === "可调用").length;
  const loadingCatalog = !entries && !catalogFailed && !external && !externalFailed;

  return (
    <>
      <section className="hu-tool-directory hu-panel-frame" aria-label="工具开放策略" data-testid="mcp-tools">
        <header>
          <h2>能力目录</h2>
          <p role="status" className="hu-hint-text">
            当前资料库 · {incomplete ? "已读取部分" : "全目录"} {directory.rows.length} 项 · 匹配 {list.length} 项 ·{" "}
            {service === "unknown" ? "可调用数待核实" : `匹配中可调用 ${count} 项`}
          </p>
        </header>
        {restriction && <Banner>{restriction}</Banner>}
        {policy?.state === "error" && <Banner tone="danger">{policy.message}，外部调用已暂停。</Banner>}
        {(catalogFailed || externalFailed) && (
          <Banner tone="danger" action={<Button onClick={() => void gatewayRefresh()}>重试</Button>}>
            {catalogFailed && externalFailed
              ? "无法读取能力目录。"
              : catalogFailed
                ? "无法读取内置工具目录。"
                : "无法读取外部 MCP 目录。"}
          </Banner>
        )}
        <search className="hu-tool-toolbar" aria-label="筛选能力目录">
          <SearchBox
            inputRef={search}
            value={query}
            onChange={setQuery}
            label={g.filter}
            placeholder="搜索能力名称或说明…"
          />
          <Filter label="来源" options={directory.sources} value={visibleSources} onChange={onSourceFilter} />
          <Filter label="状态" options={states} value={statusFilter} onChange={setStatusFilter} />
          {selectedFilters.map((item) => (
            <Button
              key={item.id}
              layout="chip"
              active
              variant="ghost"
              aria-label={`移除筛选 ${item.label}`}
              onClick={item.clear}
            >
              {item.label}
              <X size={12} aria-hidden />
            </Button>
          ))}
          <span className="hu-tool-count">
            已选择开放 {directory.rows.filter((row) => row.selected).length} / {directory.rows.length}
          </span>
          <Button
            ref={moreTrigger}
            icon={ChevronDown}
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            aria-controls={moreOpen ? moreId : undefined}
            onClick={() => setMoreOpen(!moreOpen)}
          >
            更多
          </Button>
          <ActionMenu
            id={moreId}
            label="批量策略"
            anchor={moreTrigger.current}
            open={moreOpen}
            align="end"
            onOpenChange={setMoreOpen}
            items={[
              ...batchPolicies.map(({ id, label, changes }) => ({
                id,
                label,
                disabled: working || changes.length === 0,
                run: () => void openPreview(label, changes, moreTrigger.current),
              })),
              { id: "refresh", label: "刷新来源目录", run: () => void gatewayRefresh() },
            ]}
          />
        </search>
        {picked.length > 0 ? (
          <div className="hu-data-table-bulk" role="group" aria-label="批量操作">
            <span role="status">选中 {picked.length} 项</span>
            <Button
              disabled={working || !openPicked.length}
              onClick={(event) => void openPreview("开放所选", openPicked, event.currentTarget)}
            >
              开放所选
            </Button>
            <Button
              disabled={working || !closePicked.length}
              onClick={(event) => void openPreview("关闭所选", closePicked, event.currentTarget)}
            >
              关闭所选
            </Button>
            <Button variant="ghost" disabled={working} onClick={() => setSelection(new Set())}>
              取消选择
            </Button>
          </div>
        ) : null}
        {notice && (
          <Banner
            tone="blue"
            action={
              undo && (
                <Button
                  disabled={working}
                  onClick={(event) => void openPreview("撤销批量操作", undo.changes, event.currentTarget, undo)}
                >
                  撤销
                </Button>
              )
            }
          >
            {notice}
          </Banner>
        )}
        {error && !draft && <Banner tone="danger">{error.message}</Banner>}
        <DataTable
          virtualizeAfter={149}
          label="MCP 能力目录"
          rows={list}
          rowKey={(row) => row.key}
          rowTestId="cap-row"
          rowAttrs={(row) => ({ "data-cap": row.name, "data-tool-source": row.source.id })}
          loading={loadingCatalog}
          density="standard"
          empty={
            <EmptyState
              icon={Activity}
              title={hasFilter ? "没有匹配的能力" : incomplete ? "目录尚未完整读取" : "来源尚无已发现的能力"}
              action={
                hasFilter && (
                  <Button
                    onClick={() => {
                      setQuery("");
                      onSourceFilter([]);
                      setStatusFilter([]);
                      search.current?.focus();
                    }}
                  >
                    清除筛选
                  </Button>
                )
              }
            />
          }
          columns={[
            {
              id: "select",
              header: "选择",
              headerContent: (
                <input
                  type="checkbox"
                  aria-label="选择全部匹配项"
                  title="选择全部匹配项"
                  ref={(input) => {
                    if (input) input.indeterminate = matchedCount > 0 && !allMatching;
                  }}
                  disabled={working || !matching.length}
                  checked={allMatching}
                  onChange={(event) =>
                    toggleSelection(
                      matching.map(({ key }) => key),
                      event.currentTarget.checked,
                    )
                  }
                />
              ),
              width: 42,
              compact: true,
              cell: (row) =>
                selectable(row) ? (
                  <input
                    type="checkbox"
                    aria-label={`选择 ${row.name}`}
                    disabled={working}
                    checked={selection.has(row.key)}
                    onChange={(event) => toggleSelection([row.key], event.currentTarget.checked)}
                  />
                ) : null,
            },
            {
              id: "name",
              header: "能力名称",
              width: 210,
              cell: (row) => (
                <Button
                  variant="ghost"
                  aria-label={`查看能力 ${row.name}`}
                  onClick={(event) => {
                    detailTrigger.current = event.currentTarget;
                    setDetailKey(row.key);
                  }}
                  ref={(button) => {
                    if (button && active && row.kind === "builtin" && row.name === restoreFocus) {
                      button.focus();
                      setRestoreFocus(undefined);
                    }
                  }}
                >
                  <code className="hu-tool-code" title={row.title}>
                    {row.name}
                  </code>
                </Button>
              ),
            },
            {
              id: "source",
              header: "来源",
              width: 135,
              cell: (row) => (
                <Badge tone={row.source.kind === "external" ? "blue" : "neutral"}>{row.source.label}</Badge>
              ),
            },
            {
              id: "description",
              header: "说明",
              cell: (row) => (
                <div className="hu-tool-description">
                  {row.description && <span title={row.description}>{row.description}</span>}
                  {row.kind === "builtin" && row.capability.individualExposure && (
                    <Badge tone="warning">逐项开放</Badge>
                  )}
                  {row.kind === "builtin" && row.capability.plugin === "ssh" && row.selected && sshHosts === 0 && (
                    <Badge tone="warning">无授权主机</Badge>
                  )}
                </div>
              ),
            },
            {
              id: "expose",
              header: "开放",
              width: 150,
              compact: true,
              cell: (row) => {
                if (row.kind === "builtin" && !row.capability.exposable)
                  return <span className="small muted">{g.never}</span>;
                const pending = optimistic?.row.key === row.key;
                const selected = pending ? optimistic.selected : row.selected;
                return (
                  <span className="hu-tool-switch" aria-busy={pending || undefined}>
                    <span className="small muted">{pending ? "保存中…" : status(row)}</span>
                    <ChoiceSwitch
                      label={`暴露 ${row.name}`}
                      checked={selected}
                      disabled={working || !editable(row) || !canChangeTool(row, !row.selected, false)}
                      onChange={(next, trigger) => void toggle(row, next, trigger)}
                    />
                  </span>
                );
              },
            },
          ]}
        />
      </section>
      <Dialog
        open={detailKey !== null}
        title="能力详情"
        onClose={() => setDetailKey(null)}
        returnFocusRef={detailTrigger}
        actions={<Button onClick={() => setDetailKey(null)}>完成</Button>}
      >
        {detail ? (
          <div className="hu-tool-detail">
            <h3>{detail.title}</h3>
            <code>{detail.name}</code>
            <p>{detail.description}</p>
            <p>来源 · {detail.source.label}</p>
            <p>
              当前资料库 · {detail.selected ? "已选择开放" : "未选择开放"} · {status(detail)}
            </p>
            {detail.kind === "builtin" && (
              <>
                <p>
                  作用域 · {detail.capability.scope ?? "未声明"}
                  {detail.capability.individualExposure ? " · 需逐项确认" : ""}
                </p>
                {detail.capability.plugin !== "kernel" && (
                  <Button
                    onClick={() => {
                      setDetailKey(null);
                      onInspect(detail.capability.plugin, detail.name);
                    }}
                  >
                    查看所属插件
                  </Button>
                )}
              </>
            )}
          </div>
        ) : (
          <p role="status">当前目录中已找不到此能力，请刷新后重试。</p>
        )}
      </Dialog>
      <Dialog
        open={draft !== null}
        title={draft?.title ?? "影响预览"}
        onClose={closePreview}
        error={draft ? error?.message : null}
        initialFocusRef={cancel}
        returnFocusRef={previewTrigger}
        wide
        actions={
          <>
            <Button ref={cancel} disabled={working} onClick={closePreview}>
              取消
            </Button>
            {error?.refresh ? (
              !draft?.undo && (
                <Button variant="primary" loading={working} onClick={() => void refreshPreview()}>
                  刷新预览
                </Button>
              )
            ) : (
              <Button
                variant={targets.some(({ after }) => !after) ? "danger" : "primary"}
                disabled={working || !targets.length}
                loading={working}
                onClick={() => void save()}
              >
                {error?.message.includes("未收到") ? "核对保存" : "保存选择"}
              </Button>
            )}
          </>
        }
      >
        {draft && (
          <>
            <h3>影响预览</h3>
            <p>
              将开放 {targets.filter(({ before, after }) => !before && after).length} 项 · 将关闭{" "}
              {targets.filter(({ before, after }) => before && !after).length} 项 · 状态不变{" "}
              {targets.filter(({ before, after }) => before === after).length} 项
            </p>
            {draft.plans.map((plan) => (
              <p key={plan.kind}>
                {plan.kind === "builtin"
                  ? `网关策略版本 ${plan.input.expectedRevision}`
                  : `外部发布策略版本 ${plan.input.expectedPolicyRevision}`}
              </p>
            ))}
            {draft.plans.length > 1 && (
              <p>网关工具授权和外部 MCP 发布分别保存。一个范围已保存后，另一个范围仍可能需要重试。</p>
            )}
            <ul aria-label="明确的工具范围">
              {targets.map((target, index) => (
                <li key={`${index}:${target.name}`}>
                  <code>{target.name}</code> · {target.source}
                  {target.scope && ` · ${g.scope[target.scope]}`}
                  {target.risk === "high" && " · 高风险"} · {target.before ? "开放" : "关闭"} →{" "}
                  {target.after ? "开放" : "关闭"}
                </li>
              ))}
            </ul>
          </>
        )}
      </Dialog>
    </>
  );
}
