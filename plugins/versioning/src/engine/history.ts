import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { isModuleDocument, normalizeRelPath, protectedKindOf, type VaultFiles } from "@huhu/vault";
import { ManagedHistory, type ResolveManagedHistory } from "./managed-history.js";
import { purgeShadowHistory } from "./shadow-cleanup.js";
import { GitRunner, gitSignal } from "./git.js";
import { nextShadowPosition, readShadowWindow, SHADOW_PAGE, type ShadowPosition } from "./shadow-history-reader.js";

export type HistorySource = "edit" | "restore" | "checkpoint" | "sync" | "external";

export interface HistoryEntry {
  id: string;
  at: string;
  source: HistorySource;
  title: string | null;
  path: string;
  /** 改名前的路径（该版本记录时文件所在路径）。 */
  size: number;
}

export interface HistoryPage {
  entries: HistoryEntry[];
  next: string | null;
  snapshot: string;
}

export interface HistoryPageOptions {
  owner: string;
  cursor?: string;
  anchor?: string;
  signal?: AbortSignal;
  check?: () => void;
  visible?: (entry: HistoryEntry) => boolean;
}

type HistoryPagePosition = { kind: "shadow"; position: ShadowPosition } | { kind: "managed"; offset: number };
type HistoryPageCursor = {
  owner: string;
  path: string;
  snapshot: string;
  position: HistoryPagePosition;
  anchor: string | null;
  expires: number;
};

const MAX_HISTORY_WINDOWS = 8;
const MAX_HISTORY_CURSORS = 128;
const HISTORY_CURSOR_TTL = 5 * 60_000;
const historyOid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
const stalePage = () => errors.versionConflict("文件历史已变化，请重新读取时间线。");
const historyStamp = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

export const HISTORY_MAX_BYTES = 10 * 1024 * 1024;
const TEXT = /\.(md|txt|json|ya?ml|csv|ndjson)$/i;
const historyPathSupported = (rel: string) =>
  TEXT.test(rel) && (!rel.toLowerCase().startsWith(".huhu/") || isModuleDocument(rel));

/** 文件历史：`.huhu/history/git` shadow 仓库，与用户自己的 Git 互不影响。 */
export class FileHistory {
  private git: GitRunner;
  private readonly managed: ManagedHistory;
  private readonly forgottenPaths = new Set<string>();
  private readonly historyCursors = new Map<string, HistoryPageCursor>();
  private readonly redactions = new Set<{ sources: ReadonlySet<string>; sensitive(text: string): boolean }>();
  private ready: Promise<void> | null = null;
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly files: VaultFiles,
    private readonly now: () => Date = () => new Date(),
    private readonly resolveManaged: ResolveManagedHistory = () => undefined,
    private readonly permitsContent: (path: string, bytes: Uint8Array) => boolean = () => true,
  ) {
    this.managed = new ManagedHistory(files, now);
    const dir = path.join(files.root, ".huhu", "history", "git");
    this.git = new GitRunner({
      gitDir: dir,
      workTree: files.root,
      env: {
        GIT_AUTHOR_NAME: "HUHU",
        GIT_AUTHOR_EMAIL: "huhu@localhost",
        GIT_COMMITTER_NAME: "HUHU",
        GIT_COMMITTER_EMAIL: "huhu@localhost",
        GIT_CONFIG_NOSYSTEM: "1",
      },
    });
  }

  private dir(): string {
    return path.join(this.files.root, ".huhu", "history", "git");
  }

  private exclusive<T>(run: () => Promise<T>): Promise<T> {
    const pending = this.tail.then(run);
    this.tail = pending.catch(() => undefined);
    return pending;
  }

  private init(): Promise<void> {
    this.ready ??= (async () => {
      if (!existsSync(path.join(this.dir(), "HEAD"))) {
        mkdirSync(this.dir(), { recursive: true });
        await this.git.run(["init", "--quiet"]);
        await this.git.run(["config", "core.autocrlf", "false"]);
        await this.git.run(["config", "commit.gpgsign", "false"]);
      }
    })().catch((error: unknown) => {
      this.ready = null;
      throw error;
    });
    return this.ready;
  }

  supportsPath(rel: string): boolean {
    return protectedKindOf(rel) !== "agents" && historyPathSupported(rel);
  }

  recordable(rel: string): boolean {
    if (!this.supportsPath(rel)) return false;
    try {
      const file = statSync(this.files.abs(rel));
      return file.isFile() && file.size <= HISTORY_MAX_BYTES;
    } catch {
      return false;
    }
  }

  /** 记录文件当前内容为一个版本；内容与上一版相同则不产生新版本。 */
  record(
    rel: string,
    source: HistorySource,
    title: string | null = null,
    expectedVersion?: string,
    check?: () => void,
  ): Promise<HistoryEntry | null> {
    return this.exclusive(() => this.recordLocked(rel, source, title, expectedVersion, check));
  }

  async idle(): Promise<void> {
    await this.tail;
  }

  recordRevision(
    rel: string,
    bytes: Buffer,
    executable: boolean,
    source: "edit" | "external",
    intent: string,
    recovering: boolean,
  ): Promise<HistoryEntry | null> {
    this.files.assertWritable();
    const p = normalizeRelPath(rel);
    return this.exclusive(() => {
      const governed = this.resolveManaged(p);
      if (!this.canRecord(p, bytes) || (governed && (governed.blocked || !governed.id))) return Promise.resolve(null);
      return governed?.id
        ? this.managed.record(governed.id, p, bytes, source, null, intent)
        : this.recordSnapshot(p, bytes, source, null, undefined, executable ? "100755" : "100644", {
            id: intent,
            recovering,
          });
    });
  }

  private async recordLocked(
    rel: string,
    source: HistorySource,
    title: string | null = null,
    expectedVersion?: string,
    check?: () => void,
  ): Promise<HistoryEntry | null> {
    this.files.assertWritable();
    const p = normalizeRelPath(rel);
    check?.();
    const governed = this.resolveManaged(p);
    const file = this.files.read(p);
    if (!file || !this.canRecord(p, file.bytes) || governed?.blocked) return null;
    if (governed) {
      if (!governed.id || !this.recordable(p)) return null;
      if (expectedVersion !== undefined && expectedVersion !== file.version) throw errors.versionConflict(file.version);
      return this.managed.record(governed.id, p, file.bytes, source, title);
    }
    if (expectedVersion !== undefined && expectedVersion !== file.version) throw errors.versionConflict(file.version);
    if (!this.recordable(p)) return null;
    return this.recordSnapshot(p, file.bytes, source, title, check);
  }

  /** Publish the checked bytes, even if the editor saves a new version during the Git calls. */
  private async recordSnapshot(
    p: string,
    bytes: Buffer,
    source: HistorySource,
    title: string | null,
    check?: () => void,
    mode?: "100644" | "100755",
    intent?: { id: string; recovering: boolean },
  ): Promise<HistoryEntry | null> {
    await this.init();
    const head = (await this.git.run(["rev-parse", "--verify", "--quiet", "HEAD"], { okCodes: [1] })).stdout.trim();
    const marker = intent && `Huhu-History-Intent: ${intent.id}`;
    if (head && intent?.recovering) {
      const recorded = await this.git.run(["log", "-1", "--fixed-strings", `--grep=${marker}`, "--format=%H", head]);
      if (recorded.stdout.trim()) return null;
    }
    const dir = mkdtempSync(path.join(os.tmpdir(), "huhu-history-"));
    const at = this.now().toISOString();
    const env = { GIT_INDEX_FILE: path.join(dir, "index"), GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at };
    try {
      if (head) await this.git.run(["read-tree", head], { env });
      const oid = (await this.git.run(["hash-object", "-w", "--stdin"], { input: bytes })).stdout.trim();
      const permissions = mode ?? (statSync(this.files.abs(p)).mode & 0o100 ? "100755" : "100644");
      await this.git.run(["update-index", "--add", "--cacheinfo", `${permissions},${oid},${p}`], { env });
      const tree = (await this.git.run(["write-tree"], { env })).stdout.trim();
      if (head && !title && (await this.git.run(["rev-parse", `${head}^{tree}`])).stdout.trim() === tree) return null;
      const id = (
        await this.git.run(
          [
            "commit-tree",
            tree,
            ...(head ? ["-p", head] : []),
            "-m",
            `${source}|${title ?? ""}|${p}`,
            ...(marker ? ["-m", marker] : []),
          ],
          { env },
        )
      ).stdout.trim();
      check?.();
      if (!this.canRecord(p, bytes) || this.resolveManaged(p)) return null;
      await this.git.run(["update-ref", "HEAD", id, head || "0".repeat(id.length)]);
      return { id, at, source, title, path: p, size: bytes.length };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  /** 记录改名/移动：同一个提交里同时包含旧路径删除与新路径新增，使 --follow 能追到改名前的版本。 */
  recordMove(from: string, to: string): Promise<void> {
    return this.exclusive(() => this.recordMoveLocked(from, to));
  }

  private async recordMoveLocked(from: string, to: string): Promise<void> {
    this.files.assertWritable();
    const f = normalizeRelPath(from);
    const t = normalizeRelPath(to);
    if (!this.recordable(t)) return;
    const file = this.files.read(t);
    if (!file || !this.canRecord(t, file.bytes)) return;
    const governed = this.resolveManaged(t) ?? this.resolveManaged(f);
    if (governed) {
      if (governed.id && !governed.blocked) await this.managed.record(governed.id, t, file.bytes, "edit", null);
      return;
    }
    await this.init();
    const head = (await this.git.run(["rev-parse", "--verify", "--quiet", "HEAD"], { okCodes: [1] })).stdout.trim();
    if (head) await this.git.run(["read-tree", head]);
    await this.git.run(["add", "--force", "-A", "--", f, t]);
    const dirty = await this.git.run(["diff", "--cached", "--quiet"]).then(
      () => false,
      () => true,
    );
    if (dirty) await this.git.run(["commit", "--quiet", "-m", "edit|", "--date", this.now().toISOString()]);
  }

  /** 时间线（含改名前的版本：--follow）。最新在前。 */
  async timeline(rel: string): Promise<HistoryEntry[]> {
    const p = normalizeRelPath(rel);
    const governed = this.resolveManaged(p);
    if (governed)
      return governed.id && !governed.blocked
        ? this.managed.timeline(governed.id, (bytes) => this.canRecord(p, bytes))
        : [];
    if (this.forgottenPaths.has(p)) return [];
    return this.shadowTimeline(p);
  }

  private async shadowHead(signal?: AbortSignal): Promise<string | null> {
    if (!existsSync(path.join(this.dir(), "HEAD"))) return null;
    const result = await this.git.run(["rev-parse", "--verify", "--quiet", "HEAD"], {
      ...gitSignal(signal),
      okCodes: [1],
    });
    if (result.code === 1 && !result.stdout.trim()) return null;
    const head = result.stdout.trim();
    if (!historyOid.test(head)) throw stalePage();
    return head;
  }

  private async shadowSnapshot(signal?: AbortSignal) {
    const head = await this.shadowHead(signal);
    const ref = head
      ? await this.git.run(["symbolic-ref", "--quiet", "HEAD"], { ...gitSignal(signal), okCodes: [1] })
      : null;
    return { head, snapshot: historyStamp(["shadow", head, ref?.code === 0 ? ref.stdout.trim() : null]) };
  }

  // The public array contract and existing restore/purge still use the same
  // selected history, but no longer read an unbounded Git log/rev-list output.
  private async shadowTimeline(p: string): Promise<HistoryEntry[]> {
    const head = await this.shadowHead();
    let position: ShadowPosition | null = head ? { commit: head, path: p } : null;
    const entries: HistoryEntry[] = [];
    while (position) {
      const steps = await readShadowWindow(this.git, position);
      for (const step of steps) if (step.entry) entries.push(step.entry);
      const next = steps.at(-1)?.next ?? null;
      position = next ? await nextShadowPosition(this.git, next) : null;
    }
    return entries;
  }

  private getPageCursor(id: string, path: string, owner: string): HistoryPageCursor {
    const cursor = this.historyCursors.get(id);
    if (!cursor || cursor.expires <= Date.now() || cursor.path !== path || cursor.owner !== owner) throw stalePage();
    return cursor;
  }

  private issuePageCursor(cursor: Omit<HistoryPageCursor, "expires">): string {
    const now = Date.now();
    for (const [id, previous] of this.historyCursors) {
      if (previous.expires <= now) this.historyCursors.delete(id);
      else if (
        previous.owner === cursor.owner &&
        previous.path === cursor.path &&
        previous.snapshot === cursor.snapshot &&
        previous.anchor === cursor.anchor &&
        JSON.stringify(previous.position) === JSON.stringify(cursor.position)
      )
        return id;
    }
    while (this.historyCursors.size >= MAX_HISTORY_CURSORS) {
      this.historyCursors.delete(this.historyCursors.keys().next().value!);
    }
    const id = randomUUID();
    this.historyCursors.set(id, { ...cursor, expires: now + HISTORY_CURSOR_TTL });
    return id;
  }

  /** Internal workbench page: only an owner-bound opaque token may resume
   * the server-observed parent/path. No client commit/path cursor is used as a Git revision. */
  async timelinePage(rel: string, options: HistoryPageOptions): Promise<HistoryPage> {
    const p = normalizeRelPath(rel);
    const check = () => {
      options.signal?.throwIfAborted();
      options.check?.();
    };
    check();
    if (options.cursor && options.anchor !== undefined) throw stalePage();
    if (options.anchor !== undefined && !historyOid.test(options.anchor)) throw errors.invalidInput("所选历史版本无效");
    const prior = options.cursor ? this.getPageCursor(options.cursor, p, options.owner) : null;
    let anchor = prior?.anchor ?? options.anchor ?? null;
    const visible = (entry: HistoryEntry) => this.canReference(entry.path) && (options.visible?.(entry) ?? true);
    const governed = this.resolveManaged(p);
    if (governed) {
      const rows =
        governed.id && !governed.blocked
          ? this.managed.timeline(governed.id, (bytes) => this.canRecord(p, bytes)).filter(visible)
          : [];
      const snapshot = historyStamp([
        "managed",
        options.owner,
        governed.id,
        governed.blocked,
        rows.map(({ id, path }) => [id, path]),
      ]);
      if (prior && (prior.snapshot !== snapshot || prior.position.kind !== "managed")) throw stalePage();
      let offset = prior?.position.kind === "managed" ? prior.position.offset : 0;
      if (anchor) {
        const found = rows.findIndex(({ id }) => id === anchor);
        if (found < 0) return { entries: [], next: null, snapshot };
        offset = found;
        anchor = null;
      }
      const entries = rows.slice(offset, offset + SHADOW_PAGE);
      check();
      const next =
        offset + entries.length < rows.length
          ? this.issuePageCursor({
              path: p,
              owner: options.owner,
              snapshot,
              position: { kind: "managed", offset: offset + entries.length },
              anchor,
            })
          : null;
      return { entries, next, snapshot };
    }
    const before = await this.shadowSnapshot(options.signal);
    const snapshot = historyStamp([before.snapshot, options.owner]);
    if (prior && (prior.snapshot !== snapshot || prior.position.kind !== "shadow" || !this.canReference(p)))
      throw stalePage();
    if (!before.head || !this.canReference(p)) return { entries: [], next: null, snapshot };
    let position: ShadowPosition | null =
      prior?.position.kind === "shadow" ? prior.position.position : { commit: before.head, path: p };
    const entries: HistoryEntry[] = [];
    for (let window = 0; position && entries.length < SHADOW_PAGE && window < MAX_HISTORY_WINDOWS; window++) {
      check();
      const steps = await readShadowWindow(this.git, position, options.signal);
      for (const step of steps) {
        position = step.next;
        const entry = step.entry;
        if (entry && (!anchor || entry.id === anchor)) {
          if (anchor) {
            if (!visible(entry)) throw errors.notFound("所选历史版本不再可读");
            anchor = null;
          }
          if (visible(entry)) entries.push(entry);
        }
        if (entries.length === SHADOW_PAGE) break;
      }
      // A continuation is based on actual matching history, not a count
      // or list of commits from unrelated files.
      if (position) position = await nextShadowPosition(this.git, position, options.signal);
    }
    check();
    const after = await this.shadowSnapshot(options.signal);
    check();
    if (after.snapshot !== before.snapshot || this.resolveManaged(p) || !this.canReference(p)) throw stalePage();
    const next = position
      ? this.issuePageCursor({
          owner: options.owner,
          path: p,
          snapshot,
          position: { kind: "shadow", position },
          anchor,
        })
      : null;
    return { entries, next, snapshot };
  }

  async read(entry: { id: string; path: string }): Promise<string> {
    const governed = this.resolveManaged(entry.path);
    if (governed) {
      if (!governed.id || governed.blocked) throw errors.notFound("该版本不存在");
      const text = this.managed.read(governed.id, entry.id);
      if (!this.canRecord(entry.path, Buffer.from(text))) throw errors.notFound("该版本不存在");
      return text;
    }
    if (this.forgottenPaths.has(entry.path)) throw errors.notFound("该版本不存在");
    // id 必须是完整提交哈希：以 -- 开头的值会被 git 当成选项（可写任意文件）
    if (!/^[0-9a-f]{40,64}$/.test(entry.id)) throw errors.invalidInput("版本 id 无效");
    if (!existsSync(path.join(this.dir(), "HEAD"))) throw errors.notFound("该版本不存在");
    try {
      const text = (await this.git.run(["show", `${entry.id}:${entry.path}`])).stdout;
      if (!this.canRecord(entry.path, Buffer.from(text))) throw errors.notFound("该版本不存在");
      return text;
    } catch {
      throw errors.notFound("该版本不存在");
    }
  }

  /** Listing metadata must not reintroduce a forgotten or currently blocked historical pathname. */
  canReference(path: string): boolean {
    const governed = this.resolveManaged(path);
    return (
      protectedKindOf(path) !== "agents" &&
      (governed ? !!governed.id && !governed.blocked : !this.forgottenPaths.has(path))
    );
  }

  canRecord(path: string, bytes: Uint8Array) {
    if (protectedKindOf(path) === "agents") return false;
    const governed = this.resolveManaged(path);
    if ((governed ? governed.blocked : this.forgottenPaths.has(path)) || !this.permitsContent(path, bytes))
      return false;
    return ![...this.redactions].some(
      ({ sources, sensitive }) => sources.has(path) && sensitive(Buffer.from(bytes).toString("utf8")),
    );
  }

  purge(selection: {
    ids: ReadonlySet<string>;
    paths: ReadonlySet<string>;
    sources: ReadonlySet<string>;
    sensitive(text: string): boolean;
  }) {
    for (const rel of selection.paths) this.forgottenPaths.add(rel);
    this.redactions.add(selection);
    return this.exclusive(async () => {
      const aliases = this.managed.purge(selection.ids);
      const sources = new Set(selection.sources);
      const paths = new Set([...selection.paths, ...aliases]);
      for (const original of selection.sources)
        for (const entry of await this.shadowTimeline(original)) sources.add(entry.path);
      // Resolve only the selected paths and managed aliases. A discovered previous path may have been reused.
      for (const original of Array.from(paths))
        for (const entry of await this.shadowTimeline(original)) paths.add(entry.path);
      for (const rel of paths) this.forgottenPaths.add(rel);
      const count = await purgeShadowHistory(this.git, this.dir(), paths, sources, selection.sensitive);
      return { paths, sources, count };
    });
  }

  /**
   * 恢复：校验当前版本 → 先把当前内容存为"恢复前"版本 → 写入所选内容 → 作为新的当前版本记录。
   * 调用方（插件）负责语义文件的字段保护（规则文件恢复后暂停等）。
   */
  restore(
    rel: string,
    entryId: string,
    expectedCurrentVersion: string,
    hooks: {
      transform?: (restored: string, current: string, entry: HistoryEntry) => string;
      afterWrite?: (text: string) => void | Promise<void>;
      beforeWrite?: () => void;
    } = {},
  ): Promise<{ checkpoint: HistoryEntry | null; restored: HistoryEntry | null }> {
    return this.exclusive(() => this.restoreLocked(rel, entryId, expectedCurrentVersion, hooks));
  }

  private async restoreLocked(
    rel: string,
    entryId: string,
    expectedCurrentVersion: string,
    hooks: {
      transform?: (restored: string, current: string, entry: HistoryEntry) => string;
      afterWrite?: (text: string) => void | Promise<void>;
      beforeWrite?: () => void;
    },
  ): Promise<{ checkpoint: HistoryEntry | null; restored: HistoryEntry | null }> {
    this.files.assertWritable();
    const p = normalizeRelPath(rel);
    const cur = this.files.read(p);
    if (!cur) throw errors.notFound(`文件不存在：${p}`);
    if (cur.version !== expectedCurrentVersion) throw errors.versionConflict(cur.version);
    const entries = await this.timeline(p);
    const entry = entries.find((e) => e.id === entryId);
    if (!entry) throw errors.notFound("该版本不存在");
    const content = (hooks.transform ?? ((t: string) => t))(await this.read(entry), cur.bytes.toString("utf8"), entry);
    const checkpoint = await this.recordLocked(p, "restore", "恢复前", cur.version, hooks.beforeWrite);
    await this.files.write(p, Buffer.from(content), {
      expectedVersion: cur.version,
      ...(hooks.beforeWrite && { beforeCommit: hooks.beforeWrite }),
    });
    await hooks.afterWrite?.(content);
    const restored = await this.recordLocked(p, "restore");
    return { checkpoint, restored };
  }
}
