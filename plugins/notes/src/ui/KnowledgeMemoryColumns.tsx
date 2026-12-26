import { Badge } from "@huhu/ui";
import type { DataTableColumn } from "@huhu/ui/data-table";
import { MemoryStateBadge, MemoryTypeBadge } from "./KnowledgeControls.js";
import { type Result, type Source, describeSource, sourceFor } from "./knowledge-memory-view-model.js";

type Hit = Result["hits"][number];

export const memoryColumns: DataTableColumn<Hit>[] = [
  {
    id: "title",
    header: "内容",
    cell: (row) => (
      <span className="notes-kn-truncate" title={row.title}>
        {row.snippet || row.title}
      </span>
    ),
  },
  { id: "type", header: "类型", width: 76, cell: (row) => <MemoryTypeBadge item={row} /> },
  { id: "state", header: "状态", width: 88, cell: (row) => <MemoryStateBadge item={row} /> },
];

export function reviewColumns(sources: ReadonlyMap<string, Source>): DataTableColumn<Hit>[] {
  return [
    { ...memoryColumns[0]!, header: "候选内容" },
    memoryColumns[1]!,
    {
      id: "origin",
      header: "来源",
      width: 110,
      cell: (row) => {
        const description = describeSource(sourceFor(row, sources), row.sourceRefs.length ? "已引用" : "手动提案");
        return (
          <span className="notes-kn-truncate" title={description}>
            {description}
          </span>
        );
      },
    },
    {
      id: "flag",
      header: "标记",
      width: 92,
      cell: (row) =>
        row.trust.epistemic === "disputed" || row.evidence.some(({ relation }) => relation === "contradicts") ? (
          <Badge tone="warning">冲突</Badge>
        ) : row.evidenceStatus === "verified" ? (
          "—"
        ) : (
          <Badge>待核证据</Badge>
        ),
    },
  ];
}
