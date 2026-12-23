import { archiveSegments, type ArchiveDetailDto, type VaultListEntry } from "@huhu/contracts";
import { hasProtectedSegment } from "../../shared/attachments.js";
import { validateName } from "../../shared/templates.js";

export type ArchiveEntry = ArchiveDetailDto["files"][number];

export function validChild(name: string) {
  return !validateName(name) && name.trim() === name && !name.startsWith(".") && !hasProtectedSegment(name);
}

/** Record roots and child paths are vault-relative. Never resolve ".." against another record. */
export function archiveTrail(record: string, directory: string): string[] {
  const root = record.replace(/\/+$/, "");
  const parts = archiveSegments(root);
  if (parts?.length !== 2 || !parts.every(validChild)) return [];
  const trail = [root];
  if (!directory || directory === root) return trail;
  if (!directory.startsWith(root + "/")) return [];
  let path = root;
  for (const part of directory.slice(root.length + 1).split("/")) {
    if (!validChild(part)) return [];
    path += "/" + part;
    trail.push(path);
  }
  return trail;
}

export function directoryEntries(directory: string, entries: readonly VaultListEntry[]): ArchiveEntry[] {
  return entries.flatMap((entry) => {
    const { name, path, kind } = entry;
    if (
      entry.protected ||
      entry.linkTarget ||
      kind === "symlink" ||
      !validChild(name) ||
      path !== directory + "/" + name
    )
      return [];
    return [
      {
        name,
        path,
        kind: kind === "dir" ? ("folder" as const) : /\.md$/i.test(name) ? ("note" as const) : ("file" as const),
      },
    ];
  });
}

export function childName(
  kind: "note" | "folder" | "file" | "attachment",
  input: string,
  entries: readonly ArchiveEntry[],
) {
  const name = kind === "note" ? input.replace(/\.md$/i, "").trim() + ".md" : input;
  if (!validChild(name)) throw new Error("请输入有效的单个名称，不能使用隐藏名称、受保护目录或路径分隔符。");
  if (kind === "attachment" && /\.md$/i.test(name)) throw new Error("请使用「新建笔记」创建 Markdown。");
  if (entries.some((entry) => entry.name.normalize().toLowerCase() === name.normalize().toLowerCase()))
    throw new Error("当前目录已有同名文件或文件夹。");
  return name;
}

/** A paged listing can only catch visible conflicts. The write receipt determines what actually happened. */
export function archiveSaveMessage(requested: string, saved: { path: string; deduped?: boolean }) {
  if (saved.deduped) return "同名文件内容相同，已复用 " + saved.path;
  if (saved.path !== requested) return "文件名已调整，已另存为 " + saved.path;
  return "已保存到 " + saved.path;
}
