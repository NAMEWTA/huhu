import { Archive, BookOpen, SquareCheck, File, FileText, Hash, Lightbulb } from "lucide-react";
import { type PaletteItem } from "./palette-model.js";
import type { CommandPaletteProps, PaletteSearchHit } from "./CommandPalette.js";

/** 搜索结果按来源分组（规格：最近、命令、笔记、任务、档案）。 */
const RESULT_GROUPS: { kind: string; label: string }[] = [
  { kind: "tag", label: "标签" },
  { kind: "note", label: "笔记" },
  { kind: "wiki", label: "Wiki" },
  { kind: "memory", label: "记忆" },
  { kind: "task", label: "任务" },
  { kind: "archive", label: "档案" },
];
const groupOf = (kind: string): { label: string; rank: number } => {
  const i = RESULT_GROUPS.findIndex((g) => g.kind === kind);
  return i >= 0 ? { label: RESULT_GROUPS[i]!.label, rank: i } : { label: "文件", rank: RESULT_GROUPS.length };
};

export function searchItems(
  hits: PaletteSearchHit[],
  isLatest: () => boolean,
  onOpenResult: CommandPaletteProps["onOpenResult"],
  returnFocus: () => HTMLElement | null,
): PaletteItem[] {
  const mapped = hits.map((h) => {
    const Icon =
      h.archive || h.kind === "archive"
        ? Archive
        : h.kind === "tag"
          ? Hash
          : h.kind === "task"
            ? SquareCheck
            : h.kind === "wiki"
              ? BookOpen
              : h.kind === "memory"
                ? Lightbulb
                : h.kind === "note"
                  ? FileText
                  : File;
    const group = groupOf(h.archive ? "archive" : h.kind);
    return {
      rank: group.rank,
      item: {
        id: `res:${h.kind}:${h.id ?? h.path}`,
        group: "result" as const,
        groupLabel: group.label,
        title: h.title || h.path,
        hint: h.detail ?? h.path,
        icon: <Icon />,
        isCurrent: isLatest,
        run: () => onOpenResult?.(h, returnFocus),
      },
    };
  });
  return mapped.sort((a, b) => a.rank - b.rank).map((m) => m.item); // 稳定排序：同组内保持相关度顺序
}
