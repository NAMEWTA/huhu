import { hasPluginContributions, type CapabilityCatalogEntry, type PluginStatus } from "@huhu/contracts";
import { Banner, Button, IconButton, KeyValueGrid, type KeyValueItem } from "@huhu/ui";
import { Blocks, ExternalLink, RotateCcw, Settings2 } from "lucide-react";
import type { ReactNode } from "react";
import type { ModuleProps, SettingsPageContribution } from "../contributions.js";
import { PluginCenterSwitch } from "./PluginCenterSwitch.js";
import { reasonText, RuntimeBadge, stateLabel } from "./PluginCenterStatus.js";
import type { ExternalCommandRef } from "./run-command.js";
import { requiresTrust, type PluginCenterActions, type PluginCenterRead } from "./usePluginCenterActions.js";
import { useEngine } from "../engine-client/react.js";
import { catalogReturn } from "./capability-link.js";

function toolAvailability(entry?: CapabilityCatalogEntry) {
  if (!entry) return "未核实";
  if (!entry.exposable) return "不可对外开放";
  if (entry.selected === null) return "未确认授权";
  if (!entry.selected) return "未开放";
  if (entry.exposed) return "已选择开放，主体授权须另行核实";
  return "已选择开放，当前不可用";
}

type Props = {
  plugin: PluginStatus;
  plugins: PluginStatus[];
  icons: Record<string, ReactNode>;
  settingsPages: SettingsPageContribution[];
  commands: PluginCenterRead<ExternalCommandRef[]>;
  catalog: PluginCenterRead<CapabilityCatalogEntry[]>;
  titleOf(id: string): string;
  onNavigate: ModuleProps["onNavigate"];
  headingRef(node: HTMLHeadingElement | null): void;
  busy: boolean;
  writeBlocked: boolean;
  cannotChange: PluginCenterActions["cannotChange"];
  start: PluginCenterActions["start"];
  openUninstall: PluginCenterActions["openUninstall"];
  runCommand: PluginCenterActions["runCommand"];
};

export function PluginCenterDetail({
  plugin,
  plugins,
  icons,
  settingsPages,
  commands,
  catalog,
  titleOf,
  onNavigate,
  headingRef,
  busy,
  writeBlocked,
  cannotChange,
  start,
  openUninstall,
  runCommand,
}: Props) {
  const engine = useEngine();
  const canInspect = plugins.some(
    (p) => p.id === "mcp" && p.contributes.modules.includes("mcp") && hasPluginContributions(p),
  );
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
  const details: KeyValueItem[] = [
    { label: "生效范围", value: "当前资料库" },
    { label: "目标状态", value: plugin.desiredEnabled ? "已启用" : "已停用" },
    { label: "运行状态", value: stateLabel(plugin) },
    { label: "选择来源", value: plugin.selectionSource === "user" ? "用户选择" : "插件默认" },
    { label: "激活时机", value: plugin.activation === "on-demand" ? "首次使用时" : "打开资料库时" },
    { label: "所需插件", value: plugin.dependsOn.map(titleOf).join("、") || "无" },
    { label: "可选依赖", value: plugin.optionalDeps?.map(titleOf).join("、") || "无" },
    ...(external
      ? [
          {
            label: "本机信任",
            value: trust ? "需重新核对" : plugin.runtimeState === "active" ? "已核对当前包" : "启动时核对",
          },
        ]
      : []),
  ];
  return (
    <>
      <article className="hu-card shell-plugin-center-card" data-testid="plugin-detail">
        <div className="shell-plugin-center-summary">
          <span className="shell-plugin-hero-icon">{icons[plugin.id] ?? <Blocks size={24} aria-hidden />}</span>
          <div className="hu-flex-fill">
            <h2 ref={headingRef} tabIndex={-1}>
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
          <PluginCenterSwitch
            key={plugin.id}
            label="在此资料库启用"
            checked={plugin.desiredEnabled}
            disabled={blocked}
            onChange={(enabled, trigger) => start(plugin, trigger, enabled)}
          />
        </div>
        <div className="shell-plugin-center-reason" data-testid="plugin-runtime-reason" data-reason={plugin.reasonCode}>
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
            <Button icon={Settings2} data-testid="plugin-settings" onClick={() => onNavigate("settings", settings.id)}>
              插件设置
            </Button>
          )}
          {external && (
            <Button
              variant="danger"
              data-testid="plugin-uninstall"
              disabled={busy || writeBlocked}
              onClick={(event) => openUninstall(plugin, event.currentTarget)}
            >
              卸载扩展
            </Button>
          )}
        </div>
      </article>
      <section className="hu-card shell-plugin-center-card" data-testid="plugin-permissions-runtime">
        <h2>权限与运行</h2>
        <KeyValueGrid items={details} />
        <dl className="hu-key-value-grid" data-testid="plugin-required-permissions">
          <div>
            <dt>所需权限</dt>
            <dd>
              <span>
                {plugin.permissions.length
                  ? plugin.permissions.map((permission) => <code key={permission}>{permission}</code>)
                  : external
                    ? "无"
                    : "内置清单"}
              </span>
            </dd>
          </div>
        </dl>
        {commandList.length > 0 && (
          <div data-testid="plugin-commands">
            <h3>扩展命令</h3>
            {commandList.map((command) => (
              <div className="shell-plugin-center-command" key={command.id}>
                <span>{command.title}</span>
                <Button data-testid="plugin-command-run" disabled={busy} onClick={() => runCommand(command)}>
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

              return (
                <div className="shell-plugin-capability" key={name}>
                  <code>{name}</code>
                  <span>{toolAvailability(entry)}</span>
                  {canInspect && onNavigate && entry?.exposable && (
                    <IconButton
                      icon={ExternalLink}
                      label={`在能力目录核对 ${name}`}
                      title={`在能力目录核对 ${name}`}
                      onClick={() => {
                        catalogReturn.set(engine, name);
                        onNavigate("mcp");
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : null}
      </section>
    </>
  );
}
