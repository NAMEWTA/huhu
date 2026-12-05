import { hasPluginContributions, type PluginStatus } from "@huhu/contracts";
import { Badge, Button, ChoiceSwitch, CrossfadeSwitch, DataTable, Dialog, EmptyState, PageHead, SearchBox, Segmented, SwipeCategoryBar } from "@huhu/ui";
import { Blocks, Command, ExternalLink, Info, Lock, Monitor, PackageOpen, Plug, RefreshCw, Settings2, ShieldCheck } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useModuleIcons, useSettingsPages, type ModuleProps } from "../contributions.js";
import { CapabilityError } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { t } from "../i18n/zh-CN.js";
import { DiscoverPanel } from "./DiscoverPanel.js";
import { runExternalCommand } from "./run-command.js";

type PluginToggle = { id: string; enabled: boolean; expectedVersion: string; alsoEnabled?: string[]; alsoDisabled?: string[] };
const stringList = (value: unknown): string[] => Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];

type Filter = "all" | "enabled" | "disabled";

const TITLE: Record<string, string> = { installed: "插件中心", discover: "发现外部扩展", runtime: "插件运行时", permissions: "权限与依赖" };
const tone = (s: PluginStatus["runtimeState"]) => (s === "failed" ? "danger" : s === "active" ? "success" : "neutral");

/** 插件中心（原型 PluginCenterV3）：左侧资源列表（内置 / 外部）+ 详情；运行时与权限清单。启用 / 停用走统一生命周期，停用前列出会被一并停用的插件。 */
export function PluginCenterModule({ section, onSection, onNavigate }: ModuleProps) {
  const icons = useModuleIcons();
  const settingsPages = useSettingsPages();
  const settingsPageOf = (plugin: string) => settingsPages.find((p) => p.plugin === plugin);
  const engine = useEngine();
  const qc = useQueryClient();
  const list = useCapability<PluginStatus[]>("plugins.list", {});
  const [origin, setOrigin] = useState<"builtin" | "external">("builtin");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const cancelUninstall = useRef<HTMLButtonElement>(null);
  const uninstallPending = useRef(false);
  const [uninstalling, setUninstalling] = useState(false);
  const [uninstallError, setUninstallError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<PluginToggle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uninstall, setUninstall] = useState<{ id: string; title: string; erase: boolean } | null>(null);
  const [ran, setRan] = useState<string | null>(null);
  const commands = useCapability<{ pluginId: string; id: string; title: string }[]>("plugins.commands.list", {});
  const plugins = list.data ?? [];
  const refresh = () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === engine.vaultId });

  const byOrigin = useMemo(() => plugins.filter((p) => (origin === "builtin" ? p.origin === "builtin" : p.origin !== "builtin")), [plugins, origin]);
  const term = query.trim().toLowerCase();
  const visibleFor = (status: Filter) => byOrigin.filter((p) => (status === "all" || (status === "enabled" ? p.desiredEnabled : !p.desiredEnabled)) && `${p.title}${p.id}${p.description}`.toLowerCase().includes(term));
  const visible = visibleFor(filter);
  const current = visible.find((p) => p.id === selectedId) ?? visible[0] ?? null;
  const currentCommands = current && hasPluginContributions(current) ? (commands.data ?? []).filter(({ pluginId }) => pluginId === current.id) : [];
  const installedSection = section === "installed" || !TITLE[section];
  const counts = { builtin: plugins.filter((p) => p.origin === "builtin").length, external: plugins.filter((p) => p.origin !== "builtin").length };

  async function setEnabled(change: PluginToggle) {
    setError(null);
    setBusy(true);
    try {
      await engine.call("plugins.setEnabled", change, { write: true });
      setConfirm(null);
    } catch (error) {
      if (error instanceof CapabilityError && error.details?.["reason"] === "dependency-confirmation") {
        setConfirm({ ...change, alsoEnabled: stringList(error.details["alsoEnabled"]), alsoDisabled: stringList(error.details["alsoDisabled"]) });
      } else {
        setError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  function closeUninstall() {
    if (!uninstallPending.current) setUninstall(null);
  }
  async function submitUninstall() {
    if (!uninstall || uninstallPending.current) return;
    uninstallPending.current = true;
    setUninstalling(true);
    setUninstallError(null);
    try {
      await engine.call("plugins.uninstall", { id: uninstall.id, eraseData: uninstall.erase }, { write: true });
      setUninstall(null);
      setSelectedId(null);
      await refresh();
    } catch (e) {
      setUninstallError(e instanceof Error ? e.message : String(e));
    } finally {
      uninstallPending.current = false;
      setUninstalling(false);
    }
  }
  const toggle = ({ id, version }: PluginStatus, enabled: boolean) => void setEnabled({ id, enabled, expectedVersion: version });

  function renderPluginList(status: Filter) {
    const rows = status === filter ? visible : visibleFor(status);
    const selected = rows.find((p) => p.id === selectedId) ?? rows[0];
    const filtered = Boolean(term) || status !== "all";
    const icon = origin === "builtin" ? ShieldCheck : PackageOpen;
    if (list.isPending) return <p role="status">正在读取插件…</p>;
    if (list.isError)
      return (
        <div role="alert">
          <EmptyState
            icon={icon}
            title="无法读取插件"
            action={
              <Button controlSize="compact" onClick={() => void list.refetch()}>
                重试读取
              </Button>
            }
          />
        </div>
      );
    return (
      <div className="hu-resource-list shell-system-resource-list">
        {rows.map((p) => (
          <button key={p.id} type="button" className={`shell-plugin-list-row ${p.id === selected?.id ? "active" : ""}`} data-testid="plugin-row" data-plugin={p.id} onClick={() => setSelectedId(p.id)}>
            <span className="shell-plugin-mini-icon">{icons[p.id] ?? <Blocks size={17} aria-hidden />}</span>
            <span className="hu-flex-fill">
              <strong>{p.title}</strong>
              <small>{p.id}</small>
            </span>
            <span className={`shell-tiny-status ${p.runtimeState === "active" ? "on" : p.runtimeState === "failed" ? "failed" : ""}`} aria-label={t.plugins.states[p.runtimeState]} />
          </button>
        ))}
        {rows.length === 0 ? (
          <EmptyState
            icon={icon}
            title={filtered ? "没有匹配的插件" : origin === "external" ? "尚未安装外部扩展" : "没有内置插件"}
            action={
              filtered ? (
                <Button
                  controlSize="compact"
                  variant="ghost"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                    searchRef.current?.focus();
                  }}
                >
                  清除筛选
                </Button>
              ) : null
            }
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="hu-module-layout shell-system-layout shell-plugin-v3" data-testid="plugin-center">
      <aside className="hu-resource-pane">
        <div className="hu-resource-head">
          <span>插件与扩展</span>
          <Badge>{plugins.length}</Badge>
        </div>
        <Segmented<"builtin" | "external">
          className="shell-plugin-origin-tabs"
          label="插件来源"
          value={origin}
          options={[
            { value: "builtin", label: `内置 ${counts.builtin}`, icon: ShieldCheck },
            { value: "external", label: `外部 ${counts.external}`, icon: PackageOpen },
          ]}
          onChange={(next) => {
            setOrigin(next);
            setQuery("");
            setFilter("all");
          }}
        />
        <div className="hu-system-pane-search" data-control-toolbar="">
          <SearchBox inputRef={searchRef} value={query} onChange={setQuery} placeholder={origin === "builtin" ? "搜索内置功能…" : "搜索外部扩展…"} />
        </div>
        {installedSection ? (
          <SwipeCategoryBar<Filter>
            label="状态筛选"
            barClassName="shell-plugin-filter-row"
            value={filter}
            onChange={setFilter}
            categories={[
              { value: "all", label: "全部" },
              { value: "enabled", label: "已启用" },
              { value: "disabled", label: "已停用" },
            ]}
            renderPanel={renderPluginList}
          />
        ) : (
          renderPluginList(filter)
        )}
        <div className="shell-resource-footer">
          <ShieldCheck size={13} aria-hidden />
          <span>{origin === "builtin" ? "随应用交付 · 可停用，不可卸载" : "独立安装 · 可停用与卸载"}</span>
        </div>
      </aside>
      <div className="hu-view-content">
        <PageHead
          title={TITLE[section] ?? "插件中心"}
          description={section === "discover" ? "扩展在独立进程里运行，只能调用你授权的 Huhu 能力。卸载默认保留扩展数据。" : "内置功能随应用交付，外部扩展独立管理。两类插件均使用统一的权限与生命周期。"}
          actions={
            <>
              <Button icon={RefreshCw} controlSize="compact" onClick={() => void refresh()}>
                刷新
              </Button>
              {section !== "discover" ? (
                <Button variant="primary" icon={PackageOpen} data-testid="plugin-discover-open" onClick={() => onSection("discover")}>
                  发现插件
                </Button>
              ) : null}
            </>
          }
        />
        <div className="shell-system-scroll hu-scroll">
          {error ? (
            <div role="alert" className="hu-callout danger">
              <p>{error}</p>
            </div>
          ) : null}
          <CrossfadeSwitch
            activeKey={TITLE[section] ? section : "installed"}
            paneClassName="hu-stack"
            panes={[
              {
                key: TITLE[section] ? section : "installed",
                node:
                  section === "discover" ? (
                    <DiscoverPanel
                      onInstalled={(id) => {
                        setOrigin("external");
                        setSelectedId(id);
                        onSection("installed");
                      }}
                    />
                  ) : section === "runtime" ? (
                    <>
                      <div className="shell-metric-grid">
                        <div>
                          <strong>{counts.builtin}</strong>
                          <span>内置功能</span>
                        </div>
                        <div>
                          <strong>{counts.external}</strong>
                          <span>已安装外部扩展</span>
                        </div>
                        <div>
                          <strong>{plugins.filter((p) => p.runtimeState === "active").length}</strong>
                          <span>活动插件</span>
                        </div>
                        <div>
                          <strong>{plugins.filter((p) => p.runtimeState === "failed").length}</strong>
                          <span>隔离故障</span>
                        </div>
                      </div>
                      <section className="hu-panel-frame shell-system-section">
                        <div className="shell-card-head">
                          <h2>生命周期与服务租约</h2>
                          <Badge>内部运行时不作为独立终端模块</Badge>
                        </div>
                        <DataTable
                          label="插件生命周期"
                          rows={plugins}
                          rowKey={(p) => p.id}
                          rowTestId="plugin-lifecycle-row"
                          columns={[
                            { id: "title", header: "插件", width: 200, cell: (p) => <strong>{p.title}</strong> },
                            { id: "origin", header: "来源", width: 90, cell: (p) => (p.origin === "builtin" ? "内置" : "外部") },
                            { id: "state", header: "状态", width: 120, cell: (p) => <Badge tone={tone(p.runtimeState)}>{t.plugins.states[p.runtimeState]}</Badge> },
                            { id: "contrib", header: "贡献", width: 100, cell: (p) => (p.runtimeState === "active" ? "已注册" : "已撤销") },
                            {
                              id: "action",
                              header: "操作",
                              width: 140,
                              cell: (p) =>
                                p.runtimeState === "failed" ? (
                                  <Button variant="ghost" disabled={busy} onClick={() => void toggle(p, true)}>
                                    重试恢复
                                  </Button>
                                ) : null,
                            },
                          ]}
                        />
                      </section>
                    </>
                  ) : section === "permissions" ? (
                    <>
                      <div className="hu-callout">
                        <ShieldCheck size={18} aria-hidden />
                        <p>内置与外部插件使用同一授权检查。停用插件会撤销它的视图、命令和对外能力。</p>
                      </div>
                      <section className="hu-panel-frame shell-system-section">
                        <div className="shell-card-head">
                          <h2>权限与依赖清单</h2>
                        </div>
                        <DataTable
                          label="权限与依赖清单"
                          rows={plugins}
                          rowKey={(p) => p.id}
                          rowTestId="plugin-permission-row"
                          columns={[
                            {
                              id: "title",
                              header: "插件 / 来源",
                              width: 220,
                              cell: (p) => (
                                <>
                                  {p.title}
                                  <div className="small muted">{p.origin === "builtin" ? "内置功能" : "外部扩展"}</div>
                                </>
                              ),
                            },
                            {
                              id: "permissions",
                              header: "请求权限",
                              width: 360,
                              cell: (p) => <div className="shell-permission-tags">{p.permissions.length ? p.permissions.map((x) => <code key={x}>{x}</code>) : <span className="muted">无</span>}</div>,
                            },
                            { id: "deps", header: "依赖", width: 160, cell: (p) => p.dependsOn.join(", ") || "无" },
                            { id: "state", header: "状态", width: 120, cell: (p) => <Badge tone={tone(p.runtimeState)}>{t.plugins.states[p.runtimeState]}</Badge> },
                          ]}
                        />
                      </section>
                    </>
                  ) : (
                    <>
                      <p className="small muted">
                        {origin === "builtin" ? "内置功能" : "外部扩展"} · {visible.length} 项
                      </p>
                      {current ? (
                        <article className="hu-card" data-testid="plugin-detail">
                          <div className="hu-plugin-detail-top">
                            <span className="shell-plugin-hero-icon">{icons[current.id] ?? <Blocks size={28} aria-hidden />}</span>
                            <div className="hu-flex-fill">
                              <div className="row">
                                <h1>{current.title}</h1>
                                <Badge>{current.origin === "builtin" ? "内置功能" : "外部扩展"}</Badge>
                                <Badge tone={tone(current.runtimeState)}>{t.plugins.states[current.runtimeState]}</Badge>
                              </div>
                              <p>{current.description}</p>
                              <div className="shell-plugin-meta">
                                <code>@huhu/plugin-{current.id}</code>
                                <span>v{current.version}</span>
                                <span>{current.origin === "builtin" ? "随应用交付与更新" : "用户扩展目录"}</span>
                              </div>
                              {current.error ? <p className="hu-field-error">{current.error}</p> : null}
                            </div>
                            <ChoiceSwitch checked={current.desiredEnabled} disabled={busy || current.reasonCode === "invalid-manifest"} label={`${current.desiredEnabled ? t.plugins.disable : t.plugins.enable} ${current.title}`} onChange={(on) => toggle(current, on)} />
                          </div>
                          <div className="hu-plugin-detail-actions" data-control-toolbar="">
                            {hasPluginContributions(current) && (current.contributes?.modules.length ?? 0) > 0 && onNavigate ? (
                              <Button icon={ExternalLink} controlSize="compact" data-testid="plugin-open" onClick={() => onNavigate(current.contributes!.modules[0]!)}>
                                打开 {current.title}
                              </Button>
                            ) : null}
                            {hasPluginContributions(current) && settingsPageOf(current.id) && onNavigate ? (
                              <Button icon={Settings2} controlSize="compact" data-testid="plugin-settings" onClick={() => onNavigate("settings", settingsPageOf(current.id)!.id)}>
                                插件设置
                              </Button>
                            ) : null}
                            <div className="hu-flex-fill" />
                            {current.origin === "builtin" ? (
                              <span className="shell-plugin-bundled-note">
                                <Lock size={13} aria-hidden /> 内置功能不可卸载
                              </span>
                            ) : (
                              <Button
                                variant="danger"
                                data-testid="plugin-uninstall"
                                disabled={uninstalling}
                                onClick={() => {
                                  setUninstallError(null);
                                  setUninstall({ id: current.id, title: current.title, erase: false });
                                }}
                              >
                                卸载扩展
                              </Button>
                            )}
                          </div>
                          <div className="shell-plugin-detail-body">
                            <div className="shell-plugin-origin-explainer">
                              <Info size={17} aria-hidden />
                              <div>
                                <strong>{current.origin === "builtin" ? "内置功能" : "外部扩展"}</strong>
                                <p>{current.origin === "builtin" ? "随应用一起交付，使用与外部扩展相同的权限与生命周期；可停用，不可卸载。" : "独立安装在用户扩展目录，可停用与卸载；业务数据与配置在卸载后保留。"}</p>
                              </div>
                            </div>
                            <div>
                              <h3>贡献到工作台</h3>
                              <div className="shell-contribution-grid">
                                <div>
                                  <Monitor size={17} aria-hidden />
                                  <strong>界面</strong>
                                  <small>视图、菜单与设置</small>
                                </div>
                                <div>
                                  <Command size={17} aria-hidden />
                                  <strong>命令</strong>
                                  <small>统一命令入口</small>
                                </div>
                                <div>
                                  <Plug size={17} aria-hidden />
                                  <strong>能力</strong>
                                  <small>受控应用服务</small>
                                </div>
                              </div>
                            </div>
                            {current.origin !== "builtin" ? (
                              <div data-testid="plugin-commands">
                                <h3>扩展命令</h3>
                                {currentCommands.length === 0 ? <p className="muted">{hasPluginContributions(current) ? "这个扩展没有可运行的命令。" : "启用后可运行它的命令。"}</p> : null}
                                {currentCommands.map((c) => (
                                  <div key={c.id} className="row">
                                    <span className="hu-flex-fill">{c.title}</span>
                                    <Button
                                      data-testid="plugin-command-run"
                                      onClick={() =>
                                        void runExternalCommand(engine, c)
                                          .then((m) => (setRan(m), setError(null), refresh()))
                                          .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
                                      }
                                    >
                                      运行
                                    </Button>
                                  </div>
                                ))}
                                {ran ? (
                                  <p role="status" className="small muted" data-testid="plugin-command-result">
                                    {ran}
                                  </p>
                                ) : null}
                              </div>
                            ) : null}
                            <div data-testid="plugin-capabilities">
                              <h3>已注册能力 · {current.contributes?.capabilities.length ?? 0}</h3>
                              <div className="shell-permission-tags">{(current.contributes?.capabilities ?? []).length ? current.contributes!.capabilities.map((c) => <code key={c}>{c}</code>) : <span className="muted">无</span>}</div>
                            </div>
                            <div className="hu-field-grid">
                              <div>
                                <h3>依赖与生命周期</h3>
                                <p>{current.dependsOn.length ? `依赖：${current.dependsOn.join("、")}。` : "无其他业务插件依赖。"} 停用后释放所属租约与贡献。</p>
                              </div>
                              <div>
                                <h3>请求权限</h3>
                                <div className="shell-permission-tags">{current.permissions.length ? current.permissions.map((x) => <code key={x}>{x}</code>) : <span className="muted">无</span>}</div>
                              </div>
                            </div>
                          </div>
                        </article>
                      ) : (
                        <EmptyState
                          icon={origin === "builtin" ? ShieldCheck : PackageOpen}
                          title={query ? "未找到匹配结果" : origin === "external" ? "让工作台按需生长" : "此筛选下没有插件"}
                          hint={origin === "external" ? "外部扩展的安装与托管尚未开放。" : "修改搜索或状态筛选。"}
                        />
                      )}
                      <div className="hu-callout shell-system-note">
                        <Info size={17} aria-hidden />
                        <p>内置与外部是交付来源；启用、停用和故障是运行状态。列表发现和实际调用都会检查模块状态。</p>
                      </div>
                    </>
                  ),
              },
            ]}
          />
        </div>
      </div>
      {uninstall ? (
        <Dialog
          open
          title={`卸载「${uninstall.title}」？`}
          description="扩展包会被删除；它保存的数据默认保留，重新安装后可继续使用。"
          error={uninstallError}
          busy={uninstalling}
          testId="plugin-uninstall-dialog"
          initialFocusRef={cancelUninstall}
          onClose={closeUninstall}
          actions={
            <>
              <Button ref={cancelUninstall} disabled={uninstalling} onClick={closeUninstall}>
                取消
              </Button>
              <Button variant="danger" data-testid="plugin-uninstall-confirm" loading={uninstalling} onClick={() => void submitUninstall()}>
                卸载
              </Button>
            </>
          }
        >
          <label className="shell-knowledge-inline-check">
            <input
              type="checkbox"
              checked={uninstall.erase}
              disabled={uninstalling}
              onChange={(e) => {
                if (!uninstallPending.current) setUninstall({ ...uninstall, erase: e.target.checked });
              }}
            />
            同时擦除扩展数据（不可恢复）
          </label>
        </Dialog>
      ) : null}
      {confirm ? (
        <Dialog
          open
          title={confirm.enabled ? "确认同时启用依赖" : t.plugins.confirmTitle}
          onClose={() => setConfirm(null)}
          error={error}
          testId="plugin-confirm"
          actions={
            <>
              <Button autoFocus onClick={() => setConfirm(null)}>
                {t.plugins.cancel}
              </Button>
              <Button variant="danger" disabled={busy} onClick={() => void setEnabled(confirm)}>
                {confirm.enabled ? t.plugins.enable : t.plugins.disable}
              </Button>
            </>
          }
        >
          <p className="hu-confirm-description">{confirm.enabled ? `将一并启用：${confirm.alsoEnabled?.join("、")}` : t.plugins.confirmBody(confirm.alsoDisabled ?? [])}</p>
        </Dialog>
      ) : null}
    </div>
  );
}
