import { PageHead } from "@huhu/ui";
import type { ContributionRegistry, ModuleProps } from "@huhu/workbench";

import { McpSection } from "./McpSection.js";

export function McpModule(props: ModuleProps & { registry: ContributionRegistry }) {
  return (
    <div className="hu-module-layout" data-testid="mcp-module">
      <div className="hu-view-content">
        <PageHead title="HUHU MCP 服务" />
        <div className="hu-scroll hu-page-gutter">
          <div className="hu-stack">
            <McpSection {...props} />
          </div>
        </div>
      </div>
    </div>
  );
}
