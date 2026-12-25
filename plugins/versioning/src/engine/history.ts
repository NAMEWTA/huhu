import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { isModuleDocument, normalizeRelPath, protectedKindOf, type VaultFiles } from "@huhu/vault";
import { ManagedHistory, type ResolveManagedHistory } from "./managed-history.js";
import { purgeShadowHistory } from "./shadow-cleanup.js";
import { GitRunner } from "./git.js";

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

export const HISTORY_MAX_BYTES = 10 * 1024 * 1024;
const TEXT = /\.(md|txt|json|ya?ml|csv|ndjson)$/i;
const historyPathSupported = (rel: string) =>
  TEXT.test(rel) && (!rel.toLowerCase().startsWith(".huhu/") || isModuleDocument(rel));

/** 文件历史：`.huhu/history/git` shadow 仓库，与用户自己的 Git 互不影响。 */
export class FileHistory {
  private git: GitRunner;
  private readonly managed: ManagedHistory;
  private readonly forgottenPaths = new Set<string>();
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

  private async shadowTimeline(p: string): Promise<HistoryEntry[]> {
    if (!existsSync(path.join(this.dir(), "HEAD"))) return [];
    const head = await this.git.run(["rev-parse", "--verify", "HEAD"]).then(
      () => true,
      () => false,
    );
    if (!head) return [];
    const follow = (
      await this.git.run([
        "log",
        "--follow",
        "--diff-filter=ACMR",
        "--name-status",
        "-z",
        "--format=%x00%H%x00%cI%x00%s",
        "--",
        p,
      ])
    ).stdout;
    const byId = new Map<string, HistoryEntry>();
    function add(id: string, at: string, subject: string, path: string) {
      if (!id || byId.has(id)) return;
      const [source = "edit", title = ""] = subject.split("|");
      byId.set(id, { id, at, source: source as HistorySource, title: title || null, path, size: 0 });
    }
    for (const block of follow.slice(1).split("\0\0")) {
      const [id = "", at = "", subject = "", status = "", from, to] = block.split("\0");
      const code = status.trimStart()[0];
      const file = code === "R" || code === "C" ? to : from;
      if (file) add(id, at, subject, file);
      // Git can follow a copy into an independent note. The copy commit starts this note's history.
      if (code === "C") break;
    }
    // Content-identical checkpoints are empty commits, so recover them by their named path.
    const named = (await this.git.run(["log", "--fixed-strings", `--grep=|${p}`, "--format=%x1e%H%x1f%cI%x1f%s"]))
      .stdout;
    for (const block of named.split("\u001e")) {
      const [id = "", at = "", subject = ""] = (block.split("\n", 1)[0] ?? "").split("\u001f");
      if (subject.endsWith(`|${p}`)) add(id, at, subject, p);
    }
    const order = new Map(
      (await this.git.run(["rev-list", "HEAD"])).stdout
        .split("\n")
        .filter(Boolean)
        .map((id, i) => [id, i]),
    );
    const entries = [...byId.values()].sort((x, y) => (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0)); // 最新在前（按提交顺序，而不是可能相同的时间戳）
    return entries;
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
