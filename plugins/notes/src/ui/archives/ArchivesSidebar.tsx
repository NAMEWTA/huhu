import { ARCHIVE_ROOT, type ArchiveDto, type ArchiveTypeDto } from "@huhu/contracts";
import { Button, EmptyState, IconButton } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { Archive, ChevronRight, FileText, Folder } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { archiveIcon } from "./icons.js";
import { a } from "./i18n.js";
import { folderName } from "./route.js";

export interface ArchivesSidebarProps {
  /** 展开的类型：`<类型>`（无结尾斜杠，与 `ArchivesState.expanded` 同键）。 */
  expanded: readonly string[];
  command?: { kind: "collapse" | "expand" | "locate" } | undefined;
  onExpand(paths: readonly string[]): void;
  query: string;
  /** 当前选中：档案根 / `<类型>` / `<类型>/<名称>`。 */
  selected: string | null;
  onToggle(key: string): void;
  onOpenHome(): void;
  onOpenType(typePath: string): void;
  onOpenArchive(archivePath: string): void;
}

/** 某类型下的档案列表（仅在类型展开时查询）。 */
function TypeRecords({
  type,
  selected,
  onOpenArchive,
}: {
  type: ArchiveTypeDto;
  selected: string | null;
  onOpenArchive(path: string): void;
}) {
  const rows = useCapability<ArchiveDto[]>("archives.list", { type: type.path });
  const list = rows.data ?? [];
  if (list.length === 0)
    return <p className="notes-archive-records small muted">{rows.isLoading ? a.loading : a.noArchives}</p>;
  return (
    <div className="notes-archive-records" role="group" aria-label={type.name}>
      {list.map((r) => {
        const key = r.path.replace(/\/+$/, "");
        return (
          <Button
            key={r.path}
            variant="ghost"
            layout="item"
            controlSize="compact"
            icon={FileText}
            title={r.name}
            aria-current={selected === key ? "true" : undefined}
            data-testid="archives-tree-record"
            onClick={() => onOpenArchive(r.path)}
          >
            <span>{r.name}</span>
          </Button>
        );
      })}
    </div>
  );
}

/**
 * 档案上下文的侧栏树（S6，E02）：档案 → 类型 → 档案记录。
 * 只是 `archives.*` 的另一种投影：点击打开真实标签（首页 / 类型 / 记录），不引入新的存储。
 */
export function ArchivesSidebar(p: ArchivesSidebarProps) {
  const types = useCapability<ArchiveTypeDto[]>("archives.types.list", {});
  const query = p.query.trim().toLowerCase();
  const list = (types.data ?? []).filter((type) => type.name.toLowerCase().includes(query));
  const expanded = useMemo(() => new Set(p.expanded), [p.expanded]);
  const tree = useRef<HTMLDivElement>(null);
  const handled = useRef<ArchivesSidebarProps["command"]>(undefined);
  useEffect(() => {
    const cmd = p.command;
    if (!cmd || cmd === handled.current || types.isLoading) return;
    handled.current = cmd;
    if (cmd.kind === "locate") {
      const root = tree.current;
      const selected = p.selected;
      if (!root || !selected) return;
      const reveal = () => {
        const row = root.querySelector<HTMLElement>('[aria-current="true"]');
        row?.focus({ preventScroll: true });
        row?.scrollIntoView?.({ block: "nearest" });
        return Boolean(row);
      };
      if (reveal()) return;
      const parent = (types.data ?? [])
        .map((t) => t.path.replace(/\/+$/, ""))
        .find((key) => selected.startsWith(key + "/"));
      if (!parent) return;
      if (!expanded.has(parent)) p.onToggle(parent);
      const observer = new MutationObserver(() => {
        if (reveal()) observer.disconnect();
      });
      observer.observe(root, { childList: true, subtree: true });
      return () => observer.disconnect();
    }
    const expandedPaths = new Set(p.expanded);
    for (const type of list) {
      const key = type.path.replace(/\/+$/, "");
      if (cmd.kind === "expand") expandedPaths.add(key);
      else expandedPaths.delete(key);
    }
    p.onExpand([...expandedPaths]);
  }, [p.command, p.selected, types.isLoading]);
  const selectedRoot = p.selected === ARCHIVE_ROOT;
  return (
    <div ref={tree} className="notes-archive-tree" data-testid="archives-sidebar">
      <Button
        variant="ghost"
        layout="item"
        controlSize="compact"
        icon={Archive}
        aria-current={selectedRoot ? "true" : undefined}
        data-testid="archives-tree-home"
        onClick={p.onOpenHome}
      >
        <span className="hu-flex-fill">{a.homeTitle}</span>
        <small>{list.length}</small>
      </Button>
      {list.length === 0 && !types.isLoading ? (
        <EmptyState icon={Folder} title={query ? "没有匹配的档案类型" : a.noTypes} />
      ) : null}
      {list.map((t) => {
        const key = t.path.replace(/\/+$/, "");
        const open = expanded.has(key);
        const Icon = archiveIcon(t.icon);
        return (
          <div key={t.path} className="notes-archive-branch">
            <div data-tree-row="">
              <IconButton
                icon={ChevronRight}
                controlSize="micro"
                disclosure="right"
                label={`${open ? "折叠" : "展开"} ${t.name}`}
                aria-expanded={open}
                data-testid="archives-tree-toggle"
                onClick={() => p.onToggle(key)}
              />
              <Button
                variant="ghost"
                layout="item"
                controlSize="compact"
                icon={Icon}
                title={t.name}
                aria-current={p.selected === key ? "true" : undefined}
                data-testid="archives-tree-type"
                onClick={() => p.onOpenType(t.path)}
              >
                <span className="hu-flex-fill">{folderName(t.path)}</span>
                <small>{t.count}</small>
              </Button>
            </div>
            {open ? <TypeRecords type={t} selected={p.selected} onOpenArchive={p.onOpenArchive} /> : null}
          </div>
        );
      })}
    </div>
  );
}
