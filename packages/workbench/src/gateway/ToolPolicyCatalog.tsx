import type { CapabilityCatalogEntry, McpCatalogView, McpSourcesView, ToolAccessSnapshot } from "@huhu/contracts";
import { Badge, Banner, Button, ChoiceSwitch, DataTable, Dialog, EmptyState, Popover, SearchBox } from "@huhu/ui";
import { Activity, ChevronDown, Filter as FilterIcon, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { CapabilityError } from "../engine-client/client.js";
import { useEngine, useQueryClient } from "../engine-client/react.js";
import { tGateway as g } from "../i18n/zh-CN.js";
import { canChangeTool, matchTools, previewToolChanges, saveToolPlan, toolDirectory, type ToolChange, type ToolPlan, type ToolRow } from "./tool-directory.js";
import "./tool-directory.css";

export type BuiltinToolCatalog = {
  entries: CapabilityCatalogEntry[] | undefined;
  catalogFailed: boolean;
  policy: ToolAccessSnapshot | undefined;
  restriction: string | undefined;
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
const availability = {
  active: "所属模块可用",
  "plugin-disabled": "模块已停用",
  "plugin-failed": "模块运行失败",
  "handler-missing": "处理函数未注册",
};
const externalStates = {
  ready: "可调用",
  disabled: "来源已停用",
  offline: "来源离线",
  stale: "目录已失效",
  "auth-required": "需认证",
  "approval-required": "需本机执行许可",
  incompatible: "协议不兼容",
};

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function status(row: ToolRow, selected: boolean, published: boolean) {
  if (row.kind === "builtin" && row.capability.availability !== "active") return availability[row.capability.availability];
  if (!selected) return "已关闭";
  if (!published) return "服务已关闭";
  if (row.kind === "external") return row.state ? externalStates[row.state] : "已开放";
  return "可调用";
}

function Filter({ label, options, value, onChange }: { label: string; options: Choice[]; value: readonly string[]; onChange(value: string[]): void }) {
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
                  setDraft((current) => current && (checked ? [...current, id] : current.filter((entry) => entry !== id)));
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
  published,
  sourceFilter,
  onSourceFilter,
  externalFailed,
  externalWritable,
}: BuiltinToolCatalog & {
  external: McpCatalogView | undefined;
  sources: McpSourcesView["sources"];
  published: boolean;
  sourceFilter: string[];
  onSourceFilter(value: string[]): void;
  externalFailed: boolean;
  externalWritable: boolean;
}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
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
  const cancel = useRef<HTMLButtonElement>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const directory = useMemo(() => toolDirectory(entries ?? [], external, sources), [entries, external, sources]);
  const visibleSources = sourceFilter.filter((id) => directory.sources.some((source) => source.id === id));
  const list = matchTools(directory.rows, query, visibleSources, statusFilter);
  const editable = (row: ToolRow) => (row.kind === "builtin" ? policy?.state === "ready" && !restriction && !catalogFailed : !!external && externalWritable && !externalFailed);
  const selectable = (row: ToolRow) => editable(row) && (canChangeTool(row, true, false) || canChangeTool(row, false, false));
  const matching = list.filter(selectable);
  const picked = directory.rows.filter((row) => selection.has(row.key) && selectable(row));
  const matchedCount = matching.filter((row) => selection.has(row.key)).length;
  const allMatching = matching.length > 0 && matchedCount === matching.length;
  const revision = policy?.state === "ready" ? policy.revision : undefined;
  const gatewayRefresh = () => qc.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === engine.vaultId && gatewayQueries.has(String(queryKey[1])) });

  function changesFor(rows: ToolRow[], selected: boolean) {
    return rows.filter((row) => row.selected !== selected && editable(row) && canChangeTool(row, selected, true)).map((row) => ({ row, selected }));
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
      const [plan] = await previewToolChanges(engine, [change], { ...(revision === undefined ? {} : { builtin: revision }), ...(external && { external }) });
      if (!plan) return;
      await saveToolPlan(engine, plan);
      setUndo(null);
      await gatewayRefresh();
      setNotice(`${selected ? "已开放" : "已关闭"} ${row.name}。`);
    } catch (failure) {
      setOptimistic(null);
      const rejected = failure instanceof CapabilityError && failure.code !== "INTERNAL" && failure.code !== "UNAUTHENTICATED";
      const detail = failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT" ? "策略或目录已变化，请核对当前状态后重试。" : message(failure);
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

  async function openPreview(title: string, changes: ToolChange[], trigger: HTMLButtonElement | null, undoRequest?: Undo) {
    if (!changes.length || !begin()) return;
    previewTrigger.current = trigger;
    if (!undoRequest) setNotice("");
    try {
      const expected = undoRequest ? undoRequest.builtin : revision;
      const remote = undoRequest?.external;
      if (remote !== undefined && external?.policyRevision !== remote) throw new Error("外部发布策略已变化，请查看当前目录。");
      const plans = await previewToolChanges(engine, changes, { ...(expected === undefined ? {} : { builtin: expected }), ...(external && { external }) });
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
      const currentExternal = draft.plans.some((plan) => plan.kind === "external") ? await engine.call<McpCatalogView>("mcp.catalog.list") : undefined;
      setDraft({ ...draft, plans: await previewToolChanges(engine, remaining, { ...(currentExternal && { external: currentExternal }) }) });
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
          const change = plan.kind === "builtin" ? plan.changes.find(({ row }) => row.name === target.name) : plan.changes[index];
          if (change) reverse.changes.push({ row: { ...change.row, selected: target.after }, selected: target.before });
        }
      }
      setDraft(null);
      setSelection(new Set());
      setUndo(!draft.undo && reverse.changes.length && reverse.changes.every(({ row, selected }) => canChangeTool(row, selected, true)) ? reverse : null);
      setNotice(`已保存 ${applied} 项工具选择。`);
      requestAnimationFrame(() => {
        const next = moreTrigger.current;
        if (next?.ownerDocument.activeElement === next?.ownerDocument.body) next?.focus();
      });
    } catch (failure) {
      setDraft({ ...draft, plans, applied, reverse });
      setUndo(null);
      const conflict = failure instanceof CapabilityError && failure.code === "VERSION_CONFLICT";
      const uncertain = !(failure instanceof CapabilityError) || failure.code === "INTERNAL" || failure.code === "UNAUTHENTICATED";
      const details = conflict ? "策略或工具目录已变化。请刷新预览后核对剩余目标。" : uncertain ? "未收到保存确认。可用原请求核对结果。" : message(failure);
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
      label: "启用全部只读",
      changes: changesFor(
        directory.rows.filter((row) => row.kind === "builtin" && row.capability.scope === "read"),
        true,
      ),
    },
    {
      label: "仅保留常规只读",
      changes: [
        ...changesFor(
          directory.rows.filter((row) => row.kind === "builtin" && row.capability.scope === "read" && row.capability.risk !== "high"),
          true,
        ),
        ...changesFor(
          directory.rows.filter((row) => row.kind !== "builtin" || row.capability.scope !== "read" || row.capability.risk === "high"),
          false,
        ),
      ],
    },
    { label: "开启筛选结果", changes: changesFor(list, true) },
    { label: "关闭筛选结果", changes: changesFor(list, false) },
    { label: "开启全目录", changes: changesFor(directory.rows, true) },
    { label: "关闭全目录", changes: changesFor(directory.rows, false) },
    ...directory.sources.flatMap((source) => {
      const rows = directory.rows.filter((row) => row.source.id === source.id);
      const name = source.kind === "builtin" ? "插件" : "来源";
      return [
        { label: `开启${name}全部 · ${source.label}`, changes: changesFor(rows, true) },
        { label: `关闭${name}全部 · ${source.label}`, changes: changesFor(rows, false) },
      ];
    }),
  ];
  const targets = draft?.plans.flatMap((plan) => plan.targets) ?? [];
  const hasFilter = !!query.trim() || !!visibleSources.length || !!statusFilter.length;
  const selectedFilters = [
    ...directory.sources.filter(({ id }) => visibleSources.includes(id)).map((item) => ({ ...item, clear: () => onSourceFilter(visibleSources.filter((id) => id !== item.id)) })),
    ...states.filter(({ id }) => statusFilter.includes(id)).map((item) => ({ ...item, clear: () => setStatusFilter(statusFilter.filter((id) => id !== item.id)) })),
  ];
  const sshHosts = policy?.state === "ready" ? (policy.resources?.["ssh.hosts"] ?? []).length : undefined;

  return (
    <>
      <section className="hu-tool-directory hu-panel-frame" aria-label="工具开放策略" data-testid="mcp-tools">
        <header>
          <h2>能力目录</h2>
        </header>
        {restriction && <Banner>{restriction}</Banner>}
        {policy?.state === "error" && <Banner tone="danger">{policy.message}，外部调用已暂停。</Banner>}
        {(catalogFailed || externalFailed) && (
          <Banner tone="danger" action={<Button onClick={() => void gatewayRefresh()}>重试</Button>}>
            {catalogFailed && externalFailed ? "无法读取能力目录。" : catalogFailed ? "无法读取内置工具目录。" : "无法读取外部 MCP 目录。"}
          </Banner>
        )}
        <search className="hu-tool-toolbar" aria-label="筛选能力目录">
          <SearchBox value={query} onChange={setQuery} label={g.filter} placeholder="搜索能力名称或说明…" />
          <Filter label="来源" options={directory.sources} value={visibleSources} onChange={onSourceFilter} />
          <Filter label="状态" options={states} value={statusFilter} onChange={setStatusFilter} />
          {selectedFilters.map((item) => (
            <Button key={item.id} className="hu-tool-filter-chip" variant="ghost" aria-label={`移除筛选 ${item.label}`} onClick={item.clear}>
              {item.label}
              <X size={12} aria-hidden />
            </Button>
          ))}
          <span className="hu-tool-count">
            {directory.rows.filter((row) => row.selected).length} / {directory.rows.length} 已开放
          </span>
          <Popover.Root open={moreOpen} onOpenChange={setMoreOpen}>
            <Popover.Trigger asChild>
              <Button ref={moreTrigger} icon={ChevronDown}>
                更多
              </Button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content className="hu-tool-popover" sideOffset={4} align="end" aria-label="批量策略">
                {batchPolicies.map(({ label, changes }) => (
                  <Button
                    key={label}
                    variant="ghost"
                    disabled={working || changes.length === 0}
                    onClick={() => {
                      setMoreOpen(false);
                      void openPreview(label, changes, moreTrigger.current);
                    }}
                  >
                    {label}
                  </Button>
                ))}
                <Button
                  variant="ghost"
                  onClick={() => {
                    setMoreOpen(false);
                    void gatewayRefresh();
                  }}
                >
                  刷新来源目录
                </Button>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </search>
        {picked.length > 0 ? (
          <div className="hu-data-table-bulk" role="group" aria-label="批量操作">
            <span role="status">选中 {picked.length} 项</span>
            <Button disabled={working || !openPicked.length} onClick={(event) => void openPreview("开放所选", openPicked, event.currentTarget)}>
              开放所选
            </Button>
            <Button disabled={working || !closePicked.length} onClick={(event) => void openPreview("关闭所选", closePicked, event.currentTarget)}>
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
                <Button disabled={working} onClick={(event) => void openPreview("撤销批量操作", undo.changes, event.currentTarget, undo)}>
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
          label="MCP 能力目录"
          rows={list}
          rowKey={(row) => row.key}
          rowTestId="cap-row"
          rowAttrs={(row) => ({ "data-cap": row.name, "data-tool-source": row.source.id })}
          loading={(!entries && !catalogFailed) || (!external && !externalFailed)}
          density="standard"
          empty={
            <EmptyState
              icon={Activity}
              title={hasFilter ? "没有匹配的能力" : "来源尚无已发现的能力"}
              action={
                hasFilter && (
                  <Button
                    onClick={() => {
                      setQuery("");
                      onSourceFilter([]);
                      setStatusFilter([]);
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
                selectable(row) ? <input type="checkbox" aria-label={`选择 ${row.name}`} disabled={working} checked={selection.has(row.key)} onChange={(event) => toggleSelection([row.key], event.currentTarget.checked)} /> : null,
            },
            {
              id: "name",
              header: "能力名称",
              width: 210,
              cell: (row) => (
                <code className="hu-tool-code" title={row.title}>
                  {row.name}
                </code>
              ),
            },
            { id: "source", header: "来源", width: 135, cell: (row) => <Badge tone={row.source.kind === "external" ? "blue" : "neutral"}>{row.source.label}</Badge> },
            {
              id: "description",
              header: "说明",
              cell: (row) => (
                <div className="hu-tool-description">
                  {row.description && <span title={row.description}>{row.description}</span>}
                  {row.kind === "builtin" && row.capability.individualExposure && <Badge tone="warning">逐项开放</Badge>}
                  {row.kind === "builtin" && row.capability.plugin === "ssh" && row.selected && sshHosts === 0 && <Badge tone="warning">无授权主机</Badge>}
                </div>
              ),
            },
            {
              id: "expose",
              header: "开放",
              width: 150,
              compact: true,
              cell: (row) => {
                if (row.kind === "builtin" && !row.capability.exposable) return <span className="small muted">{g.never}</span>;
                const pending = optimistic?.row.key === row.key;
                const selected = pending ? optimistic.selected : row.selected;
                return (
                  <span className="hu-tool-switch" aria-busy={pending || undefined}>
                    <span className="small muted">{pending ? "保存中…" : status(row, selected, published)}</span>
                    <ChoiceSwitch label={`暴露 ${row.name}`} checked={selected} disabled={working || !editable(row) || !canChangeTool(row, !row.selected, false)} onChange={(next, trigger) => void toggle(row, next, trigger)} />
                  </span>
                );
              },
            },
          ]}
        />
      </section>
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
              <Button variant={targets.some(({ after }) => !after) ? "danger" : "primary"} disabled={working || !targets.length} loading={working} onClick={() => void save()}>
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
              将开放 {targets.filter(({ before, after }) => !before && after).length} 项 · 将关闭 {targets.filter(({ before, after }) => before && !after).length} 项 · 状态不变{" "}
              {targets.filter(({ before, after }) => before === after).length} 项
            </p>
            {draft.plans.map((plan) => (
              <p key={plan.kind}>{plan.kind === "builtin" ? `网关策略版本 ${plan.input.expectedRevision}` : `外部发布策略版本 ${plan.input.expectedPolicyRevision}`}</p>
            ))}
            {draft.plans.length > 1 && <p>网关工具授权和外部 MCP 发布分别保存。一个范围已保存后，另一个范围仍可能需要重试。</p>}
            <ul aria-label="明确的工具范围">
              {targets.map((target, index) => (
                <li key={`${index}:${target.name}`}>
                  <code>{target.name}</code> · {target.source}
                  {target.scope && ` · ${g.scope[target.scope]}`}
                  {target.risk === "high" && " · 高风险"} · {target.before ? "开放" : "关闭"} → {target.after ? "开放" : "关闭"}
                </li>
              ))}
            </ul>
          </>
        )}
      </Dialog>
    </>
  );
}
