import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readSync, type BigIntStats } from "node:fs";
import path from "node:path";
import { KINDS } from "@huhu/contracts";
import { parseFrontmatter } from "../semantic/frontmatter.js";
import { isIgnored, takeSnapshot } from "../watch/snapshot.js";
import { folderNoteDir, folderNoteLinkTargets } from "../markdown/folder-note.js";
import { parseWikiLinks, type WikiLink } from "./links.js";
import type { VaultFiles } from "../write.js";
import { SearchCorpus } from "./search-corpus.js";
import { SearchIndex, type SearchHit, type SearchOptions } from "./search.js";

const MAX_INDEX_BYTES = 10 * 1024 * 1024;

function sameRevision(a: BigIntStats, b: BigIntStats) {
  return a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;
}

/** null 表示超限，undefined 表示读取期间文件已变化。 */
function readIndexBytes(abs: string, expected?: BigIntStats): Buffer | null | undefined {
  const fd = openSync(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd, { bigint: true });
    if (!stat.isFile() || stat.nlink > 1n || (expected && !sameRevision(expected, stat))) return undefined;
    if (stat.size > MAX_INDEX_BYTES) return null;

    // 多读一个字节识别打开后的增长，避免把截断的正文写入索引。
    const bytes = Buffer.allocUnsafe(Number(stat.size) + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (count === 0) {
        if (length !== Number(stat.size) || (expected && !sameRevision(stat, lstatSync(abs, { bigint: true }))))
          return undefined;
        return bytes.subarray(0, length);
      }
      length += count;
    }
    if (expected) return undefined;
    return length > MAX_INDEX_BYTES || fstatSync(fd).size > MAX_INDEX_BYTES ? null : undefined;
  } finally {
    closeSync(fd);
  }
}

export interface TreeEntry {
  path: string;
  type: "file" | "dir";
  size: number;
  mtimeMs: number;
}

interface NoteMeta {
  path: string;
  title: string;
  tags: string[];
  links: WikiLink[];
}

export interface BuildProgress {
  indexing: boolean;
}

/** 内存索引：路径树、笔记元数据、反链、全文检索。构建可取消，取消保留旧索引。 */
export class VaultIndex {
  private tree = new Map<string, TreeEntry>();
  private sortedPaths: string[] | undefined;
  private revision = 0;
  private notes = new Map<string, NoteMeta>();
  private search = new SearchIndex();
  private _indexing = false;
  private cancelRequested = false;
  private closed = false;
  private building: Promise<boolean> | undefined;
  /** 已经完成过一次内容索引（之后重建才有“旧索引”可以保留）。 */
  private built = false;
  private awaitingFirstBuild = false;
  private searchCleared = false;
  private failedPaths = new Set<string>();
  /** 重建期间被监听器/自写更新过的路径：新索引换上后按磁盘现状补一遍，避免这些更新被整体替换冲掉。 */
  private dirty = new Set<string>();

  private readonly corpus?: SearchCorpus;
  private withdrawn: ReadonlySet<string> = new Set();

  constructor(
    private readonly root: string,
    files?: VaultFiles,
  ) {
    // 只有由 Engine 传入本库可写句柄才能落盘。普通目录及只读会话不触碰原库缓存。
    if (files && !files.readOnly && files.root === root) this.corpus = new SearchCorpus(files);
  }

  get searchCacheFailure() {
    return this.corpus?.failure;
  }

  get searchCleanupPending() {
    return this.corpus?.cleanupPending ?? false;
  }

  get searchGeneration() {
    return this.search.generation;
  }

  invalidateVisibility(withdrawn?: ReadonlySet<string> | null): boolean {
    this.search.invalidateVisibility();
    if (this.closed) return false;
    if (withdrawn === undefined) return true;
    this.corpus?.setVerified(withdrawn !== null);
    if (!withdrawn || withdrawn.size) {
      if (this._indexing && this.corpus) this.cancel();
      if (!withdrawn) return this.corpus?.purge() ?? true;
    }
    const previous = this.withdrawn;
    this.withdrawn = withdrawn;
    // 撤回同时移除主索引中的旧行。正在构建的新代次也必须在发布前重核这些路径。
    for (const rel of withdrawn) {
      if (previous.has(rel)) continue;
      this.notes.delete(rel);
      this.search.withdraw(rel);
      if (this._indexing && this.tree.has(rel)) this.dirty.add(rel);
    }
    // 解除撤回时只读当前文件，不能恢复旧行。
    const restored = [...previous].filter((rel) => !withdrawn.has(rel) && this.tree.has(rel));
    const refreshed = this.searchCleared || !restored.length || !this.refreshPaths(restored).size;
    const purged = !withdrawn.size || (this.corpus?.purge(withdrawn) ?? true);
    return purged && refreshed;
  }

  get indexing(): boolean {
    return this._indexing;
  }

  /** 先同步给出路径树，再后台（分批让出事件循环）建立内容索引。 */
  async build(signal?: AbortSignal, snapshot?: ReturnType<typeof takeSnapshot>): Promise<boolean> {
    if (this.closed || this._indexing || signal?.aborted) return false;
    this.awaitingFirstBuild = !this.built;
    const snap = snapshot ?? takeSnapshot(this.root, false);
    this.tree = this.treeFrom(snap);
    this.sortedPaths = undefined;
    this.revision++;
    const building = (this.building = this.rebuildContent([...snap.keys()], signal));
    try {
      return await building;
    } finally {
      if (this.building === building) this.building = undefined;
    }
  }

  /** 重建；返回 false 表示被取消（旧索引保持不变）。 */
  async reindex(): Promise<boolean> {
    return this.build();
  }

  /** 清除全文搜索索引（可随时从原文件重建）；路径树、笔记元数据与反链不动。正在重建时不清，返回 false。 */
  clearSearch(): boolean {
    if (this.closed || this._indexing) return false;
    this.search.clear();
    this.searchCleared = true;
    return this.corpus?.purge() ?? true;
  }

  get searchIncomplete(): boolean {
    return !this.built || this.searchCleared || this.failedPaths.size > 0;
  }

  /** 是否有已完成的旧索引。 */
  get hasContentIndex(): boolean {
    return this.built;
  }

  cancel(): void {
    this.cancelRequested = true;
  }

  async close(): Promise<void> {
    this.closed = true;
    this.cancel();
    try {
      await this.building;
    } finally {
      this.search.close();
      this.corpus?.close();
    }
  }

  private treeFrom(snap: ReturnType<typeof takeSnapshot>): Map<string, TreeEntry> {
    const t = new Map<string, TreeEntry>();
    for (const [p, info] of snap) {
      t.set(p, { path: p, type: "file", size: info.size, mtimeMs: info.mtimeMs });
      const parentEnd = p.lastIndexOf("/");
      // 目录条目建立时已登记其各级父目录，同目录下的后续文件可跳过这些前缀。
      if (parentEnd < 0 || t.get(p.slice(0, parentEnd))?.type === "dir") continue;
      for (let i = p.indexOf("/"); i !== -1; i = p.indexOf("/", i + 1)) {
        const d = p.slice(0, i);
        if (!t.has(d)) t.set(d, { path: d, type: "dir", size: 0, mtimeMs: 0 });
      }
    }
    return t;
  }

  private async rebuildContent(paths: string[], signal?: AbortSignal): Promise<boolean> {
    const nextSearch = new SearchIndex(undefined, this.corpus);
    this.corpus?.begin();
    this._indexing = true;
    this.cancelRequested = false;
    this.dirty.clear();
    const nextNotes = new Map<string, NoteMeta>();
    const nextFailures = new Set<string>();
    try {
      if (!this.built && paths.length < 50) await new Promise<void>((resolve) => setImmediate(resolve));
      let i = 0;
      for (const p of paths) {
        if (++i % 50 === 0) await new Promise((r) => setImmediate(r));
        if (this.cancelRequested || signal?.aborted) return false;
        if (!this.indexFile(p, nextNotes, nextSearch)) nextFailures.add(p);
      }
      if (this.cancelRequested || signal?.aborted) return false;
      this.notes = nextNotes;
      const old = this.search;
      this.search = nextSearch;
      old.close();
      this.built = true;
      this.awaitingFirstBuild = false;
      this.searchCleared = false;
      this.failedPaths = nextFailures;
      this._indexing = false;
      const touched = [...this.dirty];
      this.dirty.clear();
      this.refreshBatch(touched);
      return true;
    } finally {
      this._indexing = false;
      this.corpus?.finish(this.search === nextSearch);
      if (this.search !== nextSearch) nextSearch.close(); // 取消或出错：没被换入的新索引要释放（已换入的是当前索引，不能关）
    }
  }

  private indexFile(rel: string, notes: Map<string, NoteMeta>, search: SearchIndex, expected?: BigIntStats): boolean {
    if (this.withdrawn.has(rel)) {
      notes.delete(rel);
      search.withdraw(rel);
      return true;
    }
    const ext = path.extname(rel).toLowerCase();
    const entry = this.tree.get(rel);
    const base = path.basename(rel, ext);
    if (ext !== ".md" && ext !== ".txt") {
      search.upsert({ path: rel, kind: "file", title: base, body: "", tags: "" });
      return true;
    }
    let bytes: ReturnType<typeof readIndexBytes>;
    try {
      bytes = (entry?.size ?? 0) > MAX_INDEX_BYTES ? null : readIndexBytes(path.join(this.root, rel), expected);
    } catch {
      return false;
    }
    if (bytes === undefined) return false;
    if (bytes === null) {
      notes.delete(rel);
      search.upsert({ path: rel, kind: "note", title: base, body: "", tags: "" });
      return true;
    }
    const fm = parseFrontmatter(bytes.toString("utf8"));
    const body = fm.doc.body;
    const meta = fm.data["huhu"] as { kind?: unknown; id?: unknown } | undefined;
    const huhuKind = typeof meta?.kind === "string" ? meta.kind : undefined;
    const knowledgeKind = huhuKind === "memory" || huhuKind === "wiki" ? huhuKind : undefined;
    const typedKnowledge = knowledgeKind && KINDS[knowledgeKind].schema.safeParse(fm.data).success;
    // 文件夹笔记（文件夹里的 index.md）没有显式标题时，以文件夹名为标题（不取 H1）
    const folder = folderNoteDir(rel);
    const title =
      typeof fm.data["title"] === "string"
        ? (fm.data["title"] as string)
        : folder !== null
          ? path.posix.basename(folder)
          : (/^#\s+(.+)$/m.exec(body)?.[1] ?? base);
    const yamlTags = fm.data["tags"];
    const tags = [
      ...new Set(
        (Array.isArray(yamlTags) ? yamlTags : [yamlTags]).flatMap((tag) =>
          typeof tag === "string" && tag.trim() ? [tag.trim()] : [],
        ),
      ),
    ];
    const links = parseWikiLinks(body);
    if (!huhuKind || typedKnowledge) notes.set(rel, { path: rel, title, tags, links });
    else notes.delete(rel);
    const id = (huhuKind === "task" || typedKnowledge) && typeof meta?.id === "string" ? meta.id : undefined;
    search.upsert({ path: rel, kind: huhuKind ?? "note", title, body, tags: tags.join(" "), ...(id && { id }) }, bytes);
    return true;
  }

  /**
   * 对账：按磁盘现状补上“建立索引的快照”与“监听器启动”之间发生的变化（监听器以自己的快照为基线，不会报告这段时间的写入）。
   * 返回有变化的路径数；Engine 在监听器启动后调用一次。
   */
  reconcile(): { path: string; change: "created" | "modified" | "deleted" }[] {
    const snap = takeSnapshot(this.root, false);
    const changes: { path: string; change: "created" | "modified" | "deleted" }[] = [];
    for (const [p, info] of snap) {
      const known = this.tree.get(p);
      if (!known || known.type !== "file") changes.push({ path: p, change: "created" });
      else if (known.size !== info.size || known.mtimeMs !== info.mtimeMs)
        changes.push({ path: p, change: "modified" });
    }
    for (const [p, e] of this.tree) if (e.type === "file" && !snap.has(p)) changes.push({ path: p, change: "deleted" });
    if (changes.length > 0) this.applyChanges(changes);
    return changes;
  }

  /** 监听事件的增量更新。 */
  applyChanges(
    changes: { path: string; change: "created" | "modified" | "deleted" | "renamed"; from?: string }[],
  ): void {
    if (this.closed) return;
    this.invalidateVisibility();
    if (this.corpus && changes.length > 1) this.corpus.batch(() => this.applyBatch(changes));
    else this.applyBatch(changes);
  }

  private applyBatch(changes: Parameters<VaultIndex["applyChanges"]>[0]) {
    if (this._indexing)
      for (const c of changes) {
        this.dirty.add(c.path);
        if (c.from) this.dirty.add(c.from);
      }
    for (const c of changes) {
      if (isIgnored(c.path)) continue;
      if (c.change === "deleted" || c.change === "renamed") {
        const gone = c.change === "deleted" ? c.path : (c.from as string);
        this.removePath(gone);
      }
      if (c.change !== "deleted") {
        const stat = this.statPath(c.path);
        if (stat?.isFile()) this.updatePath(c.path, stat);
        else {
          this.removePath(c.path);
          if (stat === null) this.failedPaths.add(c.path);
        }
      }
    }
  }

  /** undefined 表示路径不存在，null 表示无法核实。lstat 排除文件符号链接。 */
  private statPath(rel: string): BigIntStats | null | undefined {
    try {
      return lstatSync(path.join(this.root, rel), { bigint: true, throwIfNoEntry: false });
    } catch {
      return null;
    }
  }

  private updatePath(rel: string, stat: BigIntStats, verify = false): boolean {
    const old = this.tree.get(rel);
    const size = Number(stat.size);
    const mtimeMs = Number(stat.mtimeMs);
    if (old?.type !== "file" || old.size !== size || old.mtimeMs !== mtimeMs) {
      if (!old) this.sortedPaths = undefined;
      this.tree.set(rel, { path: rel, type: "file", size, mtimeMs });
      this.revision++;
    }
    const parts = rel.split("/");
    for (let i = 1; i < parts.length; i++) {
      const dir = parts.slice(0, i).join("/");
      if (!this.tree.has(dir)) {
        this.tree.set(dir, { path: dir, type: "dir", size: 0, mtimeMs: 0 });
        this.sortedPaths = undefined;
        this.revision++;
      }
    }
    // 重写失败时不能保留上一个修订的正文、标签或反链。
    this.notes.delete(rel);
    this.failedPaths.add(rel);
    if (!this.indexFile(rel, this.notes, this.search, verify ? stat : undefined)) {
      this.search.removePath(rel);
      return false;
    }
    this.failedPaths.delete(rel);
    return true;
  }

  private removePath(rel: string): void {
    this.failedPaths.delete(rel);
    if (this.tree.delete(rel)) {
      this.sortedPaths = undefined;
      this.revision++;
    }
    this.notes.delete(rel);
    this.search.removePath(rel);
  }

  /** 自写后主动刷新，返回无法确认已更新或已删除的路径。 */
  refreshPaths(paths: string[]): Set<string> {
    if (this.closed) return new Set(paths);
    if (!paths.length) return new Set();
    const withdrawals = new Set(paths.filter((p) => this.withdrawn.has(p)));
    // 首建前主索引还未连接磁盘库，仍可能有上次开库留下的已删除投影。
    if (this.corpus && (!this.built || this._indexing)) {
      for (const path of paths) if (!this.statPath(path)?.isFile()) withdrawals.add(path);
      if (this._indexing && withdrawals.size) this.cancel();
    }
    const purged = !withdrawals.size || (this.corpus?.purge(withdrawals) ?? true);
    if (purged) this.corpus?.retry();
    const failed =
      this.corpus && paths.length > 1 ? this.corpus.batch(() => this.refreshBatch(paths)) : this.refreshBatch(paths);
    if (!purged || this.corpus?.failure) for (const path of paths) failed.add(path);
    return failed;
  }

  private refreshBatch(paths: string[]) {
    const failed = new Set<string>();
    const directoryNames = new Map<string, Set<string> | null>();
    const removedDirs = new Set<string>();
    for (const p of paths) {
      if (this._indexing) this.dirty.add(p);
      if (isIgnored(p)) continue;
      const stat = this.statPath(p);
      if (stat && !stat.isFile() && !stat.isDirectory()) {
        this.removePath(p);
        continue;
      }
      const missing = this.firstMissingPrefix(p, directoryNames);
      if (missing && this.tree.get(missing)?.type === "dir") removedDirs.add(missing);
      if (missing === undefined && stat?.isFile()) {
        if (!this.updatePath(p, stat, true)) failed.add(p);
      } else {
        this.removePath(p);
        if (stat === null || missing === null || (missing === undefined && !stat)) {
          this.failedPaths.add(p);
          failed.add(p);
        }
      }
    }

    if (removedDirs.size) {
      for (const rel of this.tree.keys()) {
        for (let prefix = rel; prefix !== "."; prefix = path.posix.dirname(prefix)) {
          if (!removedDirs.has(prefix)) continue;
          if (this._indexing) this.dirty.add(rel);
          this.removePath(rel);
          break;
        }
      }
    }
    return failed;
  }

  /** 大小写不敏感的路径查找可以命中别名。逐层核对实际目录项，批内每个目录只读一次。 */
  private firstMissingPrefix(rel: string, directoryNames: Map<string, Set<string> | null>): string | null | undefined {
    let dir = "";
    for (const name of rel.split("/")) {
      let names = directoryNames.get(dir);
      if (names === undefined) {
        try {
          names = new Set(readdirSync(path.join(this.root, dir)));
        } catch {
          names = null;
        }
        directoryNames.set(dir, names);
      }
      // 目录读失败时只能清理这条刷新路径，无法确认整个子树已消失。
      if (names === null) return null;
      dir = dir ? `${dir}/${name}` : name;
      if (!names.has(name)) return dir;
    }
    return undefined;
  }

  get treeRevision(): number {
    return this.revision;
  }

  entry(path: string): TreeEntry | undefined {
    return this.tree.get(path);
  }

  entries(prefix = ""): TreeEntry[] {
    const paths = (this.sortedPaths ??= [...this.tree.keys()].sort((a, b) => a.localeCompare(b)));
    const selected = prefix ? paths.filter((path) => path === prefix || path.startsWith(`${prefix}/`)) : paths;
    return selected.map((path) => this.tree.get(path)!);
  }

  query(term: string, opts: SearchOptions = {}): { indexing: boolean; hits: SearchHit[] } {
    return {
      indexing: this._indexing,
      hits: !this.awaitingFirstBuild && !this.closed ? this.search.query(term, opts) : [],
    };
  }

  /**
   * 反向链接：按目标笔记的文件名（不含扩展名）或完整路径匹配。
   * 文件夹笔记（`目录/index.md`）不参与裸名匹配（否则 `[[index]]` 会算成每个文件夹笔记的反链），只认 `[[目录/]]`、`[[目录]]` 和完整路径。
   */
  backlinks(targetPath: string): { path: string; title: string }[] {
    return this.backlinksTo([targetPath]);
  }

  /** 对一组文档解析笔记别名，附件使用完整的 Vault 相对路径。 */
  backlinksTo(notePaths: readonly string[], assetPaths: readonly string[] = []): { path: string; title: string }[] {
    const targets = new Set([...notePaths, ...assetPaths]);
    const matches = new Set(assetPaths);
    for (const target of notePaths) {
      const forms = folderNoteLinkTargets(target);
      if (forms) {
        for (const form of forms) matches.add(form);
      } else {
        matches.add(target);
        matches.add(target.replace(/\.[^./]+$/, ""));
        matches.add(path.basename(target, path.extname(target)));
      }
    }
    return [...this.notes.values()]
      .filter((n) => !targets.has(n.path) && n.links.some((l) => matches.has(l.target)))
      .map((n) => ({ path: n.path, title: n.title }));
  }

  /** 全部标签及出现的笔记数（标签云用）。 */
  allTags(allow?: (path: string) => boolean): { tag: string; count: number }[] {
    const m = new Map<string, number>();
    for (const n of this.notes.values()) {
      if (allow && !allow(n.path)) continue;
      for (const t of new Set(n.tags)) m.set(t, (m.get(t) ?? 0) + 1);
    }
    return [...m.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  tagsOf(rel: string): string[] {
    return this.notes.get(rel)?.tags ?? [];
  }

  counts(allow?: (path: string) => boolean): Record<string, number> {
    let files = 0;
    for (const e of this.tree.values()) if (e.type === "file" && (!allow || allow(e.path))) files++;
    return { files, notes: allow ? [...this.notes.keys()].filter(allow).length : this.notes.size };
  }
}
