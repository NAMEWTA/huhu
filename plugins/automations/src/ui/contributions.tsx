import type { ComponentProps, ComponentType } from "react";
import { PluginManifestSchema } from "@huhu/contracts";
import { defineHomeWidgetContribution, type ModuleContribution, type SettingsPageContribution } from "@huhu/workbench";
import { Workflow } from "lucide-react";
import manifest from "../../huhu-plugin.json" with { type: "json" };
import { automationSummaryWidget } from "../shared/home-widget.js";
import { t } from "./i18n.js";

export function createAutomationsContributions(views: {
  AutomationsModule: ComponentType<ComponentProps<typeof import("./AutomationsModule.js").AutomationsModule>>;
  AutomationHomeWidget: ComponentType<ComponentProps<typeof import("./AutomationHomeWidget.js").AutomationHomeWidget>>;
  AutomaticRunSettings: ComponentType<ComponentProps<typeof import("./AutomaticRunControl.js").AutomaticRunSettings>>;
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
