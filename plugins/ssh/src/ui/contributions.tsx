import { PluginManifestSchema } from "@huhu/contracts";
import {
  defineHomeWidgetContribution,
  type HomeWidgetContribution,
  type ModuleContribution,
  type SettingsPageContribution,
} from "@huhu/workbench";
import { Server, Settings2 } from "lucide-react";
import manifest from "../../huhu-plugin.json" with { type: "json" };
import { sshHostsWidget } from "../shared/index.js";
import { t } from "./i18n.js";

export function createSshContributions(views: {
  SshModule: ModuleContribution["component"];
  SshHomeWidget: HomeWidgetContribution["component"];
  SshHomeWidgetConfig: NonNullable<HomeWidgetContribution["configure"]>;
  SshSettingsPage: SettingsPageContribution["component"];
}) {
  const { SshModule, SshHomeWidget, SshHomeWidgetConfig, SshSettingsPage } = views;
  return {
    modules: [
      {
        id: "ssh",
        plugin: "ssh",
        title: t.title,
        group: "execution",
        order: 20,
        icon: <Server size={18} aria-hidden />,
        component: SshModule,
      },
    ] satisfies ModuleContribution[],
    homeWidgets: [defineHomeWidgetContribution(sshHostsWidget, 20, SshHomeWidget, SshHomeWidgetConfig)],
    homeWidgetSource: PluginManifestSchema.parse(manifest),
    settingsPages: [
      {
        id: "ssh",
        plugin: "ssh",
        title: "SSH 设置",
        icon: <Settings2 size={16} aria-hidden />,
        order: 35,
        component: SshSettingsPage,
      },
    ] satisfies SettingsPageContribution[],
  };
}
