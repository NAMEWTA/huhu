import { GatewayModule, type GatewayMcpProps, type ModuleContribution, type createUiStore } from "@huhu/workbench";
import { Network } from "lucide-react";
import { lazy, Suspense } from "react";

const Section = lazy(() => import("./McpSection.js").then(({ McpSection }) => ({ default: McpSection })));

export function McpGatewaySection(props: GatewayMcpProps) {
  return (
    <Suspense
      fallback={
        <p role="status" className="hu-hint-text">
          正在加载 MCP 管理…
        </p>
      }
    >
      <Section {...props} />
    </Suspense>
  );
}

export function createMcpContributions(ui: ReturnType<typeof createUiStore>): { modules: ModuleContribution[] } {
  return {
    modules: [
      {
        id: "mcp",
        plugin: "mcp",
        title: "MCP 管理",
        group: "primary",
        order: 90,
        icon: <Network size={18} aria-hidden />,
        component: (props) => <GatewayModule {...props} ui={ui} section="mcp" McpSection={McpGatewaySection} />,
      },
    ],
  };
}
