import { Folder, ListFilter } from "lucide-react";
import { FileIcon } from "./FileIcon.js";
import { FileTree } from "./FileTree.js";
import { Segmented } from "./Segmented.js";
import { Badge, IconButton } from "./ui.js";
import { useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react";

export interface ChangeFile {
  id: string;
  path: string;
  oldPath?: string | null | undefined;
  status?: string | undefined;
  statusLabel?: string | undefined;
  decision?: string;
  detail?: string;
}

const statusCodes: Record<string, string> = { added: "A", modified: "M", deleted: "D", renamed: "R", untracked: "?" };
const statusNames: Record<string, string> = {
  A: "新增",
  M: "已修改",
  D: "已删除",
  R: "已重命名",
  "?": "未跟踪",
  "??": "未跟踪",
  C: "已复制",
  U: "冲突",
  T: "类型变更",
};
const changeViews = [
  { value: "tree", label: "树形" },
  { value: "list", label: "列表" },
] as const;

const originalAndNewPath = (file: ChangeFile) => (file.oldPath ? `${file.oldPath} → ${file.path}` : file.path);

export function ChangeFileTree({
  files,
  onSelect,
  selected,
  focusSelectedRef,
  title = "变更文件",
  empty = "没有待审查的文件。",
  itemTestId,
  initialView = "tree",
  compactView = false,
  renderAction,
  actions,
}: {
  files: readonly ChangeFile[];
  onSelect?(id: string): void;
  selected?: string | null | undefined;
  focusSelectedRef?: Ref<() => void> | undefined;
  title?: string;
  empty?: string | null;
  actions?: ReactNode;
  itemTestId?: string | undefined;
  initialView?: "tree" | "list";
  compactView?: boolean;
  renderAction?: (file: ChangeFile) => ReactNode;
}) {
  const [view, setView] = useState(initialView);
  const flat = view === "list";
  const selectedButton = useRef<HTMLButtonElement>(null);
  const focusTree = useRef<(() => void) | null>(null);
  useImperativeHandle(
    focusSelectedRef,
    () => () => {
      if (flat) selectedButton.current?.focus();
      else focusTree.current?.();
    },
    [flat],
  );
  const active = files.find((file) => file.id === selected);
  const entries = useMemo(
    () =>
      files.map((file) => {
        const status = file.status?.trim();
        const code = status ? (statusCodes[status] ?? status) : "";
        const description = file.decision === "accepted" ? "已接受" : (file.statusLabel ?? statusNames[code] ?? code);
        const detail = [file.decision === "accepted" ? "✓" : code, file.detail].filter(Boolean).join(" · ");
        return {
          path: file.path,
          kind: "file" as const,
          title: originalAndNewPath(file),
          label: [file.path.split("/").at(-1), description, file.oldPath ? `原路径 ${file.oldPath}` : ""]
            .filter(Boolean)
            .join("，"),
          detail,
          description,
        };
      }),
    [files],
  );

  return (
    <section className="hu-change-file-tree" aria-label={title}>
      <header className={`hu-change-tree-title${compactView ? " hu-change-tree-title-compact" : ""}`}>
        <strong>{title}</strong>
        <Badge>{files.length}</Badge>
        {files.length > 0 || actions ? (
          <div className="hu-change-tree-controls">
            {files.length > 0 &&
              (compactView ? (
                <IconButton
                  icon={flat ? Folder : ListFilter}
                  label={flat ? "切换为目录树" : "切换为路径列表"}
                  onClick={() => setView(flat ? "tree" : "list")}
                />
              ) : (
                <Segmented<"tree" | "list">
                  label="文件显示方式"
                  value={view}
                  options={changeViews}
                  onChange={setView}
                />
              ))}
            {actions}
          </div>
        ) : null}
      </header>
      {files.length ? (
        <>
          <div hidden={view !== "tree"}>
            <FileTree
              label={title}
              entries={entries}
              selected={active?.path}
              focusSelectedRef={focusTree}
              initiallyOpen
              itemTestId={view === "tree" ? itemTestId : undefined}
              onSelect={(path) => {
                const file = files.find((entry) => entry.path === path);
                if (file) onSelect?.(file.id);
              }}
            />
            {active && renderAction?.(active)}
          </div>
          {flat ? (
            <ul className="hu-file-path-list">
              {files.map((file, index) => {
                const entry = entries[index]!;
                return (
                  <li key={file.id} data-testid={itemTestId}>
                    <button
                      className="hu-file-path-row"
                      ref={selected === file.id ? selectedButton : undefined}
                      type="button"
                      aria-pressed={selected === file.id}
                      title={entry.title}
                      onClick={() => onSelect?.(file.id)}
                    >
                      <FileIcon name={file.path} />
                      <span className="hu-file-path-name">{entry.title}</span>
                      {entry.detail ? (
                        <span
                          className="hu-file-path-status"
                          title={entry.description}
                          aria-label={entry.description || undefined}
                        >
                          {entry.detail}
                        </span>
                      ) : null}
                    </button>
                    {renderAction?.(file)}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      ) : (
        empty && <p className="muted small">{empty}</p>
      )}
    </section>
  );
}
