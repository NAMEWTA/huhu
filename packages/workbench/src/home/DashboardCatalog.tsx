import type { HomeWidgetDefinition } from "@huhu/contracts";
import { Dialog, Select } from "@huhu/ui";
import { deferredUi } from "@huhu/ui/deferred";
import { withViewStyles } from "@huhu/ui/view-styles";
import { useLayoutEffect, useState } from "react";
import type { CatalogGridProps } from "./DashboardCatalogGrid.js";

// The search field must be present when the native dialog takes focus.
const CatalogGrid = deferredUi(
  "卡片目录",
  withViewStyles(
    () => import("./DashboardCatalogGrid.js").then(({ DashboardCatalogGrid }) => DashboardCatalogGrid),
    "卡片目录样式加载失败",
  ).load,
).component;

interface DashboardCatalogProps extends Omit<CatalogGridProps, "candidates"> {
  definitions: ReadonlyMap<string, HomeWidgetDefinition>;
  onClose(): void;
}

function CatalogBody({
  open,
  definitions,
  instances,
  allowed,
  unavailableReason,
  sourceName,
  onAdd,
  onRestore,
}: Omit<DashboardCatalogProps, "onClose">) {
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("all");
  useLayoutEffect(() => {
    if (!open) return;
    setSearch("");
    setSource("all");
  }, [open]);
  const query = search.trim().toLocaleLowerCase();
  const candidates = [...definitions.values()].filter((definition) => {
    const system = definition.owner === "kernel";
    const text = `${definition.title} ${definition.description} ${sourceName(definition.owner)} ${definition.owner}`;
    return (source === "all" || (source === "system") === system) && text.toLocaleLowerCase().includes(query);
  });

  return (
    <>
      <div role="search" aria-label="卡片目录" className="hu-dashboard-catalog-filters">
        <input
          className="hu-input"
          type="search"
          aria-label="搜索卡片"
          placeholder="搜索卡片"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select aria-label="卡片来源" value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="all">全部来源</option>
          <option value="system">工作台</option>
          <option value="plugin">插件</option>
        </Select>
      </div>
      {!candidates.length ? <p role="status">没有符合条件的卡片。</p> : null}
      <CatalogGrid
        open={open}
        candidates={candidates}
        instances={instances}
        allowed={allowed}
        unavailableReason={unavailableReason}
        sourceName={sourceName}
        onAdd={onAdd}
        onRestore={onRestore}
      />
    </>
  );
}

export function DashboardCatalog({ open, onClose, ...catalog }: DashboardCatalogProps) {
  return (
    <Dialog open={open} wide compact title="添加卡片" onClose={onClose}>
      <CatalogBody open={open} {...catalog} />
    </Dialog>
  );
}
