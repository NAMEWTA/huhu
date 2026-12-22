import { PageHead } from "@huhu/ui";
import type { ContributionRegistry, ModuleContribution, ModuleProps } from "@huhu/workbench";
import { Network } from "lucide-react";
import { lazy, Suspense } from "react";

const Section = lazy(() => import("./McpSection.js").then(({ McpSection }) => ({ default: McpSection })));

function McpModule(props: ModuleProps & { registry: ContributionRegistry }) {
  return (
    <div className="hu-module-layout" data-testid="mcp-module">
      <div className="hu-view-content">
        <PageHead title="HUHU MCP 服务" />
        <div className="hu-scroll hu-page-gutter">
          <div className="hu-stack">
            <Suspense
              fallback={
                <p role="status" className="hu-hint-text">
                  正在加载 MCP 管理…
                </p>
              }
            >
              <Section {...props} />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  );
}

export function createMcpContributions(registry: ContributionRegistry): { modules: ModuleContribution[] } {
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
