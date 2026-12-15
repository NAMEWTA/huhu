import { ARCHIVE_ROOT, archiveSegments } from "@huhu/contracts";

export type ArchiveRoute = { kind: "home" } | { kind: "type"; path: string } | { kind: "archive"; path: string };

export function archiveFolderRoute(folder: string): ArchiveRoute | null {
  const parts = archiveSegments(folder);
  if (!parts || parts.length > 2) return null;
  if (parts.length === 0) return { kind: "home" };
  return { kind: parts.length === 1 ? "type" : "archive", path: `${ARCHIVE_ROOT}/${parts.join("/")}/` };
}

/** 仅记录的 index.md 对应档案视图，其他文件是独立标签。 */
export function archiveNoteRoute(file: string): ArchiveRoute | null {
  const parts = archiveSegments(file);
  if (parts?.length !== 3 || parts[2]?.toLowerCase() !== "index.md") return null;
  return { kind: "archive", path: `${ARCHIVE_ROOT}/${parts[0]}/${parts[1]}/` };
}

/** 档案文件夹里的其他文件（不含 index.md）所属的档案路径，用于面包屑。 */
export function archiveOfFile(file: string): string | null {
  const parts = archiveSegments(file);
  if (!parts || parts.length < 3 || (parts.length === 3 && parts[2]?.toLowerCase() === "index.md")) return null;
  return `${ARCHIVE_ROOT}/${parts[0]}/${parts[1]}/`;
}

export const folderName = (p: string): string => p.replace(/\/+$/, "").split("/").at(-1) ?? p;
