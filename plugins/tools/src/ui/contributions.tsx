import type { ModuleContribution, ModuleProps } from "@huhu/workbench";
import { Wrench } from "lucide-react";
import type { ComponentType } from "react";

export function createToolsContributions(component: ComponentType<ModuleProps>): { modules: ModuleContribution[] } {
  return {
    modules: [
      {
        id: "tools",
        plugin: "tools",
        title: "工具",
        group: "primary",
        order: 85,
        icon: <Wrench size={18} aria-hidden />,
        component,
      },
    ],
  };
}
