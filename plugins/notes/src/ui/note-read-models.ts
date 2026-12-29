import type { useQueryClient } from "@huhu/workbench";

const fileLists = [
  "notes.list",
  "notes.tags",
  "notes.folders",
  "notes.backlinks",
  "notes.templates.list",
  "vault.list",
  "vault.search",
  "vault.indexSnapshot",
  "vault.indexEntries",
  "home.notes.recent",
  "home.summary",
  "ledger.references.list",
];
const archiveLists = ["archives.list", "archives.read", "archives.types.list"];
const memory = [
  "knowledge.read",
  "knowledge.search",
  "knowledge.sources.list",
  "knowledge.context.get",
  "knowledge.describe",
  "memory.timeline",
];
const timelines = ["history.timeline", "history.timelinePage"];
const models = {
  files: [...fileLists, ...archiveLists, ...timelines, "git.history"],
  archives: [...fileLists, ...archiveLists],
  favorites: ["notes.list", "home.notes.recent", "home.summary"],
  history: [...timelines, "history.read"],
  memory,
  restore: [
    ...memory,
    "knowledge.restore.status",
    "knowledge.policy.read",
    "knowledge.sessions.search",
    "memory.skills.list",
    "memory.skills.read",
    "memory.cleanup.list",
    "memory.cleanup.read",
    "wiki.pages",
    "wiki.status",
    "wiki.activity",
    "wiki.history",
  ],
  model: [
    "knowledge.model.read",
    "knowledge.jobs.list",
    "knowledge.jobs.read",
    "knowledge.jobs.plan",
    "knowledge.describe",
  ],
};

export function refreshNoteReads(
  cache: ReturnType<typeof useQueryClient>,
  vaultId: string,
  scope: keyof typeof models,
) {
  const affected = new Set(models[scope]);
  return cache.invalidateQueries({
    predicate: ({ queryKey: [id, capability] }) =>
      id === vaultId && typeof capability === "string" && affected.has(capability),
  });
}
