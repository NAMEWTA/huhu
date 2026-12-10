import { homeWidgetType, type DashboardBoard, type HomeWidgetDefinition } from "@huhu/contracts";
import { Button, Dialog, Select, useMotionPolicy } from "@huhu/ui";
import { RotateCw } from "lucide-react";
import { useId, useLayoutEffect, useState } from "react";

type Instance = DashboardBoard["instances"][number];

interface DashboardCatalogProps {
  open: boolean;
  definitions: ReadonlyMap<string, HomeWidgetDefinition>;
  instances: readonly Instance[];
  allowed(type: string): boolean;
  unavailableReason(type: string): string;
  sourceName(owner: string): string;
  onAdd(definition: HomeWidgetDefinition): void;
  onRestore(instance: Instance): void;
  onClose(): void;
}

interface CatalogCardProps extends Omit<DashboardCatalogProps, "open" | "definitions" | "onClose" | "allowed"> {
  definition: HomeWidgetDefinition;
  available: boolean;
}

/**
 * The flip trigger and the add/restore actions sit outside both faces. They never rotate or move,
 * so one focus stop survives every flip and the production actions stay reachable from either face.
 * Pressing the card body (either face) flips it too; that is a pointer shortcut, and the trigger button
 * remains the keyboard path (Enter / Space), so the faces themselves need no extra focus stop.
 */
function CatalogCard({ definition, available, instances, unavailableReason, sourceName, onAdd, onRestore }: CatalogCardProps) {
  const [flipped, setFlipped] = useState(false);
  const { reduced } = useMotionPolicy();
  const titleId = useId();
  const type = homeWidgetType(definition.owner, definition.id);
  const existing = instances.filter((instance) => instance.widgetType === type);
  const hidden = existing.filter((instance) => instance.hidden);
  const canAdd = definition.maxInstances === null || existing.length < definition.maxInstances;
  // Selecting text on a face to copy it must not turn the card over.
  const flipFromBody = () => {
    if (window.getSelection()?.toString()) return;
    setFlipped((current) => !current);
  };
  const action = !available ? "当前不可用" : !canAdd ? "已添加" : existing.length ? "再添加一个" : "添加";
  return (
    <article className="hu-dashboard-catalog-card" aria-labelledby={titleId} data-flipped={flipped || undefined} data-reduced={reduced || undefined}>
      <div className="hu-dashboard-flip" onClick={flipFromBody}>
        <div className="hu-dashboard-flip-inner">
          {/* Only the visible face is exposed. The hidden one is inert and removed from the accessibility tree. */}
          <div className="hu-card hu-dashboard-flip-face" aria-hidden={flipped || undefined} inert={flipped}>
            <header>
              <h3 id={titleId}>{definition.title}</h3>
              <small>{sourceName(definition.owner)}</small>
            </header>
            <p>{definition.description}</p>
            {!available ? <p>{unavailableReason(type)}</p> : null}
            {existing.length > 0 && (canAdd || hidden.length > 0) ? (
              <p>
                已有 {existing.length} 个{hidden.length ? `，其中 ${hidden.length} 个隐藏` : ""}
              </p>
            ) : null}
          </div>
          <div className="hu-card hu-dashboard-flip-face hu-dashboard-flip-back" aria-hidden={!flipped || undefined} inert={!flipped}>
            <strong>{definition.title} · 参数</strong>
            <p>
              推荐尺寸 {definition.defaultSize.w} × {definition.defaultSize.h}
            </p>
            <small>来源 {sourceName(definition.owner)}</small>
            {!available && <p>当前不可用：{unavailableReason(type)}</p>}
          </div>
        </div>
      </div>
      <footer className="hu-dashboard-catalog-actions">
        <Button icon={RotateCw} className="hu-dashboard-flip-trigger" aria-pressed={flipped} aria-label={`查看 ${definition.title} 的参数`} onClick={() => setFlipped((current) => !current)}>
          参数
        </Button>
        {available &&
          hidden.map((instance, index) => {
            const label = `恢复隐藏卡片 ${instance.title || definition.title}${hidden.length > 1 ? `（${index + 1}）` : ""}`;
            return (
              <Button key={instance.instanceId} aria-label={label} onClick={() => onRestore(instance)}>
                恢复隐藏卡片
              </Button>
            );
          })}
        {(!available || canAdd || hidden.length === 0) && (
          <Button aria-label={`${action} ${definition.title}`} variant="primary" disabled={!available || !canAdd} onClick={() => onAdd(definition)}>
            {action}
          </Button>
        )}
      </footer>
    </article>
  );
}

export function DashboardCatalog({ open, definitions, instances, allowed, unavailableReason, sourceName, onAdd, onRestore, onClose }: DashboardCatalogProps) {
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
    <Dialog open={open} wide compact title="添加卡片" onClose={onClose}>
      <div role="search" aria-label="卡片目录" className="hu-dashboard-catalog-filters">
        <input className="hu-input" type="search" aria-label="搜索卡片" placeholder="搜索卡片" value={search} onChange={(event) => setSearch(event.target.value)} />
        <Select aria-label="卡片来源" value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="all">全部来源</option>
          <option value="system">工作台</option>
          <option value="plugin">插件</option>
        </Select>
      </div>
      {!candidates.length ? <p role="status">没有符合条件的卡片。</p> : null}
      <div className="hu-dashboard-catalog">
        {candidates.map((definition) => {
          const type = homeWidgetType(definition.owner, definition.id);
          return <CatalogCard key={type} definition={definition} available={allowed(type)} instances={instances} unavailableReason={unavailableReason} sourceName={sourceName} onAdd={onAdd} onRestore={onRestore} />;
        })}
      </div>
    </Dialog>
  );
}
