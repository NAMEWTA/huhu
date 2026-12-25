import { ContentButton } from "@huhu/ui/controls";
import {
  hasPluginContributions,
  type CapabilityCatalogEntry,
  type PluginReasonCode,
  type PluginSelectionResult,
  type PluginStatus,
} from "@huhu/contracts";
import {
  Badge,
  Banner,
  Button,
  IconButton,
  SortableList,
  ChoiceSwitch,
  CrossfadeSwitch,
  Dialog,
  EmptyState,
  PageHead,
  SearchBox,
  Segmented,
  SlideDrawer,
  useNarrowNavigation,
  useRetainedValue,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { DataTable } from "@huhu/ui/data-table";
import { SwipeCategoryBar } from "@huhu/ui/swipe-categories";
import {
  Blocks,
  GripVertical,
  ExternalLink,
  House,
  List,
  PackageOpen,
  RefreshCw,
  RotateCcw,
  Settings2,
} from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useModuleIcons, useSettingsPages, type ModuleProps } from "../contributions.js";
import { CapabilityError } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { t } from "../i18n/zh-CN.js";
import { catalogReturn, pluginInspection } from "./capability-link.js";
import { DiscoverPanel } from "./DiscoverPanel.js";
import { runExternalCommand } from "./run-command.js";
import { mergePluginOrder, sortPlugins, usePluginOrder } from "./plugin-order.js";
import "./plugin-center.css";

type Filter = "all" | "enabled" | "disabled";
type Change = {
  id: string;
  expectedVersion: string;
  enabled?: boolean;
  alsoEnabled?: string[];
  alsoDisabled?: string[];
  trustContent?: string;
};
type Review =
  | { kind: "restore"; change: Change; plugin: PluginStatus }
  | { kind: "dependencies"; change: Change; alsoEnabled: string[]; alsoDisabled: string[] }
  | { kind: "trust"; change: Change; plugin: PluginStatus; changed: boolean };

const titles: Record<string, string> = {
  installed: "插件中心",
  discover: "发现外部扩展",
  runtime: "插件运行时",
  permissions: "权限与依赖",
};
const requiresTrust = (reason: unknown): boolean => reason === "untrusted" || reason === "hash-mismatch";
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const reasonText: Record<PluginReasonCode, string> = {
  "plugin-disabled": "已按当前选择停用。",
  "dependency-disabled": "所需依赖尚未运行。",
  "missing-dependency": "所需依赖未安装。",
  "read-only": "只读资料库无法启动外部扩展。",
  "hash-mismatch": "当前包内容已更改，请核对摘要与权限。",
  untrusted: "当前设备尚未信任这个包。",
  "cleanup-unconfirmed": "插件已停止接收新请求，仍在等待后台资源释放。",
  "activation-failed": "启动失败，启用设置已保存。",
  "awaiting-activation": "首次使用此插件功能时启动。",
  "invalid-manifest": "扩展清单无法识别。",
};

function stateLabel(plugin: PluginStatus) {
  if (plugin.reasonCode === "awaiting-activation") return "等待按需激活";
  if (plugin.reasonCode === "plugin-disabled") return "已停用";
  return t.plugins.states[plugin.runtimeState];
}

function RuntimeBadge({ plugin }: { plugin: PluginStatus }) {
  return (
    <Badge
      tone={plugin.runtimeState === "active" ? "success" : plugin.runtimeState === "failed" ? "danger" : "neutral"}
    >
      {stateLabel(plugin)}
    </Badge>
  );
}

export function PluginCenterModule(props: ModuleProps) {
  const engine = useEngine();
  return <PluginCenter key={`${engine.vaultId}:${engine.connectionGeneration}`} {...props} />;
}

function PluginCenter({ section, onSection, onNavigate }: ModuleProps) {
  const engine = useEngine();
  const qc = useQueryClient();
  const icons = useModuleIcons();
  const settingsPages = useSettingsPages();
  const list = useCapability<PluginStatus[]>("plugins.list");
  const preferences = useCapability<{ state: "ready" | "missing" | "unrecognized"; revision: number }>(
    "plugins.preferences.status",
  );
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const commands = useCapability<{ pluginId: string; id: string; title: string }[]>("plugins.commands.list");
  const [inspection] = useState(() => pluginInspection.get(engine));
  const [origin, setOrigin] = useState<PluginStatus["origin"]>("builtin");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState(inspection?.plugin);
  const [drawer, setDrawer] = useState(false);
  const [reviewDraft, setReview] = useState<Review>();
  const [uninstallDraft, setUninstall] = useState<{ id: string; title: string; erase: boolean }>();
  const review = useRetainedValue(reviewDraft);
  const uninstall = useRetainedValue(uninstallDraft);
  const reviewOpen = reviewDraft !== undefined;
  const uninstallOpen = uninstallDraft !== undefined;
  const toast = useWorkbenchFeedback(engine.vaultId);
  const latestChange = useRef<(input: Change) => Promise<void>>(null);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean; command?: boolean }>();
  const [dialogError, setDialogError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const drawerTrigger = useRef<HTMLButtonElement>(null);
  const selectionFromDrawer = useRef(false);
  const focusInstalled = useRef<string | undefined>(inspection?.plugin);
  const detailHeadings = useRef(new Map<string, HTMLHeadingElement>());
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const cancelReview = useRef<HTMLButtonElement>(null);
  const cancelUninstall = useRef<HTMLButtonElement>(null);
  const narrow = useNarrowNavigation();
  const drawerId = useId();

  const readOnly = vault.data?.readOnly === true;
  const writeBlocked = readOnly || vault.isPending || vault.isError || list.isError;
  const { order, save } = usePluginOrder(engine.vaultId);
  const plugins = sortPlugins(list.data ?? [], order, (p) => p.id);
  const inspecting = plugins.find((plugin) => plugin.id === inspection?.plugin);
  useLayoutEffect(() => {
    if (!inspection || !list.data || pluginInspection.get(engine) !== inspection) return;
    pluginInspection.delete(engine);
    if (inspecting) setOrigin(inspecting.origin);
    else setFeedback({ text: "当前连接中找不到所属插件，请返回网关刷新目录。", error: true });
  }, [engine, inspecting, inspection, list.data]);
  const byOrigin = plugins.filter((p) => p.origin === origin);
  const term = query.trim().toLocaleLowerCase();
  const matching = (status: Filter) =>
    byOrigin.filter(
      (p) =>
        (status === "all" || (status === "enabled") === p.desiredEnabled) &&
        `${p.title} ${p.id} ${p.description}`.toLocaleLowerCase().includes(term),
    );
  const visible = matching(filter);
  const current = visible.find((p) => p.id === selectedId) ?? visible[0];
  const activeSection = Object.hasOwn(titles, section) ? section : "installed";
  const installed = activeSection === "installed";
  const catalog = useCapability<CapabilityCatalogEntry[]>(
    "capabilities.list",
    { includeInactive: true },
    { enabled: installed && !!current?.contributes?.capabilities.length },
  );
  const pane = installed && current ? `plugin:${current.id}` : activeSection;
  const titleOf = (id: string) => plugins.find((p) => p.id === id)?.title ?? id;
  const counts = {
    builtin: plugins.filter((p) => p.origin === "builtin").length,
    external: plugins.filter((p) => p.origin === "external").length,
  };
  useLayoutEffect(() => {
    if (!installed || !current || current.id !== focusInstalled.current) return;
    detailHeadings.current.get(current.id)?.focus({ preventScroll: true });
    focusInstalled.current = undefined;
  }, [installed, current]);

  async function reread() {
    const [latest] = await Promise.all([
      list.refetch(),
      preferences.refetch(),
      qc.invalidateQueries({
        predicate: ({ queryKey: [vaultId, capability] }) =>
          vaultId === engine.vaultId &&
          typeof capability === "string" &&
          /^(?:plugins\.(?:commands|examples)|capabilities\.|health\.|home\.)/.test(capability),
      }),
    ]);
    return latest?.isError ? undefined : latest?.data;
  }

  async function change(input: Change) {
    if (writeBlocked || lock.current) return;
    lock.current = true;
    setBusy(true);
    setDialogError(undefined);
    setFeedback(undefined);
    try {
      const { enabled, ...options } = input;
      let result: PluginSelectionResult | undefined;
      let failure: unknown;
      try {
        result =
          enabled === undefined
            ? await engine.call<PluginSelectionResult>("plugins.resetToDefault", options, { write: true })
            : await engine.call<PluginSelectionResult>("plugins.setEnabled", { ...options, enabled }, { write: true });
      } catch (error) {
        failure = error;
      }
      const latest = await reread();
      if (result) {
        setReview(undefined);
        setFeedback({ text: result.runtimeState === "failed" ? "选择已保存，插件启动失败。" : "已更新插件选择。" });
        const previous = plugins.find(({ id }) => id === input.id);
        if (input.enabled === false && previous?.desiredEnabled && !result.desiredEnabled) {
          const { id, title, version, selectionSource } = previous;
          toast(`已停用「${title}」`, "success", {
            action: {
              label: "撤销",
              onClick: () => {
                void list.refetch().then((fresh) => {
                  if (fresh.isError) {
                    toast("无法读取最新插件状态，请刷新后重试。", "error");
                    return;
                  }
                  const plugin = fresh.data?.find((candidate) => candidate.id === id);
                  if (!plugin || plugin.version !== version) {
                    toast("插件已变化，请核对后重新启用。", "error");
                    return;
                  }
                  if (!plugin.desiredEnabled) {
                    return latestChange.current?.({
                      id,
                      expectedVersion: version,
                      ...(selectionSource === "user" && { enabled: true }),
                    });
                  }
                });
              },
            },
          });
        }
        return;
      }
      if (failure instanceof CapabilityError) {
        const reason = failure.details?.["reason"];
        if (reason === "dependency-confirmation") {
          setReview({
            kind: "dependencies",
            change: input,
            alsoEnabled: strings(failure.details?.["alsoEnabled"]),
            alsoDisabled: strings(failure.details?.["alsoDisabled"]),
          });
          return;
        }
        const changed = failure.code === "VERSION_CONFLICT" && input.trustContent !== undefined;
        if (changed || requiresTrust(reason)) {
          const refreshed = latest?.find(({ id }) => id === input.id);
          if (refreshed?.contentDigest) {
            const updated: Change = { ...input, expectedVersion: refreshed.version };
            delete updated.trustContent;
            setReview({ kind: "trust", change: updated, plugin: refreshed, changed });
            return;
          }
          setReview(undefined);
          setFeedback({ text: "暂时无法核对扩展摘要，请重新读取插件状态。", error: true });
          return;
        }
      }
      const message =
        failure instanceof CapabilityError && failure.details?.["outcome"] === "unknown"
          ? "结果仍待确认，已重新请求插件状态。"
          : errorMessage(failure);
      if (
        reviewOpen &&
        !(
          failure instanceof CapabilityError &&
          (failure.code === "VERSION_CONFLICT" || failure.details?.["outcome"] === "unknown")
        )
      )
        setDialogError(message);
      else {
        setReview(undefined);
        setFeedback({ text: message, error: true });
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  latestChange.current = change;

  function start(plugin: PluginStatus, trigger: HTMLButtonElement, enabled?: boolean) {
    returnFocus.current = trigger;
    const input: Change = { id: plugin.id, expectedVersion: plugin.version, ...(enabled !== undefined && { enabled }) };
    if (enabled === undefined) {
      setDialogError(undefined);
      setReview({ kind: "restore", change: input, plugin });
    } else if (enabled && requiresTrust(plugin.reasonCode) && plugin.contentDigest) {
      setFeedback(undefined);
      setDialogError(undefined);
      setReview({ kind: "trust", change: input, plugin, changed: false });
    } else void change(input);
  }

  function acceptReview() {
    if (!review) return;
    if (review.kind === "dependencies")
      void change({ ...review.change, alsoEnabled: review.alsoEnabled, alsoDisabled: review.alsoDisabled });
    else if (review.kind === "restore") {
      const { plugin } = review;
      if (plugin.defaultEnabled && requiresTrust(plugin.reasonCode) && plugin.contentDigest)
        setReview({ kind: "trust", change: review.change, plugin, changed: false });
      else void change(review.change);
    } else if (review.plugin.contentDigest)
      void change({ ...review.change, trustContent: review.plugin.contentDigest });
  }

  async function submitUninstall() {
    if (!uninstall || lock.current || writeBlocked) return;
    lock.current = true;
    setBusy(true);
    setDialogError(undefined);
    try {
      await engine.call("plugins.uninstall", { id: uninstall.id, eraseData: uninstall.erase }, { write: true });
      await reread();
      setUninstall(undefined);
      setSelectedId(undefined);
      setFeedback({ text: "扩展已卸载。" });
    } catch (error) {
      await reread();
      setDialogError(errorMessage(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function switchOrigin(next: PluginStatus["origin"]) {
    setOrigin(next);
    setQuery("");
    setFilter("all");
    setSelectedId(undefined);
  }

  function select(id: string) {
    setSelectedId(id);
    setFeedback(undefined);
    if (!installed) onSection("installed");
    if (narrow) {
      selectionFromDrawer.current = true;
      setDrawer(false);
    }
  }

  function clearFilters() {
    setQuery("");
    setFilter("all");
    searchRef.current?.focus();
  }

  const cannotChange = (plugin: PluginStatus) => busy || writeBlocked || plugin.reasonCode === "invalid-manifest";

  function renderList(status: Filter) {
    const rows = matching(status);
    const selected = rows.find((p) => p.id === selectedId) ?? rows[0];
    if (!list.data && list.isPending)
      return (
        <p role="status" className="shell-plugin-center-placeholder">
          正在读取插件…
        </p>
      );
    if (!list.data && list.isError)
      return (
        <Banner tone="danger" action={<Button onClick={() => void reread()}>重试读取</Button>}>
          无法读取插件。
        </Banner>
      );
    return (
      <div className="hu-resource-list shell-system-resource-list">
        <SortableList
          as="div"
          items={rows}
          aria-label="插件顺序"
          getId={(p) => p.id}
          getLabel={(p) => p.title}
          onReorder={(ids) => {
            if (current) setSelectedId(current.id);
            if (
              !save(
                mergePluginOrder(
                  plugins.map((p) => p.id),
                  ids,
                ),
              )
            )
              setFeedback({ text: "浏览器无法保存顺序，当前窗口已调整。", error: true });
          }}
          itemClassName="shell-plugin-directory-row"
          renderItem={(p, controls) => (
            <>
              <IconButton
                {...controls.handleProps}
                controlSize="micro"
                icon={GripVertical}
                label={`调整${p.title}的位置`}
                title="拖动或用上下方向键排序"
              />
              <ContentButton
                variant="navigation"
                aria-current={p.id === selected?.id}
                data-testid="plugin-row"
                data-plugin={p.id}
                aria-label={p.title}
                aria-description={stateLabel(p)}
                onClick={() => select(p.id)}
              >
                <span className="shell-plugin-mini-icon">{icons[p.id] ?? <Blocks size={17} aria-hidden />}</span>
                <span className="shell-plugin-directory-name">
                  <strong>{p.title}</strong>
                  {p.desiredEnabled && p.runtimeState !== "active" && (
                    <small data-failed={p.runtimeState === "failed" || undefined}>{stateLabel(p)}</small>
                  )}
                </span>
              </ContentButton>
              <ChoiceSwitch
                label={`启用${p.title}`}
                checked={p.desiredEnabled}
                disabled={cannotChange(p)}
                onChange={(enabled, trigger) => start(p, trigger, enabled)}
              />
            </>
          )}
        />
        {!rows.length && (
          <div className="shell-plugin-center-placeholder">
            <p role="status">
              {term || status !== "all"
                ? "没有匹配的插件"
                : origin === "external"
                  ? "尚未安装外部扩展"
                  : "没有内置插件"}
            </p>
            {(term || status !== "all") && <Button onClick={clearFilters}>清除筛选</Button>}
          </div>
        )}
      </div>
    );
  }

  const directory = (
    <>
      <div className="hu-resource-head">
        <span>插件与扩展</span>
        <Badge>{list.isError ? "未知" : list.isPending ? "…" : `${visible.length} / ${byOrigin.length}`}</Badge>
      </div>
      <div className="shell-plugin-origin-tabs">
        <Segmented<PluginStatus["origin"]>
          appearance="stretch"
          label="插件来源"
          value={origin}
          options={[
            { value: "builtin", label: `内置 ${counts.builtin}` },
            { value: "external", label: `外部 ${counts.external}` },
          ]}
          onChange={switchOrigin}
        />
      </div>
      <div className="hu-system-pane-search" data-control-toolbar="">
        <SearchBox inputRef={searchRef} value={query} onChange={setQuery} placeholder="搜索插件…" label="搜索插件" />
      </div>
      <SwipeCategoryBar<Filter>
        label="状态筛选"
        compact
        value={filter}
        onChange={setFilter}
        categories={[
          { value: "all", label: "全部" },
          { value: "enabled", label: "已选启用" },
          { value: "disabled", label: "已选停用" },
        ]}
        renderPanel={renderList}
      />
      <div className="shell-resource-footer">
        {origin === "builtin" ? "随应用交付 · 可按资料库启停" : "本机安装 · 权限按包核对"}
      </div>
    </>
  );

  function detail(plugin: PluginStatus) {
    const blocked = cannotChange(plugin);
    const settings = settingsPages.find((page) => page.plugin === plugin.id);
    const module = plugin.contributes?.modules[0];
    const external = plugin.origin === "external";
    const available = hasPluginContributions(plugin);
    const blockedDeps = plugin.missingOrDisabledDeps ?? [];
    const pending = new Set(plugin.dependsOn);
    let canEnableDeps = false;
    if (plugin.reasonCode === "dependency-disabled") {
      for (const id of pending) {
        const dep = plugins.find((p) => p.id === id);
        if (!dep) continue;
        if (!dep.desiredEnabled) {
          canEnableDeps = true;
          break;
        }
        for (const ancestor of dep.dependsOn) pending.add(ancestor);
      }
    }
    const retry = plugin.reasonCode === "activation-failed" || plugin.reasonCode === "cleanup-unconfirmed";
    const trust = requiresTrust(plugin.reasonCode);
    const commandList =
      available && external ? (commands.data ?? []).filter(({ pluginId }) => pluginId === plugin.id) : [];
    const registered = catalog.data?.filter(
      (entry) => entry.plugin === plugin.id && plugin.contributes?.capabilities.includes(entry.name),
    );
    const details = [
      ["生效范围", "当前资料库"],
      ["目标状态", plugin.desiredEnabled ? "已启用" : "已停用"],
      ["运行状态", stateLabel(plugin)],
      ["选择来源", plugin.selectionSource === "user" ? "用户选择" : "插件默认"],
      ["激活时机", plugin.activation === "on-demand" ? "首次使用时" : "打开资料库时"],
      ["所需插件", plugin.dependsOn.map(titleOf).join("、") || "无"],
      ["可选依赖", plugin.optionalDeps?.map(titleOf).join("、") || "无"],
      ...(external
        ? [["本机信任", trust ? "需重新核对" : plugin.runtimeState === "active" ? "已核对当前包" : "启动时核对"]]
        : []),
    ];
    return (
      <>
        <article className="hu-card shell-plugin-center-card" data-testid="plugin-detail">
          <div className="shell-plugin-center-summary">
            <span className="shell-plugin-hero-icon">{icons[plugin.id] ?? <Blocks size={24} aria-hidden />}</span>
            <div className="hu-flex-fill">
              <h2
                ref={(node) => {
                  if (node) detailHeadings.current.set(plugin.id, node);
                  else detailHeadings.current.delete(plugin.id);
                }}
                tabIndex={-1}
              >
                {plugin.title}
              </h2>
              <p className="small muted">
                {plugin.id} · {external ? "外部扩展" : "内置功能"} · v{plugin.version}
              </p>
            </div>
            <RuntimeBadge plugin={plugin} />
          </div>
          {plugin.description && <p>{plugin.description}</p>}
          <div className="shell-plugin-center-selection">
            <div>
              <h3>在此资料库启用</h3>
              <p className="small muted">
                默认{plugin.defaultEnabled ? "开启" : "关闭"} ·{" "}
                {plugin.selectionSource === "user" ? "用户选择" : "跟随插件默认"}
              </p>
            </div>
            <ChoiceSwitch
              label="在此资料库启用"
              checked={plugin.desiredEnabled}
              disabled={blocked}
              onChange={(enabled, trigger) => start(plugin, trigger, enabled)}
            />
          </div>
          <div
            className="shell-plugin-center-reason"
            data-testid="plugin-runtime-reason"
            data-reason={plugin.reasonCode}
          >
            {plugin.reasonCode
              ? reasonText[plugin.reasonCode]
              : plugin.runtimeState === "active"
                ? "已就绪。已获授权的入口可使用此插件。"
                : "插件当前未运行。"}
            {blockedDeps.length > 0 && <p>所需插件 {blockedDeps.map(titleOf).join("、")}</p>}
            {plugin.error && <p className="small">{plugin.error}</p>}
          </div>
          <div className="hu-plugin-detail-actions" data-control-toolbar="">
            <Button
              icon={RotateCcw}
              data-testid="plugin-restore"
              disabled={blocked || plugin.selectionSource !== "user"}
              onClick={(event) => start(plugin, event.currentTarget)}
            >
              恢复插件默认
            </Button>
            {trust && (
              <Button
                variant="primary"
                data-testid="plugin-trust"
                disabled={blocked || !plugin.contentDigest}
                onClick={(event) => start(plugin, event.currentTarget, true)}
              >
                核对权限并重新信任
              </Button>
            )}
            {retry && (
              <Button
                variant="primary"
                data-testid="plugin-retry"
                disabled={blocked}
                onClick={(event) => start(plugin, event.currentTarget, plugin.desiredEnabled)}
              >
                {plugin.reasonCode === "cleanup-unconfirmed" ? "重试释放资源" : "重试启动"}
              </Button>
            )}
            {canEnableDeps && (
              <Button
                data-testid="plugin-enable-dependencies"
                disabled={blocked}
                onClick={(event) => start(plugin, event.currentTarget, true)}
              >
                查看并启用依赖
              </Button>
            )}
            {available && module && onNavigate && (
              <Button icon={ExternalLink} data-testid="plugin-open" onClick={() => onNavigate(module)}>
                打开 {plugin.title}
              </Button>
            )}
            {available && settings && onNavigate && (
              <Button
                icon={Settings2}
                data-testid="plugin-settings"
                onClick={() => onNavigate("settings", settings.id)}
              >
                插件设置
              </Button>
            )}
            {external && (
              <Button
                variant="danger"
                data-testid="plugin-uninstall"
                disabled={busy || writeBlocked}
                onClick={(event) => {
                  returnFocus.current = event.currentTarget;
                  setDialogError(undefined);
                  setUninstall({ id: plugin.id, title: plugin.title, erase: false });
                }}
              >
                卸载扩展
              </Button>
            )}
          </div>
        </article>
        <section className="hu-card shell-plugin-center-card" data-testid="plugin-permissions-runtime">
          <h2>权限与运行</h2>
          <table className="shell-plugin-center-properties">
            <tbody>
              {details.map(([label, value]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{value}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">所需权限</th>
                <td>
                  {plugin.permissions.length
                    ? plugin.permissions.map((permission) => <code key={permission}>{permission}</code>)
                    : external
                      ? "无"
                      : "内置清单"}
                </td>
              </tr>
            </tbody>
          </table>
          {commandList.length > 0 && (
            <div data-testid="plugin-commands">
              <h3>扩展命令</h3>
              {commandList.map((command) => (
                <div className="shell-plugin-center-command" key={command.id}>
                  <span>{command.title}</span>
                  <Button
                    data-testid="plugin-command-run"
                    disabled={busy}
                    onClick={() =>
                      void runExternalCommand(engine, command)
                        .then((text) => {
                          setFeedback({ text, command: true });
                          void reread();
                        })
                        .catch((error: unknown) => setFeedback({ text: errorMessage(error), error: true }))
                    }
                  >
                    运行
                  </Button>
                </div>
              ))}
            </div>
          )}
          {plugin.contributes?.capabilities.length ? (
            <div className="shell-plugin-capabilities" data-testid="plugin-capabilities">
              <h3>声明的能力</h3>
              <p className="small muted">外部工具授权独立于插件启停。实际调用还需入口和身份检查。</p>
              {catalog.isError && (
                <Banner action={<Button onClick={() => void catalog.refetch()}>重试读取授权</Button>}>
                  当前连接无法核实工具授权。
                </Banner>
              )}
              {plugin.contributes.capabilities.map((name) => {
                const entry = catalog.isError ? undefined : registered?.find((item) => item.name === name);
                const grant = !entry
                  ? "未核实"
                  : !entry.exposable
                    ? "不可对外开放"
                    : entry.selected === null
                      ? "未确认授权"
                      : entry.selected
                        ? "已选择开放"
                        : "未开放";
                return (
                  <div className="shell-plugin-capability" key={name}>
                    <code>{name}</code>
                    <span>{grant}</span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      </>
    );
  }

  function content() {
    if (activeSection === "discover")
      return (
        <DiscoverPanel
          writeBlocked={writeBlocked}
          onOpenInstalled={(id) => {
            focusInstalled.current = id;
            switchOrigin("external");
            setSelectedId(id);
            onSection("installed");
          }}
          onInstalled={(status) => {
            focusInstalled.current = status.id;
            switchOrigin("external");
            setSelectedId(status.id);
            setFeedback({
              text:
                status.runtimeState === "failed"
                  ? "扩展已安装，启动失败。"
                  : status.runtimeState === "inactive"
                    ? "扩展已安装，当前未运行。"
                    : "扩展已安装。",
            });
            onSection("installed");
          }}
        />
      );
    if (list.isPending && !list.data)
      return (
        <div className="hu-card shell-plugin-center-card" role="status" data-testid="plugin-loading">
          正在读取插件状态…
        </div>
      );
    if (list.isError && !list.data)
      return (
        <Banner tone="danger" action={<Button onClick={() => void reread()}>重试读取</Button>}>
          无法读取插件。
        </Banner>
      );
    if (activeSection === "runtime" || activeSection === "permissions") {
      return (
        <section className="hu-card shell-plugin-center-card">
          <p role="status">
            {origin === "builtin" ? "内置功能" : "外部扩展"} · 匹配 {visible.length} 项 · 已选启用{" "}
            {visible.filter((p) => p.desiredEnabled).length} 项 · 运行中{" "}
            {visible.filter((p) => p.runtimeState === "active").length} 项
          </p>
          <DataTable
            label={titles[activeSection]!}
            empty={<EmptyState icon={PackageOpen} title="没有匹配的插件" />}
            rows={visible}
            rowKey={(p) => p.id}
            columns={[
              {
                id: "title",
                header: "插件",
                width: 180,
                cell: (p) => (
                  <Button
                    onClick={() => {
                      focusInstalled.current = p.id;
                      select(p.id);
                    }}
                  >
                    {p.title}
                  </Button>
                ),
              },
              {
                id: "selection",
                header: "当前资料库",
                width: 165,
                cell: (p) =>
                  `${p.desiredEnabled ? "已启用" : "已停用"} · ${p.selectionSource === "user" ? "用户选择" : "默认"}`,
              },
              { id: "state", header: "运行状态", width: 140, cell: (p) => <RuntimeBadge plugin={p} /> },
              {
                id: "description",
                header: activeSection === "permissions" ? "权限与所需插件" : "运行原因",
                width: 300,
                cell: (p) =>
                  activeSection === "permissions" ? (
                    <div className="shell-plugin-requirements">
                      <span>依赖 {p.dependsOn.map(titleOf).join("、") || "无"}</span>
                      {p.permissions.length ? (
                        p.permissions.map((name) => <code key={name}>{name}</code>)
                      ) : (
                        <span>{p.origin === "external" ? "无需权限" : "内置清单"}</span>
                      )}
                    </div>
                  ) : p.reasonCode ? (
                    reasonText[p.reasonCode]
                  ) : (
                    stateLabel(p)
                  ),
              },
            ]}
          />
        </section>
      );
    }
    return current ? (
      detail(current)
    ) : (
      <EmptyState icon={PackageOpen} title={term || filter !== "all" ? "没有匹配的插件" : "尚未安装外部扩展"} />
    );
  }

  return (
    <div
      className="hu-module-layout shell-system-layout shell-plugin-v3 shell-plugin-center-layout"
      data-testid="plugin-center"
    >
      {!narrow && <aside className="hu-resource-pane">{directory}</aside>}
      <div className="hu-view-content shell-plugin-center-view">
        {narrow && (
          <div className="shell-plugin-center-list-button">
            <Button
              ref={drawerTrigger}
              icon={List}
              data-testid="plugin-list-open"
              aria-expanded={drawer}
              aria-controls={drawer ? drawerId : undefined}
              onClick={() => setDrawer(true)}
            >
              插件列表
            </Button>
          </div>
        )}
        <div className="shell-plugin-center-header" data-control-toolbar="">
          <PageHead
            title={titles[activeSection]!}
            description={
              activeSection === "discover" ? "在安装前核对这个包所需的权限。" : "管理此资料库的内置功能与已安装扩展。"
            }
            actions={
              <>
                {activeSection === "discover" ? (
                  <Button onClick={() => onSection("installed")}>返回插件中心</Button>
                ) : (
                  <>
                    {onNavigate && (
                      <Button icon={House} onClick={() => onNavigate("home")}>
                        固定卡片
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      icon={PackageOpen}
                      data-testid="plugin-discover-open"
                      onClick={() => onSection("discover")}
                    >
                      发现插件
                    </Button>
                  </>
                )}
                <Button icon={RefreshCw} aria-label="刷新插件状态" onClick={() => void reread()}>
                  刷新
                </Button>
              </>
            }
          />
        </div>
        <div className="hu-scroll hu-page-gutter shell-plugin-center-content">
          {inspection && onNavigate && (
            <div>
              <Button
                onClick={() => {
                  catalogReturn.set(engine, inspection.capability);
                  onNavigate("mcp");
                }}
              >
                返回能力目录
              </Button>{" "}
              <code>{inspection.capability}</code>
            </div>
          )}
          {!visible.length && list.isSuccess && activeSection !== "discover" && (term || filter !== "all") && (
            <div>
              <Button onClick={clearFilters}>清除插件筛选</Button>
            </div>
          )}
          {readOnly && <Banner data-testid="plugin-readonly">此资料库为只读，可查看插件设置和运行状态。</Banner>}
          {vault.isError && (
            <Banner tone="danger" action={<Button onClick={() => void vault.refetch()}>重试</Button>}>
              无法读取资料库的写入状态。
            </Banner>
          )}
          {list.isError && list.data && (
            <Banner tone="danger" action={<Button onClick={() => void reread()}>重试读取</Button>}>
              暂时无法读取最新插件状态，当前显示上次读取的结果。
            </Banner>
          )}
          {preferences.data?.state === "unrecognized" && (
            <Banner data-testid="plugin-preferences-unrecognized">
              无法识别插件偏好，现按插件默认展示。下次手动更改将按新格式保存。
            </Banner>
          )}
          {feedback && (
            <p
              className={`shell-plugin-center-feedback ${feedback.error ? "danger" : ""}`}
              data-testid={
                feedback.error
                  ? "plugin-change-error"
                  : feedback.command
                    ? "plugin-command-result"
                    : "plugin-action-result"
              }
              role={feedback.error ? "alert" : "status"}
            >
              {feedback.text}
            </p>
          )}
          <CrossfadeSwitch activeKey={pane} paneClassName="hu-stack" panes={[{ key: pane, node: content() }]} />
        </div>
      </div>
      {narrow && (
        <SlideDrawer
          open={drawer}
          title="插件列表"
          variant="navigation"
          testId="plugin-list-drawer"
          initialFocusRef={searchRef}
          returnFocusRef={drawerTrigger}
          onClose={() => setDrawer(false)}
          onClosed={() => {
            if (selectionFromDrawer.current && current)
              detailHeadings.current.get(current.id)?.focus({ preventScroll: true });
            selectionFromDrawer.current = false;
          }}
        >
          <div id={drawerId} className="shell-plugin-center-directory">
            {directory}
          </div>
        </SlideDrawer>
      )}
      {review && (
        <Dialog
          open={reviewOpen}
          compact
          testId={review.kind === "trust" ? "plugin-trust-dialog" : "plugin-confirm"}
          title={
            review.kind === "restore"
              ? "恢复插件默认？"
              : review.kind === "trust"
                ? "核对当前扩展包"
                : review.alsoEnabled.length
                  ? "同时启用所需插件？"
                  : "以下插件将暂停运行"
          }
          description={
            review.kind === "trust"
              ? `${review.plugin.title} · 版本 ${review.plugin.version}`
              : titleOf(review.change.id)
          }
          initialFocusRef={cancelReview}
          returnFocusRef={returnFocus}
          busy={busy}
          error={dialogError}
          onClose={() => setReview(undefined)}
          actions={
            <>
              <Button ref={cancelReview} disabled={busy} onClick={() => setReview(undefined)}>
                取消
              </Button>
              <Button
                variant="primary"
                loading={busy}
                disabled={writeBlocked}
                data-testid={
                  review.kind === "restore"
                    ? "plugin-restore-confirm"
                    : review.kind === "trust"
                      ? "plugin-trust-confirm"
                      : "plugin-dependency-confirm"
                }
                onClick={acceptReview}
              >
                {review.kind === "restore" ? "恢复默认" : review.kind === "trust" ? "信任此内容" : "确认"}
              </Button>
            </>
          }
        >
          {review.kind === "restore" ? (
            <p>
              将移除此插件在当前资料库中的启停选择，恢复为默认{review.plugin.defaultEnabled ? "启用" : "停用"}
              。其他资料库和工具授权保持不变。
            </p>
          ) : review.kind === "trust" ? (
            <>
              {review.changed && (
                <Banner data-testid="plugin-trust-updated">内容再次变化。请重新核对下面的摘要。</Banner>
              )}
              <div className="shell-plugin-center-digest">
                <strong>内容摘要</strong>
                <code data-testid="plugin-trust-digest">{review.plugin.contentDigest}</code>
              </div>
              <h3>请求权限</h3>
              {review.plugin.permissions.length ? (
                <ul>
                  {review.plugin.permissions.map((permission) => (
                    <li key={permission}>
                      <code>{permission}</code>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>无</p>
              )}
            </>
          ) : (
            <>
              {review.alsoEnabled.length > 0 && (
                <>
                  <h3>将一并启用</h3>
                  <ul data-testid="plugin-also-enable">
                    {review.alsoEnabled.map((id) => (
                      <li key={id} data-plugin={id}>
                        {titleOf(id)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {review.alsoDisabled.length > 0 && (
                <>
                  <h3>将暂停运行</h3>
                  <ul data-testid="plugin-also-disable">
                    {review.alsoDisabled.map((id) => (
                      <li key={id} data-plugin={id}>
                        {titleOf(id)}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="muted">
                {review.alsoEnabled.length
                  ? "确认后一次保存这些选择。"
                  : "这些插件的启用设置会保留，所需插件恢复后可继续运行。"}
              </p>
            </>
          )}
        </Dialog>
      )}
      {uninstall && (
        <Dialog
          open={uninstallOpen}
          compact
          title={`卸载「${uninstall.title}」？`}
          description="扩展包会被删除。它保存的数据默认保留，重新安装后可继续使用。"
          testId="plugin-uninstall-dialog"
          initialFocusRef={cancelUninstall}
          returnFocusRef={returnFocus}
          busy={busy}
          error={dialogError}
          onClose={() => setUninstall(undefined)}
          actions={
            <>
              <Button ref={cancelUninstall} disabled={busy} onClick={() => setUninstall(undefined)}>
                取消
              </Button>
              <Button
                variant="danger"
                data-testid="plugin-uninstall-confirm"
                loading={busy}
                disabled={writeBlocked}
                onClick={() => void submitUninstall()}
              >
                卸载
              </Button>
            </>
          }
        >
          <label className="shell-plugin-center-check">
            <input
              type="checkbox"
              checked={uninstall.erase}
              disabled={busy}
              onChange={(event) => setUninstall({ ...uninstall, erase: event.currentTarget.checked })}
            />
            同时擦除扩展数据（不可恢复）
          </label>
        </Dialog>
      )}
    </div>
  );
}
