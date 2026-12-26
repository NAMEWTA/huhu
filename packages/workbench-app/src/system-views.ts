import { deferredUi } from "@huhu/ui/deferred";
import { systemSettingsPages } from "@huhu/workbench";
import { withFeatureSkin } from "./feature-skin.js";

export const HealthModule = deferredUi("健康中心", () =>
  withFeatureSkin("system", import("@huhu/workbench/health-module")).then(({ HealthModule }) => HealthModule),
).component;
export const GatewayModule = deferredUi("能力网关", () =>
  withFeatureSkin("gateway", import("@huhu/workbench/gateway-module")).then(({ GatewayModule }) => GatewayModule),
).component;
export const PluginCenterModule = deferredUi("插件中心", () =>
  withFeatureSkin("plugins", import("@huhu/workbench/plugin-center-module")).then(
    ({ PluginCenterModule }) => PluginCenterModule,
  ),
).component;
export const SettingsModule = deferredUi("设置", () =>
  withFeatureSkin("settings", import("@huhu/workbench/settings-module")).then(({ SettingsModule }) => SettingsModule),
).component;
export const SshHostGrants = deferredUi("SSH 主机授权", () =>
  import("@huhu/workbench/ssh-host-grants").then(({ SshHostGrants }) => SshHostGrants),
).component;
export const systemPages = systemSettingsPages({
  AppearancePage: deferredUi("外观", () =>
    import("@huhu/workbench/settings-appearance").then(({ AppearancePage }) => AppearancePage),
  ).component,
  VaultPage: deferredUi("当前资料库", () => import("@huhu/workbench/settings-vault").then(({ VaultPage }) => VaultPage))
    .component,
  EditorPage: deferredUi("编辑器", () => import("@huhu/workbench/settings-editor").then(({ EditorPage }) => EditorPage))
    .component,
  DateTimePage: deferredUi("日期与时间", () =>
    import("@huhu/workbench/settings-date-time").then(({ DateTimePage }) => DateTimePage),
  ).component,
  ShortcutsPage: deferredUi("快捷键", () =>
    import("@huhu/workbench/settings-shortcuts").then(({ ShortcutsPage }) => ShortcutsPage),
  ).component,
  HostAccessPage: deferredUi("网页与远程访问", () =>
    import("@huhu/workbench/settings-host-access").then(({ HostAccessPage }) => HostAccessPage),
  ).component,
  StoragePage: deferredUi("数据与存储", () =>
    import("@huhu/workbench/settings-storage").then(({ StoragePage }) => StoragePage),
  ).component,
  AboutPage: deferredUi("关于", () => import("@huhu/workbench/settings-about").then(({ AboutPage }) => AboutPage))
    .component,
});
