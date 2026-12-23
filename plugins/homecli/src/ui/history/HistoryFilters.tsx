import { AnchoredPopover, Button, SearchBox, ChoiceSegmented, ChoiceSwitch, IconButton, Select } from "@huhu/ui";
import { ListFilter, RefreshCw } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AGENT_CATALOG, agentIds } from "../../shared/catalog.js";
import { AgentIcon } from "../AgentIcon.js";
import { defaults, type Options } from "./catalog.js";

export function hasHistoryFilters(options: Options) {
  return (
    options.providers.length !== agentIds.length ||
    options.pinned ||
    options.hideEmpty ||
    options.dialogue ||
    options.sort !== defaults.sort ||
    options.group !== defaults.group
  );
}

export function HistoryFilters({
  options,
  change,
  refresh,
  children,
}: {
  options: Options;
  change(value: Partial<Options>): void;
  refresh(): void;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const selected = options.providers;
  function select(providers: readonly (typeof agentIds)[number][]) {
    change({ providers, provider: providers.length === 1 ? providers[0]! : "" });
  }
  return (
    <>
      <div className="homecli-history-scope">
        <ChoiceSegmented
          label="历史范围"
          appearance="stretch"
          value={options.range}
          items={[
            { id: "directory", label: "工作目录" },
            { id: "project", label: "项目" },
            { id: "machine", label: "整台机器" },
          ]}
          onChange={(range) => change({ range: range as Options["range"] })}
        />
      </div>
      <search className="homecli-history-controls">
        <div className="homecli-history-search">
          <SearchBox
            type="search"
            label="搜索会话历史"
            placeholder="标题、ID、目录、分支…"
            maxLength={256}
            value={options.query}
            onChange={(query) => change({ query })}
          />
        </div>
        <IconButton
          ref={setAnchor}
          label="筛选历史"
          icon={ListFilter}
          aria-haspopup="dialog"
          active={hasHistoryFilters(options)}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        />
        <IconButton label="刷新历史" icon={RefreshCw} onClick={refresh} />
      </search>
      <div className="homecli-history-results">{children}</div>
      <AnchoredPopover
        variant="filter"
        role="dialog"
        aria-label="筛选历史"
        align="end"
        anchor={anchor}
        open={expanded}
        onOpenChange={setExpanded}
      >
        <div className="homecli-history-filter">
          <div className="homecli-history-bar">
            启动程序 · {selected.length === agentIds.length ? "全部" : "已选 " + selected.length}
            <div className="homecli-history-actions">
              <Button variant="ghost" controlSize="compact" onClick={() => select(agentIds)}>
                全选
              </Button>
              <Button variant="ghost" controlSize="compact" onClick={() => select([])}>
                清空
              </Button>
            </div>
          </div>
          <div className="homecli-history-providers" role="group" aria-label="启动程序">
            {AGENT_CATALOG.map(({ id, displayName }) => (
              <Button
                key={id}
                controlSize="compact"
                aria-pressed={selected.includes(id)}
                onClick={() =>
                  select(selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id])
                }
              >
                <AgentIcon id={id} size={14} /> {displayName}
              </Button>
            ))}
          </div>
          {(
            [
              ["pinned", "只看固定"],
              ["hideEmpty", "隐藏空记录"],
              ["dialogue", "搜索可读对话"],
            ] as const
          ).map(([key, label]) => (
            <div className="homecli-history-bar" key={key}>
              {label}
              <ChoiceSwitch label={label} checked={options[key]} onChange={(value) => change({ [key]: value })} />
            </div>
          ))}
          <label>
            排序
            <Select
              controlSize="compact"
              value={options.sort}
              onChange={(event) => change({ sort: event.target.value as Options["sort"] })}
            >
              <option value="updated">更新时间</option>
              <option value="first">首条可读指令时间</option>
            </Select>
          </label>
          <label>
            分组
            <Select
              controlSize="compact"
              value={options.group}
              onChange={(event) => change({ group: event.target.value as Options["group"] })}
            >
              <option value="date">日期</option>
              <option value="project">项目</option>
              <option value="folder">目录</option>
              <option value="agent">Agent</option>
              <option value="none">不分组</option>
            </Select>
          </label>
          <Button onClick={() => change({ ...defaults, range: options.range })}>重置筛选</Button>
        </div>
      </AnchoredPopover>
    </>
  );
}
