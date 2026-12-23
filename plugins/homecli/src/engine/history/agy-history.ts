import { closeSync, fstatSync, lstatSync, openSync, readSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

type PlatformPath = typeof path.posix;
export type AgySummary = { id: string; directories: string[]; title?: string; at?: string };
const maxIndexBytes = 4 * 1024 * 1024;
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);

export function agyDirectory(value: unknown, paths: PlatformPath): string | undefined {
  const raw = text(value);
  if (!raw) return undefined;
  try {
    const directory = raw.startsWith("file:") ? fileURLToPath(raw, { windows: paths === path.win32 }) : raw;
    return paths.isAbsolute(directory) && !/[\p{Cc}]/u.test(directory) ? paths.normalize(directory) : undefined;
  } catch {
    return undefined;
  }
}

function date(value: unknown) {
  const time =
    typeof value === "number"
      ? new Date(value < 1e11 ? value * 1_000 : value)
      : new Date(typeof value === "string" ? value : "");
  return Number.isNaN(time.getTime()) ? undefined : time.toISOString();
}

export function parseAgyIndex(bytes: Buffer, paths: PlatformPath, entries = new Map<string, AgySummary>()) {
  for (const line of bytes.toString("utf8").split("\n")) {
    try {
      const row = JSON.parse(line) as Record<string, unknown>;
      const id = text(row["conversationId"] ?? row["conversation_id"]);
      const cwd = agyDirectory(row["workspace"] ?? row["cwd"], paths);
      if (!id || !idPattern.test(id) || !cwd) continue;
      const prior = entries.get(id);
      const title = prior?.title ?? text(row["display"] ?? row["content"]);
      const at = date(row["timestamp"] ?? row["created_at"]);
      const updated = at && (!prior?.at || at > prior.at) ? at : prior?.at;
      entries.set(id, {
        id,
        directories: prior?.directories.length ? prior.directories : [cwd],
        ...(title && { title }),
        ...(updated && { at: updated }),
      });
    } catch {
      // The log can include truncated, obsolete or partially written rows.
    }
  }
  return entries;
}

function databaseSummaries(file: string, entries: Map<string, AgySummary>, id?: string) {
  try {
    if (!nativeAgyFile(file)) return;
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const columns =
        "SELECT conversation_id, title, preview, last_modified_time, last_user_input_time, workspace_uris FROM conversation_summaries";
      const rows = id ? db.prepare(columns + " WHERE conversation_id = ?").iterate(id) : db.prepare(columns).iterate();
      for (const row of rows) {
        const key = text(row["conversation_id"]);
        if (!key || !idPattern.test(key) || typeof row["workspace_uris"] !== "string") continue;
        let uris: unknown;
        try {
          uris = JSON.parse(row["workspace_uris"]);
        } catch {
          uris = [row["workspace_uris"]];
        }
        const directories = (Array.isArray(uris) ? uris : []).flatMap((uri) => agyDirectory(uri, path) ?? []);
        const prior = entries.get(key);
        const title = text(row["title"]) ?? text(row["preview"]) ?? prior?.title;
        const at = date(row["last_modified_time"]) ?? date(row["last_user_input_time"]) ?? prior?.at;
        entries.set(key, {
          id: key,
          directories: directories.length ? directories : (prior?.directories ?? []),
          ...(title && { title }),
          ...(at && { at }),
        });
      }
    } finally {
      db.close();
    }
  } catch {
    // A missing, locked or unsupported database still leaves the JSONL index and transcripts.
  }
}

export function nativeAgyFile(file: string) {
  try {
    return realpathSync(file) === file && lstatSync(file).isFile();
  } catch {
    return false;
  }
}

const fullTranscriptName = "transcript_full.jsonl";
const compactTranscriptName = "transcript.jsonl";

export function agyTranscriptPaths(root: string, id: string, paths = path) {
  return [
    paths.join(root, "brain", id, ".system_generated", "logs", fullTranscriptName),
    paths.join(root, "brain", id, ".system_generated", "logs", compactTranscriptName),
    paths.join(root, "brain", id, fullTranscriptName),
    paths.join(root, "brain", id, compactTranscriptName),
  ];
}

export function isFullAgyTranscript(file: string, paths = path) {
  return paths.basename(file) === fullTranscriptName;
}

export function agyConversationRoot(file: string, id: string) {
  const base = path.basename(file);
  if (base === fullTranscriptName || base === compactTranscriptName) {
    const logsProfile = path.dirname(path.dirname(path.dirname(path.dirname(path.dirname(file)))));
    if (file === path.join(logsProfile, "brain", id, ".system_generated", "logs", base)) return logsProfile;
    const directRoot = path.dirname(path.dirname(path.dirname(file)));
    if (file === path.join(directRoot, "brain", id, base)) return directRoot;
  }
  return /^(conversation_summaries\.db|history\.jsonl)$/u.test(base) ? path.dirname(file) : undefined;
}

export function agySummaries(root: string, onlyId?: string) {
  const entries = new Map<string, AgySummary>();
  const index = path.join(root, "history.jsonl");
  if (nativeAgyFile(index)) {
    try {
      const fd = openSync(index, "r");
      try {
        const length = fstatSync(fd).size;
        const buffer = Buffer.alloc(Math.min(length, maxIndexBytes));
        const offset = length - buffer.length;
        const bytes = buffer.subarray(0, readSync(fd, buffer, 0, buffer.length, offset));
        const newline = bytes.indexOf(10);
        parseAgyIndex(offset ? bytes.subarray(newline === -1 ? bytes.length : newline + 1) : bytes, path, entries);
      } finally {
        closeSync(fd);
      }
    } catch {
      // The CLI can replace the index while scanning.
    }
  }
  const db = path.join(root, "conversation_summaries.db");
  databaseSummaries(db, entries, onlyId);
  let conversations: string[];
  if (onlyId) conversations = idPattern.test(onlyId) ? [onlyId] : [];
  else {
    let brain: string[] = [];
    try {
      brain = readdirSync(path.join(root, "brain"), { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && idPattern.test(entry.name))
        .map(({ name }) => name);
    } catch {
      // A metadata-only profile may have no brain directory yet.
    }
    conversations = [...new Set([...entries.keys(), ...brain])];
  }
  return conversations.flatMap((id) => {
    const transcript = agyTranscriptPaths(root, id).find(nativeAgyFile);
    const summary = entries.get(id);
    const file = transcript ?? (summary && [db, index].find(nativeAgyFile));
    return file
      ? [
          {
            summary: summary ?? { id, directories: [] },
            file,
            partial: !transcript || !isFullAgyTranscript(transcript),
          },
        ]
      : [];
  });
}
