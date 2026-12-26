import { ContentButton } from "@huhu/ui/controls";
import type { PluginStatus } from "@huhu/contracts";
import { Badge, Banner, Button, IconButton, SearchBox, Segmented, SortableList } from "@huhu/ui";
import { SwipeCategoryBar } from "@huhu/ui/swipe-categories";
import { Blocks, GripVertical } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { PluginCenterSwitch } from "./PluginCenterSwitch.js";
import { stateLabel } from "./PluginCenterStatus.js";
import type { PluginCenterActions, PluginCenterRead } from "./usePluginCenterActions.js";

export type PluginFilter = "all" | "enabled" | "disabled";

type Props = {
  list: Pick<PluginCenterRead<PluginStatus[]>, "data" | "isPending" | "isError">;
  matching(status: PluginFilter): PluginStatus[];
  selectedId: string | undefined;
  origin: PluginStatus["origin"];
  counts: { builtin: number; external: number };
  visibleCount: number;
  originCount: number;
  query: string;
  term: string;
  filter: PluginFilter;
  searchRef: RefObject<HTMLInputElement | null>;
  icons: Record<string, ReactNode>;
  reread: PluginCenterActions["reread"];
  cannotChange: PluginCenterActions["cannotChange"];
  start: PluginCenterActions["start"];
  select(id: string): void;
  onReorder(ids: string[]): void;
  switchOrigin(origin: PluginStatus["origin"]): void;
  setQuery(query: string): void;
  setFilter(filter: PluginFilter): void;
  clearFilters(): void;
};

export function PluginCenterDirectory({
  list,
  matching,
  selectedId,
  origin,
  counts,
  visibleCount,
  originCount,
  query,
  term,
  filter,
  searchRef,
  icons,
  reread,
  cannotChange,
  start,
  select,
  onReorder,
  switchOrigin,
  setQuery,
  setFilter,
  clearFilters,
}: Props) {
  function renderList(status: PluginFilter) {
    const rows = matching(status);
    const selected = rows.find((p) => p.id === selectedId) ?? rows[0];
    if (!list.data && list.isPending)
      return (
        <p role="status" className="shell-plugin-center-placeholder">
          正在读取插件…
        </p>
      );
    if (!list.data && list.isError)
      return (
        <Banner tone="danger" action={<Button onClick={() => void reread()}>重试读取</Button>}>
          无法读取插件。
        </Banner>
      );
    return (
      <div className="hu-resource-list shell-system-resource-list">
        <SortableList
          as="div"
          items={rows}
          aria-label="插件顺序"
          getId={(p) => p.id}
          getLabel={(p) => p.title}
          onReorder={onReorder}
          itemClassName="shell-plugin-directory-row"
          renderItem={(p, controls) => (
            <>
              <IconButton
                {...controls.handleProps}
                controlSize="micro"
                icon={GripVertical}
                label={`调整${p.title}的位置`}
                title="拖动或用上下方向键排序"
              />
              <ContentButton
                variant="navigation"
                aria-current={p.id === selected?.id}
                data-testid="plugin-row"
                data-plugin={p.id}
                aria-label={p.title}
                aria-description={stateLabel(p)}
                onClick={() => select(p.id)}
              >
                <span className="shell-plugin-mini-icon">{icons[p.id] ?? <Blocks size={17} aria-hidden />}</span>
                <span className="shell-plugin-directory-name">
                  <strong>{p.title}</strong>
                  {p.desiredEnabled && p.runtimeState !== "active" && (
                    <small data-failed={p.runtimeState === "failed" || undefined}>{stateLabel(p)}</small>
                  )}
                </span>
              </ContentButton>
              <PluginCenterSwitch
                key={p.id}
                label={`启用${p.title}`}
                checked={p.desiredEnabled}
                disabled={cannotChange(p)}
                onChange={(enabled, trigger) => start(p, trigger, enabled)}
              />
            </>
          )}
        />
        {!rows.length && (
          <div className="shell-plugin-center-placeholder">
            <p role="status">
              {term || status !== "all"
                ? "没有匹配的插件"
                : origin === "external"
                  ? "尚未安装外部扩展"
                  : "没有内置插件"}
            </p>
            {(term || status !== "all") && <Button onClick={clearFilters}>清除筛选</Button>}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="hu-resource-head">
        <span>插件与扩展</span>
        <Badge>{list.isError ? "未知" : list.isPending ? "…" : `${visibleCount} / ${originCount}`}</Badge>
      </div>
      <div className="shell-plugin-origin-tabs">
        <Segmented<PluginStatus["origin"]>
          appearance="stretch"
          label="插件来源"
          value={origin}
          options={[
            { value: "builtin", label: `内置 ${counts.builtin}` },
            { value: "external", label: `外部 ${counts.external}` },
          ]}
          onChange={switchOrigin}
        />
      </div>
      <div className="hu-system-pane-search" data-control-toolbar="">
        <SearchBox inputRef={searchRef} value={query} onChange={setQuery} placeholder="搜索插件…" label="搜索插件" />
      </div>
      <SwipeCategoryBar<PluginFilter>
        label="状态筛选"
        compact
        value={filter}
        onChange={setFilter}
        categories={[
          { value: "all", label: "全部" },
          { value: "enabled", label: "已选启用" },
          { value: "disabled", label: "已选停用" },
        ]}
        renderPanel={renderList}
      />
      <div className="shell-resource-footer">
        {origin === "builtin" ? "随应用交付 · 可按资料库启停" : "本机安装 · 权限按包核对"}
      </div>
    </>
  );
}
