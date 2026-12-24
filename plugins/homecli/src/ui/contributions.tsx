import type { ComponentProps, ComponentType } from "react";
import { PluginManifestSchema } from "@huhu/contracts";
import {
  defineHomeWidgetContribution,
  type CommandContribution,
  type ModuleContribution,
  type SettingsPageContribution,
} from "@huhu/workbench";
import { Bot, SquareTerminal } from "lucide-react";
import manifest from "../../huhu-plugin.json" with { type: "json" };
import { homecliEntryHomeWidget } from "../shared/home-widget.js";
import {
  discardInvalidWorkbenchCommand,
  requestWorkbenchCommand,
  type WorkbenchCommandRequest,
} from "./workbench-command.js";
import { t } from "./i18n.js";

export function createHomecliContributions(
  open: (() => boolean | void | Promise<boolean | void>) | undefined,
  views: {
    HomecliModule: ComponentType<ComponentProps<typeof import("./HomecliModule.js").HomecliModule>>;
    HomecliEntryHomeWidget: ComponentType<ComponentProps<typeof import("./HomeWidget.js").HomecliEntryHomeWidget>>;
    HomecliSettingsPage: ComponentType<ComponentProps<typeof import("./HomecliSettingsPage.js").HomecliSettingsPage>>;
  },
  capture: () => () => boolean,
) {
  const { HomecliModule, HomecliEntryHomeWidget, HomecliSettingsPage } = views;
  const commands: [WorkbenchCommandRequest, string][] = [
    ["search", "转到 Agent 或工作区"],
    ["history", "打开 Agent 会话历史"],
    ["files", "打开 Agent 工作区文件"],
    ["changes", "打开 Agent 工作区变更"],
    ["commands", "打开 Agent 工作台命令"],
  ];
  return {
    discardPending: discardInvalidWorkbenchCommand,
    modules: [
      {
        id: "homecli",
        plugin: "homecli",
        title: t.title,
        group: "execution",
        order: 10,
        icon: <SquareTerminal size={18} aria-hidden />,
        component: HomecliModule,
      },
    ] satisfies ModuleContribution[],
    settingsPages: [
      {
        id: "homecli",
        plugin: "homecli",
        title: "智能体",
        icon: <Bot size={16} aria-hidden />,
        order: 40,
        component: HomecliSettingsPage,
      },
    ] satisfies SettingsPageContribution[],
    homeWidgets: [defineHomeWidgetContribution(homecliEntryHomeWidget, 13, HomecliEntryHomeWidget)],
    homeWidgetSource: PluginManifestSchema.parse(manifest),
    commands: commands.map(([command, title]) => ({
      id: `homecli.${command}`,
      plugin: "homecli",
      title,
      run: () => {
        void requestWorkbenchCommand(command, open, capture());
      },
    })) satisfies CommandContribution[],
  };
}
