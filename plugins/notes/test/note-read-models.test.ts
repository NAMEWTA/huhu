import { expect, test } from "vitest";
import { refreshNoteReads } from "../src/ui/note-read-models.js";

test.each([
  ["files", "vault.indexSnapshot", "knowledge.jobs.list"],
  ["archives", "archives.types.list", "knowledge.search"],
  ["history", "history.timeline", "vault.indexSnapshot"],
  ["history", "history.timelinePage", "git.history"],
  ["files", "history.timelinePage", "git.status"],
  ["favorites", "notes.list", "history.timeline"],
  ["memory", "knowledge.context.get", "vault.list"],
  ["model", "knowledge.jobs.plan", "notes.backlinks"],
  ["restore", "knowledge.restore.status", "notes.tags"],
] as const)("%s 回执只刷新同一库内关联的读模型", async (scope, required, unrelated) => {
  const queries = [
    "tasks.list",
    "automations.plans.list",
    "settings.get",
    "vault.location",
    unrelated,
    required,
  ].flatMap((capability) => ["current", "other"].map((id) => ({ queryKey: [id, capability, {}] })));
  const stale: unknown[] = [];
  const cache = {
    async invalidateQueries({ predicate }: { predicate: (query: { queryKey: unknown[] }) => boolean }) {
      stale.push(...queries.filter(predicate));
    },
  };
  await refreshNoteReads(cache as unknown as Parameters<typeof refreshNoteReads>[0], "current", scope);
  expect(stale).toEqual([{ queryKey: ["current", required, {}] }]);
});
