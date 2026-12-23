import type { useEngine } from "@huhu/workbench";
import type { Worktree, WorktreeListing } from "../../engine/project-worktrees.js";
import { agentById, agentIds, type AgentId } from "../../shared/catalog.js";
import type {
  WorkbenchHistoryRow,
  WorkbenchHistorySource,
  WorkbenchHistoryWindow,
} from "../../shared/native-history.js";
import { spaceCanLaunch, type Space } from "../../shared/space.js";
import { worktreeForDirectory } from "../WorkspaceWorktrees.js";

type Client = Pick<ReturnType<typeof useEngine>, "call" | "vaultId">;
export type Range = "directory" | "project" | "machine";
export type Options = {
  range: Range;
  provider: AgentId | "";
  providers: readonly AgentId[];
  query: string;
  pinned: boolean;
  hideEmpty: boolean;
  dialogue: boolean;
  group: "date" | "project" | "folder" | "agent" | "none";
  sort: "updated" | "first";
  limit: number;
};
export const defaults: Options = {
  range: "directory",
  provider: "",
  providers: agentIds,
  query: "",
  pinned: false,
  hideEmpty: false,
  dialogue: false,
  group: "date",
  sort: "updated",
  limit: 12,
};
export type Source = {
  space: Space;
  root: string;
  checkoutRoot?: string | undefined;
  branch?: string | null | undefined;
  blocked?: boolean;
};
export type Context = {
  space: Space;
  checkoutRoot?: string | undefined;
  spaces?: Space[] | undefined;
  worktrees?: Worktree[] | undefined;
  remote?: boolean;
  coreId?: string | undefined;
  desktop?: boolean;
};
export type HistoryAction = "resume" | "fork";
export type HistorySelection = {
  provider: AgentId;
  nativeSessionId: string;
  historyId: string;
  historyRevision: string;
  allSpaces: false;
};
type Base = {
  provider: AgentId;
  nativeSessionId: string;
  title: string;
  cwd: string;
  updatedAt: string;
  partial?: boolean | undefined;
  pinned: boolean;
};
type Local = Base & {
  historyId: string;
  revision: string;
  active: boolean;
  possiblyActive: boolean;
  canResume: boolean;
  canFork: boolean;
  resumeBlocked: string | null;
  forkBlocked: string | null;
};
type Browse = { entries: Local[]; nextOffset: number | null; skipped: number; limitedProviders: AgentId[] };
export type Row = Base & {
  key: string;
  owner: Source;
  source: WorkbenchHistorySource | HistorySelection;
  local?: Local;
  sample?: { first: string | null; empty: boolean; match: string | undefined };
};
export type Transcript = {
  messages: { role: "user" | "assistant" | "tool"; text: string; at: string | null }[];
  truncated: boolean;
  unavailable?: "missing" | "changed";
};
export type Catalog = { rows: Row[]; skipped: number; limited: boolean; errors: string[] };

export function rootsFor(context: Context, listings: ReadonlyMap<string, Worktree[] | null>) {
  const { space } = context;
  const roots: Source[] = [];
  const sameMachine = [
    space,
    ...(context.spaces ?? []).filter((item) => item.id !== space.id && item.machineId === space.machineId),
  ];
  for (const item of sameMachine) {
    if (!item.root) continue;
    const trees = listings.get(item.id) ?? [];
    const main = trees.find(({ root }) => root === item.root);
    // Keep unverifiable roots in the ownership tree so their parent cannot claim their records.
    const blocked = item.hidden || !spaceCanLaunch(item) || listings.get(item.id) === null;
    roots.push({
      space: item,
      root: item.root,
      branch: main?.branch,
      blocked: blocked || main?.availability === "missing",
    });
    for (const tree of trees) {
      if (tree.root !== item.root)
        roots.push({
          space: item,
          root: tree.root,
          checkoutRoot: tree.root,
          branch: tree.branch,
          blocked: blocked || tree.availability === "missing",
        });
    }
  }
  return roots;
}

export function owns(roots: Source[], owner: Source, directory: string) {
  // The host resolves symlinks and checks the authorization. Never widen that result.
  if (owner.blocked || /(^|[\\/])\.\.?([\\/]|$)/u.test(directory) || !/^(?:\/|[a-z]:[\\/]|\\\\)/iu.test(directory))
    return false;
  if (worktreeForDirectory(roots, directory) !== owner) return false;
  return !roots.some(
    (other) =>
      other !== owner && worktreeForDirectory([owner], other.root) && worktreeForDirectory([other], owner.root),
  );
}

export function localInput(row: Row) {
  return { spaceId: row.owner.space.id, checkoutRoot: row.owner.checkoutRoot, ...row.source };
}

function remoteRow(entry: WorkbenchHistoryRow & { pinned: boolean }, owner: Source, key: string): Row {
  const { title, cwd, updatedAt, partial, pinned, ...source } = entry;
  return {
    title,
    cwd,
    updatedAt,
    partial,
    pinned,
    source,
    provider: source.provider,
    nativeSessionId: source.nativeSessionId,
    owner,
    key,
  };
}

// Check live state as well as the host's revision-bound read.
export async function verifyLocal(engine: Client, row: Row, signal: AbortSignal, action?: HistoryAction) {
  const source = row.source;
  if (!("historyId" in source)) return;
  let offset = 0;
  for (;;) {
    const page = await engine.call<Browse>(
      "homecli.history.local.list",
      {
        spaceId: row.owner.space.id,
        checkoutRoot: row.owner.checkoutRoot,
        allSpaces: false,
        filter: "all",
        provider: source.provider,
        query: source.nativeSessionId,
        offset,
        limit: 50,
      },
      { signal },
    );
    signal.throwIfAborted();
    const item = page.entries.find(
      (entry) =>
        entry.provider === source.provider &&
        entry.historyId === source.historyId &&
        entry.nativeSessionId === source.nativeSessionId,
    );
    if (item) {
      if (item.revision !== source.historyRevision || item.cwd !== row.cwd) throw new Error("来源已变化，请刷新历史。");
      if (item.active !== row.local?.active || item.possiblyActive !== row.local?.possiblyActive)
        throw new Error("会话状态已变化，请刷新历史。");
      if (action && (item.active || item.possiblyActive || !(action === "resume" ? item.canResume : item.canFork)))
        throw new Error("原会话当前无法启动，请核对会话列表。");
      return;
    }
    if (page.nextOffset === null || page.nextOffset <= offset) break;
    offset = page.nextOffset;
  }
  throw new Error("来源文件缺失或已撤权，请刷新历史。");
}

export async function readTranscript(engine: Client, row: Row, signal: AbortSignal): Promise<Transcript> {
  const source = row.source;
  if ("historyId" in source) return engine.call("homecli.history.local.read", localInput(row), { signal });
  const messages: Transcript["messages"] = [];
  const seen = new Set<string>();
  const cursors = new Set<string>();
  let cursor: string | null = null;
  let truncated = false;
  do {
    const page: WorkbenchHistoryWindow = await engine.call(
      "homecli.history.read",
      { source, ...(cursor && { cursor }), limit: 40 },
      { signal },
    );
    signal.throwIfAborted();
    if (Object.entries(source).some(([key, value]) => page.source[key as keyof WorkbenchHistorySource] !== value))
      throw new Error("目标历史来源不匹配。");
    if (page.state === "changed" || page.state === "missing")
      return { messages: [], truncated: true, unavailable: page.state };
    truncated ||= page.state === "partial";
    for (const { eventId, role, quote, at } of page.fragments) {
      if (seen.has(eventId)) continue;
      seen.add(eventId);
      messages.push({ role, text: quote, at });
    }
    if (page.cursor && cursors.has(page.cursor)) throw new Error("历史游标未前进，请刷新。");
    if (page.cursor) cursors.add(page.cursor);
    cursor = page.cursor;
    // Keep the preview bounded. Use the host's tail window for long records.
    if (cursor && (messages.length >= 40 || cursors.size >= 3)) {
      const tail = await engine.call<WorkbenchHistoryWindow>(
        "homecli.history.read",
        { source, tail: true, limit: 4 },
        { signal },
      );
      if (Object.entries(source).some(([key, value]) => tail.source[key as keyof WorkbenchHistorySource] !== value))
        throw new Error("目标历史来源不匹配。");
      if (tail.state === "changed" || tail.state === "missing")
        return { messages: [], truncated: true, unavailable: tail.state };
      for (const { eventId, role, quote, at } of tail.fragments)
        if (!seen.has(eventId)) messages.push({ role, text: quote, at });
      return { messages, truncated: true };
    }
  } while (cursor);
  return { messages, truncated };
}

const normalize = (text: string) => text.normalize("NFC").toLocaleLowerCase();
export function matches(row: Row, query: string) {
  return [
    row.title,
    row.nativeSessionId,
    row.cwd,
    row.owner.branch,
    agentById(row.provider)?.displayName,
    row.sample?.match,
  ].some((text) => text && normalize(text).includes(normalize(query.trim())));
}
export function ordered(rows: Row[], options: Options, provider: AgentId | "") {
  const date = (row: Row) => {
    const parsed = Date.parse(options.sort === "first" ? (row.sample?.first ?? "") : row.updatedAt);
    return Number.isFinite(parsed) ? parsed : -Infinity;
  };
  return rows
    .filter(
      (row) =>
        (!provider || row.provider === provider) &&
        options.providers.includes(row.provider) &&
        (!options.pinned || row.pinned) &&
        (!options.hideEmpty || !row.sample?.empty) &&
        matches(row, options.query),
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || date(b) - date(a));
}

export async function collect(
  engine: Client,
  context: Context,
  options: Options,
  signal: AbortSignal,
): Promise<Catalog> {
  const { range, provider } = options;
  const { space, remote, checkoutRoot } = context;
  const result: Catalog = { rows: [], limited: false, skipped: 0, errors: [] };
  if (!spaceCanLaunch(space) || space.hidden) return { ...result, errors: ["当前目录未授权。"] };
  const listings = new Map<string, Worktree[] | null>([[space.id, context.worktrees ?? []]]);
  if (range === "machine" && context.desktop) {
    for (const item of context.spaces ?? []) {
      if (item.id === space.id || item.machineId !== space.machineId || item.hidden || !spaceCanLaunch(item)) continue;
      signal.throwIfAborted();
      try {
        const input = { spaceId: item.id, spaceRevision: item.revision };
        if (
          await engine.call(remote ? "homecli.workspaces.gitSummary" : "homecli.workspaces.local.gitSummary", input, {
            signal,
          })
        ) {
          const listing = await engine.call<WorktreeListing>(
            remote ? "homecli.workspaces.worktrees" : "homecli.workspaces.local.worktree.list",
            input,
            { signal },
          );
          if (!listing.worktrees.length) throw new Error("工作树列表为空。");
          listings.set(item.id, listing.worktrees);
        }
      } catch {
        signal.throwIfAborted();
        listings.set(item.id, null);
        result.errors.push(`「${item.name}」的工作树无法核对，已跳过该项目。`);
      }
    }
  }
  const roots = rootsFor(context, listings);
  if (
    checkoutRoot &&
    !roots.some((owner) => owner.space.id === space.id && owner.root === checkoutRoot && !owner.blocked)
  ) {
    return { ...result, errors: ["工作树已解绑或未授权。"] };
  }
  const seen = new Set<string>();
  const accept = (row: Row) => {
    if (!owns(roots, row.owner, row.cwd) || seen.has(row.key)) return;
    seen.add(row.key);
    result.rows.push(row);
  };
  for (const owner of roots) {
    if (
      owner.blocked ||
      (range !== "machine" && owner.space.id !== space.id) ||
      (range === "directory" && owner.root !== (checkoutRoot ?? space.root))
    )
      continue;
    const spaceId = owner.space.id;
    const scope = { spaceId, checkoutRoot: owner.checkoutRoot };
    const providers = provider ? [provider] : agentIds;
    for (const id of remote ? providers : [provider]) {
      signal.throwIfAborted();
      try {
        if (remote) {
          const target = { ...scope, machineId: space.machineId, spaceRevision: owner.space.revision, provider: id };
          const page = await engine.call<{ entries: (WorkbenchHistoryRow & { pinned: boolean })[]; limited: boolean }>(
            "homecli.history.list",
            target,
            { signal },
          );
          result.limited ||= page.limited;
          for (const entry of page.entries) {
            if (
              entry.vaultId !== engine.vaultId ||
              (context.coreId && entry.coreId !== context.coreId) ||
              entry.machineId !== target.machineId ||
              entry.spaceId !== spaceId ||
              entry.spaceRevision !== target.spaceRevision ||
              entry.provider !== id ||
              entry.checkoutRoot !== scope.checkoutRoot
            )
              continue;
            accept(
              remoteRow(
                entry,
                owner,
                JSON.stringify([entry.coreId, entry.profileId, id, entry.sourceId, entry.sourceRevision]),
              ),
            );
          }
          continue;
        }
        let offset = 0;
        for (;;) {
          const page = await engine.call<Browse>(
            "homecli.history.local.list",
            {
              ...scope,
              allSpaces: false,
              query: "",
              filter: "all",
              provider: provider || undefined,
              offset,
              limit: 50,
            },
            { signal },
          );
          signal.throwIfAborted();
          if (!offset) result.skipped += page.skipped;
          result.limited ||= Boolean(page.limitedProviders.length);
          for (const entry of page.entries) {
            const { provider, historyId, nativeSessionId, revision } = entry;
            const source: HistorySelection = {
              provider,
              historyId,
              nativeSessionId,
              historyRevision: revision,
              allSpaces: false,
            };
            accept({ ...entry, owner, local: entry, source, key: JSON.stringify([spaceId, provider, historyId]) });
          }
          if (page.nextOffset === null) break;
          if (!Number.isSafeInteger(page.nextOffset) || page.nextOffset <= offset)
            throw new Error("历史分页未前进，请刷新。");
          offset = page.nextOffset;
        }
      } catch (failure) {
        signal.throwIfAborted();
        // A denial on any page invalidates the entire affected source.
        result.rows = result.rows.filter((row) => row.owner !== owner || (remote && row.provider !== id));
        result.errors.push(`${owner.space.name} · ${failure instanceof Error ? failure.message : String(failure)}`);
      }
    }
  }
  const needle = normalize(options.query.trim());
  if (options.hideEmpty || options.sort === "first" || (options.dialogue && needle)) {
    const readable: Row[] = [];
    for (const row of result.rows) {
      signal.throwIfAborted();
      try {
        const data = await readTranscript(engine, row, signal);
        if (data.unavailable) {
          result.skipped++;
          continue;
        }
        const first = data.messages.find((message) => message.role === "user");
        row.sample = {
          first: first?.at ?? null,
          empty: !data.truncated && !data.messages.length,
          match:
            needle && options.dialogue
              ? data.messages.find(({ text }) => normalize(text).includes(needle))?.text
              : undefined,
        };
        readable.push(row);
      } catch {
        signal.throwIfAborted();
        result.skipped++;
      }
    }
    result.rows = readable;
  }
  return result;
}
