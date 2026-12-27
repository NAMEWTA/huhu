import { NoteIndexDeltaSchema, type HuhuEvent } from "@huhu/contracts";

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
    // Retire pending paths immediately, before the new rule version arrives.
    if (p.kind === "notes-display-rules") return { type: "structure", paths: [] };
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

export function changedDirectories(paths: Iterable<string>) {
  const changed = new Set(paths);
  if (!changed.size || changed.has("")) return () => true;
  const parents = new Set<string>();
  for (const path of changed) parents.add(path.slice(0, Math.max(0, path.lastIndexOf("/"))));
  return (dir: string) => {
    if (parents.has(dir) || changed.has(dir)) return true;
    // Only a changed ancestor invalidates its subtree, not a sibling with the same prefix.
    for (let slash = dir.indexOf("/"); slash >= 0; slash = dir.indexOf("/", slash + 1)) {
      if (changed.has(dir.slice(0, slash))) return true;
    }
    return false;
  };
}
