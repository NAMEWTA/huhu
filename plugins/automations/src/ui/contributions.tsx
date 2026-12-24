import { PluginManifestSchema } from "@huhu/contracts";
import {
  defineHomeWidgetContribution,
  type HomeWidgetContribution,
  type ModuleContribution,
  type SettingsPageContribution,
} from "@huhu/workbench";
import { Workflow } from "lucide-react";
import manifest from "../../huhu-plugin.json" with { type: "json" };
import { automationSummaryWidget } from "../shared/home-widget.js";
import { t } from "./i18n.js";

export function createAutomationsContributions(views: {
  AutomationsModule: ModuleContribution["component"];
  AutomationHomeWidget: HomeWidgetContribution["component"];
  AutomaticRunSettings: SettingsPageContribution["component"];
}) {
  const { AutomationsModule, AutomationHomeWidget, AutomaticRunSettings } = views;
  return {
    modules: [
      {
        id: "automations",
        plugin: "automations",
        title: t.title,
        group: "execution",
        order: 30,
        icon: <Workflow size={18} aria-hidden />,
        component: AutomationsModule,
      },
    ] satisfies ModuleContribution[],
    homeWidgets: [defineHomeWidgetContribution(automationSummaryWidget, 40, AutomationHomeWidget)],
    homeWidgetSource: PluginManifestSchema.parse(manifest),
    settingsPages: [
      {
        id: "automations",
        plugin: "automations",
        title: t.title,
        icon: <Workflow size={16} aria-hidden />,
        order: 45,
        component: AutomaticRunSettings,
      },
    ] satisfies SettingsPageContribution[],
  };
}
