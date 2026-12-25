import type { ContributionRegistry, ModuleContribution } from "@huhu/workbench";
import { Network } from "lucide-react";

export function createMcpContributions(
  registry: ContributionRegistry,
  McpModule: typeof import("./index.js").McpModule,
): { modules: ModuleContribution[] } {
  return {
    modules: [
      {
        id: "mcp",
        plugin: "mcp",
        title: "MCP 管理",
        group: "primary",
        order: 90,
        icon: <Network size={18} aria-hidden />,
        component: (props) => <McpModule {...props} registry={registry} />,
      },
    ],
  };
}
