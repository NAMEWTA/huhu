import type { TaskPickerPage } from "@huhu/contracts";
import type { EngineClient } from "../engine-client/client.js";
import { recentlyVisitedNotes } from "../state/open-request.js";
import type { PaletteSearchHit } from "./CommandPalette.js";

export type PaletteMode = "all" | "commands" | "notes" | "tags" | "tasks";
export type PaletteQuery = { mode: PaletteMode; text: string };
export function paletteQuery(raw: string): PaletteQuery {
  const quoted = raw.length > 1 && raw.startsWith('"') && raw.endsWith('"');
  if (quoted || raw.startsWith(" ")) return { mode: "all", text: raw.trim().replace(/^"|"$/g, "") };
  const q = raw.trim();
  const mode = q.startsWith(">")
    ? "commands"
    : q.startsWith("@")
      ? "notes"
      : q.startsWith("#")
        ? "tags"
        : q.startsWith(":")
          ? "tasks"
          : "all";
  return { mode, text: mode === "all" ? q : q.slice(1).trim() };
}
type Visibility = { notes: boolean; tasks: boolean; allows(name: string): boolean };
export function wantsSearch({ mode, text }: PaletteQuery, access: Visibility) {
  const { notes, tasks, allows } = access;
  if (mode === "commands") return false;
  if (mode === "tasks") return tasks && allows("tasks.picker");
  if (mode === "tags") return notes && allows("notes.tags") && allows("notes.list");
  if (mode === "notes") return notes && (text ? allows("vault.search") : allows("notes.list"));
  return (notes || tasks) && allows("vault.search") && (text.length >= 2 || /\p{Script=Han}/u.test(text));
}

async function taskHits(client: EngineClient, query: string, signal: AbortSignal) {
  const hits: PaletteSearchHit[] = [];
  let cursor: string | null = null;
  const seen = new Set<string>();
  do {
    const page: TaskPickerPage = await client.call(
      "tasks.picker",
      { query, limit: 50, ...(cursor && { cursor }) },
      { signal },
    );
    signal.throwIfAborted();
    for (const row of page.choices) {
      if (!query && row.status !== "open") continue;
      hits.push({ kind: "task", id: row.id, title: row.title, path: "" });
      if (hits.length === 8) return hits;
    }
    cursor = page.nextCursor;
    if (cursor && seen.has(cursor)) throw new Error("任务分页没有前进");
    if (cursor) seen.add(cursor);
  } while (cursor);
  return hits;
}

export async function paletteHits(
  client: EngineClient,
  { mode, text }: PaletteQuery,
  access: Visibility,
  signal: AbortSignal,
): Promise<PaletteSearchHit[]> {
  if (mode === "tasks") return taskHits(client, text, signal);
  if (mode === "tags") {
    const tags = await client.call<{ tag: string; count: number }[]>("notes.tags", {}, { signal });
    return tags
      .filter(({ tag }) => tag.toLowerCase().includes(text.toLowerCase()))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, 12)
      .map(({ tag, count }) => ({ kind: "tag", id: tag, path: "", title: "#" + tag, detail: count + " 篇笔记" }));
  }
  if (mode === "notes" && !text) {
    const visited = recentlyVisitedNotes(client);
    if (!visited.length) return [];
    // Only session-local identities survive between openings. The current
    // subject must be allowed to see the path and title on this exact read.
    const visible = await client.call<{ path: string; title: string }[]>("notes.list", { filter: "all" }, { signal });
    const rows = new Map(visible.map((note) => [note.path, note]));
    return visited.flatMap((path) => {
      const note = rows.get(path);
      return note ? [{ path, title: note.title, kind: "note" }] : [];
    });
  }
  const { hits } = await client.call<{ hits: PaletteSearchHit[] }>(
    "vault.search",
    { query: text, limit: mode === "notes" ? 50 : 8 },
    { signal },
  );
  return hits
    .filter((hit) =>
      mode === "notes"
        ? access.notes && (hit.archive || hit.kind === "wiki" || hit.kind === "note" || hit.kind === "archive")
        : hit.kind === "task"
          ? access.tasks
          : access.notes,
    )
    .slice(0, 8);
}
