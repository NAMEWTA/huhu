import { type MenuCommandItem, type MenuAction } from "@huhu/ui";
import type { FileEntry } from "../shared/files.js";
import { t } from "./i18n.js";
import { join, type Pending } from "./file-panel-contract.js";

interface FileRowActions {
  desktop: boolean;
  cwd: string;
  ready: boolean;
  queuedTransfers: boolean;
  editEntry(entry: FileEntry): Promise<void>;
  downloadEntry(entry: FileEntry): void;
  setError(error: string | null): void;
  setCopyEntry(entry: { name: string; path: string }): void;
  setPropertyPath(path: string): void;
  setField(name: string): void;
  setPending(action: Pending): void;
}
export function fileRowMenu(
  entry: FileEntry,
  {
    desktop,
    cwd,
    ready,
    queuedTransfers,
    editEntry,
    downloadEntry,
    setError,
    setCopyEntry,
    setPropertyPath,
    setField,
    setPending,
  }: FileRowActions,
): readonly MenuCommandItem[] {
  const path = join(cwd, entry.name);
  const file = entry.type === "file";
  // Handoff actions preserve the existing dialog/editor's own initial focus.
  const handoff = (item: MenuAction): MenuAction => ({ ...item, resolveNextFocus: () => null });
  const fileActions: MenuAction[] = [
    handoff({ id: "edit", label: "编辑", run: () => void editEntry(entry), disabled: !ready }),
    {
      ...(desktop ? { resolveNextFocus: () => null } : {}),
      id: "download",
      label: t.files.download,
      run: () => downloadEntry(entry),
      disabled: !ready,
    },
    ...(queuedTransfers
      ? [
          handoff({
            id: "copy",
            label: "跨 SSH 复制",
            disabled: !ready,
            run: () => {
              setError(null);
              setCopyEntry({ name: entry.name, path });
            },
          }),
        ]
      : []),
  ];
  return [
    ...(file ? [{ id: "file", label: "打开与传输", items: fileActions }] : []),
    {
      id: "metadata",
      label: "文件操作",
      items: [
        handoff({ id: "properties", label: "属性", run: () => setPropertyPath(path), disabled: !ready }),
        handoff({
          id: "rename",
          label: t.files.rename,
          disabled: !ready,
          run: () => {
            setField(entry.name);
            setPending({ kind: "rename", name: entry.name, from: path });
          },
        }),
      ],
    },
    {
      id: "remove",
      label: "删除操作",
      items: [
        handoff({
          id: "delete",
          label: t.files.delete,
          tone: "danger",
          disabled: !ready,
          run: () => setPending({ kind: "delete", name: entry.name, path }),
        }),
      ],
    },
  ];
}
