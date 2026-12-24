import type { ComponentProps, ComponentType } from "react";
import type { EngineClient, CommandContribution, ModuleContribution, SettingsPageContribution } from "@huhu/workbench";
import { lockCurrentSafe } from "./useSafeStatus.js";
import { History, KeyRound, ShieldCheck } from "lucide-react";
import { t } from "./i18n.js";

export function createSafeContributions(
  getEngine: () => EngineClient | null,
  views: {
    SafeModule: ComponentType<ComponentProps<typeof import("./SafeModule.js").SafeModule>>;
    SafeSettingsPage: ComponentType<ComponentProps<typeof import("./SafeSettingsPage.js").SafeSettingsPage>>;
  },
): {
  modules: ModuleContribution[];
  settingsPages: SettingsPageContribution[];
  commands: CommandContribution[];
} {
  const { SafeModule, SafeSettingsPage } = views;
  return {
    commands: [
      { id: "safe.lock", plugin: "safe", title: "立即锁定保险箱", run: () => void lockCurrentSafe(getEngine) },
    ],
    modules: [
      {
        id: "safe",
        plugin: "safe",
        title: t.title,
        group: "system",
        order: 30,
        icon: <ShieldCheck size={18} aria-hidden />,
        nav: "tabs",
        sections: [
          { id: "all", label: "凭据", tabIcon: KeyRound },
          { id: "audit", label: "访问记录", tabIcon: History },
        ],
        description: "凭据引用、锁定与访问记录",
        component: SafeModule,
      },
    ],
    settingsPages: [
      {
        id: "safe",
        plugin: "safe",
        title: "保险箱",
        icon: <ShieldCheck size={16} aria-hidden />,
        order: 20,
        component: SafeSettingsPage,
      },
    ],
  };
}
