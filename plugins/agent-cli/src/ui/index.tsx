import "./agent-cli.css";
import "./workbench-tools.css";
import { PluginManifestSchema } from "@huhu/contracts";
import { defineHomeWidgetContribution, type CommandContribution, type ModuleContribution, type SettingsPageContribution } from "@huhu/workbench";
import { SquareTerminal } from "lucide-react";
import { AgentCliModule } from "./AgentCliModule.js";
import { AgentSettingsPage } from "./AgentSettingsPage.js";
import manifest from "../../huhu-plugin.json" with { type: "json" };
import { agentEntryHomeWidget } from "../shared/home-widget.js";
import { AgentEntryHomeWidget } from "./HomeWidget.js";
import { requestWorkbenchCommand, type WorkbenchCommandRequest } from "./workbench-command.js";
import { t } from "./i18n.js";

export function createAgentCliContributions(open?: () => boolean | void | Promise<boolean | void>) {
  const commands: [WorkbenchCommandRequest, string][] = [
    ["search", "转到 Agent 或工作区"],
    ["history", "打开 Agent 会话历史"],
    ["files", "打开 Agent 工作区文件"],
    ["changes", "打开 Agent 工作区变更"],
    ["commands", "打开 Agent 工作台命令"],
  ];
  return {
  modules: [{ id: "agent-cli", plugin: "agent-cli", title: t.title, group: "execution", order: 10, icon: <SquareTerminal size={18} aria-hidden />, component: AgentCliModule }] satisfies ModuleContribution[],
  settingsPages: [{ id: "agent-cli", plugin: "agent-cli", title: "智能体", icon: <SquareTerminal size={16} aria-hidden />, order: 40, component: AgentSettingsPage }] satisfies SettingsPageContribution[],
  homeWidgets: [defineHomeWidgetContribution(agentEntryHomeWidget, 13, AgentEntryHomeWidget)],
    homeWidgetSource: PluginManifestSchema.parse(manifest),
    commands: commands.map(([command, title]) => ({
      id: `agent-cli.${command}`, plugin: "agent-cli", title, run: () => { void requestWorkbenchCommand(command, open); },
    })) satisfies CommandContribution[],
  };
}

export const contributions = createAgentCliContributions();
