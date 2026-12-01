import { Search } from "lucide-react";
import { AGENT_CATALOG, type AgentId } from "../../shared/catalog.js";

export function HistoryFilters({ provider, query, onProvider, onQuery }: { provider: AgentId | ""; query: string; onProvider(value: AgentId | ""): void; onQuery(value: string): void }) {
  return (
    <div className="homecli-history-controls">
      <label className="homecli-history-search">
        <Search size={14} aria-hidden />
        <input className="hu-input" type="search" aria-label="搜索会话历史" placeholder="搜索会话…" maxLength={256} value={query} onChange={(event) => onQuery(event.currentTarget.value)} />
      </label>
      <div className="homecli-history-filters" role="group" aria-label="历史提供方">
        <button type="button" aria-pressed={!provider} onClick={() => onProvider("")}>
          全部
        </button>
        {AGENT_CATALOG.map(({ id, displayName }) => (
          <button type="button" key={id} aria-pressed={provider === id} onClick={() => onProvider(id)}>
            {displayName}
          </button>
        ))}
      </div>
    </div>
  );
}
