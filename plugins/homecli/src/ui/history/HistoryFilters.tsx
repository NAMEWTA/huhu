import { EntryInput } from "@huhu/ui/controls";
import { SwipeCategoryBar } from "@huhu/ui";
import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { AGENT_CATALOG, type AgentId } from "../../shared/catalog.js";

export function HistoryFilters({
  provider,
  query,
  onProvider,
  onQuery,
  renderPanel,
}: {
  provider: AgentId | "";
  query: string;
  onProvider(value: AgentId | ""): void;
  onQuery(value: string): void;
  renderPanel(value: AgentId | ""): ReactNode;
}) {
  return (
    <SwipeCategoryBar<AgentId | "">
      label="历史提供方"
      panelLayout="content"
      value={provider}
      onChange={onProvider}
      categories={[{ value: "", label: "全部" }, ...AGENT_CATALOG.map(({ id, displayName }) => ({ value: id, label: displayName }))]}
      toolbar={
        <search className="homecli-history-controls">
          <label className="homecli-history-search">
            <Search size={14} aria-hidden />
            <EntryInput type="search" aria-label="搜索会话历史" placeholder="搜索会话…" maxLength={256} value={query} onChange={(event) => onQuery(event.currentTarget.value)} />
          </label>
        </search>
      }
      renderPanel={renderPanel}
    />
  );
}
