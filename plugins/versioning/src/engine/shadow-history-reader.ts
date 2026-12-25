import { errors } from "@huhu/contracts";
import { normalizeRelPath } from "@huhu/vault";
import { gitSignal, type GitRunner } from "./git.js";
import type { HistoryEntry, HistorySource } from "./history.js";

export const SHADOW_PAGE = 50;
const OID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
const invalid = () => errors.versionConflict("文件历史父关系已变化或无法确认，请重新读取时间线。");
export type ShadowPosition = { commit: string; path: string };
type NamedEntry = { id: string; at: string; subject: string };
type FollowEntry = NamedEntry & { changes: { code: string; from: string; to: string }[] };
export type ShadowStep = { entry: HistoryEntry | null; next: ShadowPosition | null };

function relative(value: string | undefined) {
  if (!value || normalizeRelPath(value) !== value) throw invalid();
  return value;
}

function oid(value: string | undefined) {
  if (!value || !OID.test(value)) throw invalid();
  return value;
}

const run = (git: GitRunner, args: string[], signal?: AbortSignal, okCodes?: number[]) =>
  git.run(["--no-replace-objects", "--no-optional-locks", ...args], {
    ...gitSignal(signal),
    ...(okCodes && { okCodes }),
  });

function parseNamed(stdout: string): NamedEntry[] {
  if (!stdout) return [];
  const parts = stdout.split("\0");
  if (parts.pop() !== "" || parts.length % 3 || parts.length / 3 > SHADOW_PAGE) throw invalid();
  const rows: NamedEntry[] = [];
  for (let i = 0; i < parts.length; i += 3) {
    const id = oid(parts[i]),
      at = parts[i + 1],
      subject = parts[i + 2];
    if (!at || subject === undefined) throw invalid();
    rows.push({ id, at, subject });
  }
  return rows;
}

async function named(git: GitRunner, range: string[], paths: readonly string[], signal?: AbortSignal) {
  const result = await run(
    git,
    [
      "log",
      "--first-parent",
      "--max-count=" + SHADOW_PAGE,
      "--fixed-strings",
      ...paths.map((p) => "--grep=|" + p),
      "-z",
      "--format=%H%x00%cI%x00%s",
      ...range,
    ],
    signal,
  );
  return parseNamed(result.stdout);
}

function parseFollow(stdout: string): FollowEntry[] {
  if (!stdout) return [];
  const parts = stdout.split("\0");
  const rows: FollowEntry[] = [];
  let i = 0;
  while (i < parts.length - 1) {
    if (parts[i++] !== "") throw invalid();
    const id = oid(parts[i++]),
      at = parts[i++],
      subject = parts[i++];
    if (!at || subject === undefined) throw invalid();
    const changes: FollowEntry["changes"] = [];
    while (i < parts.length && parts[i] !== "") {
      const status = parts[i++]!.trimStart();
      const code = status[0];
      if (!code || !["A", "C", "M", "R"].includes(code)) throw invalid();
      const from = relative(parts[i++]);
      const to = code === "R" || code === "C" ? relative(parts[i++]) : from;
      changes.push({ code, from, to });
    }
    rows.push({ id, at, subject, changes });
    if (rows.length > SHADOW_PAGE) throw invalid();
  }
  return rows;
}

/** Jump over irrelevant ordinary history without showing its commit metadata.
 * Both candidate streams are bounded, and the newer candidate is chosen by
 * the real parent relation, never by wall-clock time or the object's hash. */
export async function nextShadowPosition(
  git: GitRunner,
  position: ShadowPosition,
  signal?: AbortSignal,
): Promise<ShadowPosition | null> {
  const changed = (
    await run(
      git,
      [
        "log",
        "--follow",
        "--first-parent",
        "--diff-filter=ACMR",
        "--max-count=1",
        "--format=%H",
        position.commit,
        "--",
        position.path,
      ],
      signal,
    )
  ).stdout.trim();
  const follow = changed ? oid(changed) : null;
  const candidates = await named(git, [position.commit], [position.path], signal);
  const checkpoint = candidates.find(({ subject }) => subject.endsWith("|" + position.path))?.id;
  // --grep searches the message, not only the subject. A full batch of
  // incidental matches does not prove that an exact named checkpoint is absent.
  if (!checkpoint && candidates.length === SHADOW_PAGE) return position;
  if (!follow && !checkpoint) return null;
  if (!follow || !checkpoint || follow === checkpoint) return { commit: follow ?? checkpoint!, path: position.path };
  if ((await run(git, ["merge-base", "--is-ancestor", follow, checkpoint], signal, [1])).code === 0)
    return { commit: checkpoint, path: position.path };
  if ((await run(git, ["merge-base", "--is-ancestor", checkpoint, follow], signal, [1])).code === 0)
    return { commit: follow, path: position.path };
  throw invalid();
}

function parentRows(stdout: string, head: string) {
  const rows = stdout
    .trim()
    .split(/\r?\n/u)
    .map((line) => {
      const [id, parent, ...extra] = line.split(" ");
      // Shadow history is a single-parent chain. An unexpected merge is
      // not permission to silently discard its other history.
      if (extra.length) throw invalid();
      return { id: oid(id), parent: parent ? oid(parent) : null };
    });
  if (
    !rows.length ||
    rows.length > SHADOW_PAGE ||
    rows[0]?.id !== head ||
    rows.slice(1).some((row, i) => rows[i]?.parent !== row.id)
  )
    throw invalid();
  return rows;
}

function entry(row: NamedEntry, file: string): HistoryEntry {
  const [source = "edit", title = ""] = row.subject.split("|");
  return { id: row.id, at: row.at, source: source as HistorySource, title: title || null, path: file, size: 0 };
}

/** Each Git log/rev-list output contains at most fifty commits. Walk their
 * actual first-parent order; track the selected file through renames and stop
 * at a copy boundary. Empty checkpoint commits have the original named path. */
export async function readShadowWindow(
  git: GitRunner,
  position: ShadowPosition,
  signal?: AbortSignal,
): Promise<ShadowStep[]> {
  const ordered = parentRows(
    (await run(git, ["rev-list", "--first-parent", "--parents", "--max-count=" + SHADOW_PAGE, position.commit], signal))
      .stdout,
    position.commit,
  );
  const boundary = ordered.at(-1)!.parent;
  const range = [position.commit, ...(boundary ? ["^" + boundary] : [])];
  const followed = parseFollow(
    (
      await run(
        git,
        [
          "log",
          "--follow",
          "--first-parent",
          "--max-count=" + SHADOW_PAGE,
          "--diff-filter=ACMR",
          "--no-ext-diff",
          "--no-textconv",
          "--no-color",
          "--name-status",
          "-z",
          "--format=%x00%H%x00%cI%x00%s",
          ...range,
          "--",
          position.path,
        ],
        signal,
      )
    ).stdout,
  );
  const windowIds = new Set(ordered.map(({ id }) => id));
  if (followed.some(({ id }) => !windowIds.has(id)) || new Set(followed.map(({ id }) => id)).size !== followed.length)
    throw invalid();
  const byId = new Map(followed.map((row) => [row.id, row]));
  const aliases = new Set([position.path]);
  const transitions = new Map<string, { file: string; row: FollowEntry | undefined; next: ShadowPosition | null }>();
  let file = position.path;
  for (const current of ordered) {
    const row = byId.get(current.id);
    let previousFile = file;
    let copied = false;
    if (row) {
      const matching = row.changes.filter((change) => change.to === file);
      if (matching.length !== 1) throw invalid();
      const change = matching[0]!;
      copied = change.code === "C";
      if (change.code === "R") {
        previousFile = change.from;
        aliases.add(previousFile);
      }
    }
    const next = copied || !current.parent ? null : { commit: current.parent, path: previousFile };
    transitions.set(current.id, { file, row, next });
    if (!next) break;
    file = previousFile;
  }
  const namedRows = await named(git, range, [...aliases], signal);
  if (
    namedRows.some(({ id }) => !windowIds.has(id)) ||
    new Set(namedRows.map(({ id }) => id)).size !== namedRows.length
  )
    throw invalid();
  const namedById = new Map(namedRows.map((row) => [row.id, row]));
  return [...transitions].map(([id, { file: selected, row, next }]) => {
    const checkpoint = namedById.get(id);
    return {
      entry: row
        ? entry(row, selected)
        : checkpoint?.subject.endsWith("|" + selected)
          ? entry(checkpoint, selected)
          : null,
      next,
    };
  });
}
