import type { VaultListOutput } from "@huhu/contracts";
import { Button, IconButton } from "@huhu/ui";
import { useCapability } from "@huhu/workbench";
import { ChevronDown, ChevronRight, Ellipsis, File, FileText } from "lucide-react";
import { useState } from "react";
import { LIST_PAGE_LIMIT } from "../explorer/filesDeps.js";
import { directoryEntries, type ArchiveEntry } from "./directory.js";
import { a } from "./i18n.js";

interface Tree {
  current: string;
  expanded: ReadonlySet<string>;
  busy: boolean;
  open(path: string): void;
  toggle(path: string, expand: boolean): void;
  actions(entry: ArchiveEntry, anchor: HTMLButtonElement): void;
}

/** Each expanded directory keeps its own page. Collapsed branches have no active listing. */
function Children({ dir, tree }: { dir: string; tree: Tree }) {
  const [cursor, setCursor] = useState<string>();
  const listing = useCapability<VaultListOutput>("vault.list", {
    dir,
    limit: LIST_PAGE_LIMIT,
    ...(cursor && { cursor }),
  });
  if (listing.error)
    return (
      <p role="alert">
        {listing.error.message} <Button onClick={() => void listing.refetch()}>重试</Button>
        {cursor && <Button onClick={() => setCursor(undefined)}>返回第一页</Button>}
      </p>
    );
  if (!listing.data) return <p role="status">{a.loading}</p>;
  return (
    <>
      <ArchiveTree tree={tree} entries={directoryEntries(dir, listing.data.entries)} />
      {cursor && <Button onClick={() => setCursor(undefined)}>返回第一页</Button>}
      {listing.data.nextCursor && <Button onClick={() => setCursor(listing.data?.nextCursor)}>下一页</Button>}
    </>
  );
}

export function ArchiveTree({ entries, tree }: { entries: ArchiveEntry[]; tree: Tree }) {
  if (!entries.length) return <p className="small muted">{a.noFiles}</p>;
  return (
    <ul className="notes-file-branch">
      {entries.map((entry) => {
        const { path, name, kind } = entry;
        const folder = kind === "folder";
        const expanded = tree.expanded.has(path);
        const current = tree.current === path;
        return (
          <li key={path}>
            <div className="notes-archive-entry" data-tree-row="" data-row-actions="">
              <Button
                variant="ghost"
                layout="item"
                icon={folder ? (expanded ? ChevronDown : ChevronRight) : kind === "note" ? FileText : File}
                title={path}
                data-testid="archive-file"
                aria-pressed={folder ? current : undefined}
                aria-expanded={folder ? expanded : undefined}
                disabled={tree.busy}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  if (event.key === "ArrowLeft" && (!folder || !expanded)) {
                    event.currentTarget
                      .closest("ul")
                      ?.closest("li")
                      ?.querySelector<HTMLButtonElement>("[data-testid=archive-file]")
                      ?.focus();
                  } else if (folder && expanded && event.key === "ArrowRight") {
                    event.currentTarget
                      .closest("li")
                      ?.querySelector<HTMLButtonElement>(":scope > ul [data-testid=archive-file]")
                      ?.focus();
                  } else if (folder) tree.toggle(path, !expanded);
                }}
                onClick={() => (folder ? tree.toggle(path, !expanded || !current) : tree.open(path))}
              >
                <span className="hu-flex-fill">{name}</span>
              </Button>
              <IconButton
                controlSize="compact"
                icon={Ellipsis}
                disabled={tree.busy}
                aria-haspopup="menu"
                label={"更多操作 " + name}
                onClick={(event) => tree.actions(entry, event.currentTarget)}
              />
            </div>
            {folder && expanded && <Children dir={path} tree={tree} />}
          </li>
        );
      })}
    </ul>
  );
}
