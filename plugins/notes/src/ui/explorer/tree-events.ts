import { NoteIndexDeltaSchema, type HuhuEvent } from "@huhu/contracts";
import type { ListedDirState } from "./filesDeps.js";

type TreeChange = { type: "access"; suspended?: boolean } | { type: "structure"; paths: string[] };

// Only an authoritative ordinary file commit can skip listing entirely. An unknown
// modification can also be an external replacement, including a changed symlink.
export function treeChange(event: Pick<HuhuEvent, "type" | "payload">): TreeChange | undefined {
  const p = event.payload;
  if (event.type === "engine.closing") return { type: "access", suspended: true };
  if (event.type === "knowledge.policyChanged") return { type: "access" };
  if (event.type === "plugin.stateChanged" && "id" in p && p.id === "notes" && "state" in p)
    return { type: "access", suspended: p.state !== "active" };
  if (event.type === "entity.changed" && "kind" in p) {
    if (p.kind === "tool-access" || (p.kind === "plugins" && "id" in p && p.id === "notes")) return { type: "access" };
    if (p.kind !== "note" && p.kind !== "archive") return;
    if ("path" in p && p.path) return { type: "structure", paths: [p.path] };
    // In-process creates, moves and deletions may arrive with an opaque note ID only.
    return { type: "structure", paths: [] };
  }
  if (event.type === "vault.dirChanged" && "path" in p) return { type: "structure", paths: [p.path ?? ""] };
  if (event.type !== "vault.fileChanged" || !("change" in p)) return;
  if (p.change === "modified") {
    if (p.writeId && p.version) return;
    const delta = NoteIndexDeltaSchema.safeParse(p.noteIndex);
    if (delta.success && delta.data.entry.type === "file" && delta.data.entry.path === p.path) return;
  }
  if (p.change === "renamed" && !p.from) return { type: "structure", paths: [] };
  return { type: "structure", paths: p.from ? [p.from, p.path] : [p.path] };
}

export function dropChangedDirectories(previous: Map<string, ListedDirState>, paths: readonly string[]) {
  if (!paths.length || paths.includes("")) return new Map<string, ListedDirState>();
  const next = new Map(previous);
  for (const path of paths) {
    const slash = path.lastIndexOf("/");
    next.delete(slash < 0 ? "" : path.slice(0, slash));
    for (const dir of next.keys()) if (dir === path || dir.startsWith(path + "/")) next.delete(dir);
  }
  return next;
}
