import { decodeKnowledgeRef, KnowledgePurpose, KnowledgeRef, type McpSessionIdentity } from "@huhu/contracts";
import { z } from "zod";

export type Purpose = (typeof KnowledgePurpose.options)[number];
export type KnowledgeActor = { caller: string; subject: string; session?: McpSessionIdentity | undefined };
export type KnowledgeBinding = {
  paths: string[];
  ids: string[];
  purpose: Purpose;
  subtree: boolean;
  whole: boolean;
  noteEdit?: true | undefined;
  managedDelete?: true | undefined;
  managedHistory?: true | undefined;
  governedSync?: true | undefined;
  indexManagement?: true | undefined;
  stamp?: string | undefined;
};
export const KnowledgeBindingSchema = z.strictObject({
  paths: z.array(z.string()),
  ids: z.array(z.string()),
  purpose: KnowledgePurpose,
  subtree: z.boolean(),
  whole: z.boolean(),
  noteEdit: z.literal(true).optional(),
  managedDelete: z.literal(true).optional(),
  managedHistory: z.literal(true).optional(),
  governedSync: z.literal(true).optional(),
  indexManagement: z.literal(true).optional(),
  stamp: z.string().optional(),
});

export const PATH_KEYS = [
  "path",
  "dir",
  "folder",
  "targetDir",
  "notePath",
  "documentPath",
  "templatePath",
  "from",
  "to",
  "rel",
  "sourcePath",
  "originalPath",
];
export const ID_KEYS = ["id", "noteId", "documentId", "sourceId", "pageId"];
export const VISIBLE_IDS = /^(?:note|src|mem|wiki|evd|clm)-[a-z0-9]+$/;
const DOCUMENT_SURFACES =
  /^(?:vault|notes|comments|folders|archives|history|git|sync|conflicts|knowledge|memory|wiki)\./;
const POLICY = /^knowledge\.policy\./;
export const object = (value: unknown): Record<string, unknown> | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
export function noteSaveVersion(data: unknown): string | undefined {
  if (!data || typeof data !== "object" || Object.keys(data).length !== 1 || !("version" in data)) return;
  return typeof data.version === "string" ? data.version : undefined;
}

// Only paths in these public result rows denote projected files. A search path
// or a file list entry never changes the treatment of a nested link or input.
export type ProjectedFile = "search" | "listing";
/** Process-local option for the recent notes card. No permission or note metadata crosses invocations. */
export interface RecentNotesQuery {
  readonly limit: number;
  updated(path: string): number;
}

// Delivery only. The complete first projection must survive the await so that a newly
// granted row cannot re-enter, and a newly edited visible note can still move to the top.
export function recentVisibleNotes(
  rows: readonly unknown[],
  visible: (row: unknown) => boolean,
  query: RecentNotesQuery,
) {
  const ordered = rows.map((row) => {
    const path = object(row)?.path;
    return { row, updated: typeof path === "string" ? query.updated(path) : 0 };
  });
  ordered.sort((left, right) => right.updated - left.updated);
  const selected: unknown[] = [];
  for (const { row } of ordered) {
    if (visible(row)) selected.push(row);
    if (selected.length === query.limit) break;
  }
  return selected;
}

export function projectedFile(
  capability: string,
  collection: string | undefined,
  row: Record<string, unknown>,
): ProjectedFile | undefined {
  if (capability === "vault.search" && collection === "hits") return "search";
  if (capability === "notes.list" && collection === "items") return "listing";
  if (capability === "vault.indexSnapshot" && collection === "entries" && row.type === "file") return "listing";
}

export function knowledgeSurface(capability: string): boolean {
  return (
    (DOCUMENT_SURFACES.test(capability) && !POLICY.test(capability)) ||
    capability === "home.notes.recent" ||
    capability === "home.summary"
  );
}

export function bindKnowledgeResources(
  capability: string,
  input: unknown,
  write = false,
): KnowledgeBinding | undefined {
  if (!knowledgeSurface(capability)) return;
  const data = object(input) ?? {};
  const paths = PATH_KEYS.flatMap((key) =>
    !(capability === "vault.importPackage" && key === "targetDir") &&
    typeof data[key] === "string" &&
    data[key] &&
    !(key === "dir" && data[key] === ".")
      ? [data[key] as string]
      : [],
  );
  if (Array.isArray(data.paths))
    paths.push(...data.paths.filter((value): value is string => typeof value === "string" && !!value));
  const sourceWrite = capability === "knowledge.sources.configure" || capability === "knowledge.sources.ingest";
  const ids = (sourceWrite ? ID_KEYS.filter((key) => key !== "sourceId") : ID_KEYS).flatMap((key) => {
    const id = data[key];
    return typeof id === "string" && VISIBLE_IDS.test(id) ? [id] : [];
  });
  const history = capability.startsWith("history.");
  const governedSync = /^(?:sync|conflicts)\./.test(capability);
  const indexManagement =
    capability === "vault.reindex" || capability === "vault.reindexCancel" || capability === "vault.clearIndex";
  const whole =
    capability.startsWith("git.") ||
    governedSync ||
    indexManagement ||
    /^(?:comments\.(?:update|delete|relocate)|archives\.(?:export|import|create)|notes\.(?:rename|move)$)/.test(
      capability,
    );
  const ref = KnowledgeRef.safeParse(data.ref).data;
  const supplement =
    capability === "knowledge.search" || capability === "knowledge.read" ? object(data.supplement) : undefined;
  const kind = ref ? decodeKnowledgeRef(ref).kind : object(data.ref)?.kind;
  const evidenceRead =
    capability === "knowledge.sessions.read" ||
    (capability === "knowledge.read" && (kind === "evidence" || (supplement && kind === "source")));
  const contextPurpose = KnowledgePurpose.safeParse(
    capability === "knowledge.context.get" ? data.purpose : supplement?.purpose,
  ).data;
  const purpose =
    capability === "vault.exportPackage" ? "export" : history || evidenceRead ? "evidence" : contextPurpose || "recall";
  return {
    paths,
    ids,
    purpose,
    subtree: (write && !capability.startsWith("notes.draft.")) || history,
    whole,
    ...(governedSync && { governedSync: true as const }),
    ...(indexManagement && { indexManagement: true as const }),
    ...(capability === "notes.save" && { noteEdit: true as const }),
    ...(capability === "notes.delete" && { managedDelete: true as const }),
    ...(/^history\.(timeline|read|checkpoint)$/.test(capability) && { managedHistory: true as const }),
  };
}
