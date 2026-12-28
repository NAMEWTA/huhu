import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  realpathSync,
  readSync,
  type BigIntStats,
} from "node:fs";
import path from "node:path";
import { KINDS } from "@huhu/contracts";
import { splitDocument } from "../semantic/frontmatter.js";
import { decodeFrontmatterData } from "../semantic/frontmatter-codec.js";
import { normalizeRelPath } from "../paths.js";
import { folderNoteDir } from "../markdown/folder-note.js";
import { parseWikiLinks, type WikiLink } from "./links.js";
import { SnapshotIncomplete, takeSnapshot } from "../watch/snapshot.js";
import { RootChanged, type ReadOnlyRoot } from "../identity.js";
import type { SearchDoc, SearchIndex, SearchSource } from "./search.js";

const MAX_INDEX_BYTES = 10 * 1024 * 1024;

// Only a private build can reuse a tag projection. Cap the whole text as a
// short substring can keep the backing storage of its document alive.
type BuildTags = Map<string, readonly string[]>;
function indexFields(text: string, cache?: BuildTags) {
  const { body, yaml } = splitDocument(text);
  const key = cache && yaml && yaml.length <= 512 && text.length <= 4096 && !yaml.includes("\uFFFD") ? yaml : null;
  const prior = key && cache?.get(key);
  if (prior) return { body, data: {} as Record<string, unknown>, tags: [...prior] };
  const { data, errors } = decodeFrontmatterData(yaml);
  const value = data["tags"];
  const raw = Array.isArray(value) ? value : [value];
  const tags = [...new Set(raw.flatMap((tag) => (typeof tag === "string" && tag.trim() ? [tag.trim()] : [])))];
  if (
    cache &&
    key &&
    cache.size < 64 &&
    !errors.length &&
    Object.keys(data).length === 1 &&
    Object.hasOwn(data, "tags") &&
    raw.length <= 64 &&
    raw.every((tag) => typeof tag === "string")
  )
    cache.set(key, [...tags]);
  return { body, data, tags };
}

export function searchFileKey(info: BigIntStats) {
  return [info.dev, info.ino, info.size, info.ctimeNs, info.mtimeNs, info.birthtimeNs].join("\0");
}

type FileKeyFields = Pick<BigIntStats, "dev" | "ino" | "size" | "ctimeNs" | "mtimeNs" | "birthtimeNs">;

// Exactly the six fields in searchFileKey. Only compare current, independently
// obtained BigIntStats (or the immutable values copied from the first one).
// The decimal string identity is still emitted for every accepted source.
export function sameSearchFileKey(a: FileKeyFields, b: FileKeyFields): boolean {
  return (
    a.dev === b.dev &&
    a.ino === b.ino &&
    a.size === b.size &&
    a.ctimeNs === b.ctimeNs &&
    a.mtimeNs === b.mtimeNs &&
    a.birthtimeNs === b.birthtimeNs
  );
}

/** Pure spelling proof only. With a normalized POSIX-relative suffix,
 * joining this root adds exactly one separator without rewriting components.
 * Device, UNC, noncanonical and relative roots use the platform resolver. */
export function isLocalSearchRoot(root: string) {
  return (
    (path.sep === "/" ? path.isAbsolute(root) : /^[a-z]:\\/i.test(root)) &&
    !root.endsWith(path.sep) &&
    path.normalize(root) === root
  );
}

export interface SearchAccess {
  realRelative: string;
  stat: BigIntStats;
  dynamic: boolean;
  sha256?: string;
}

export const regular = (info: BigIntStats) => info.isFile() && info.nlink === 1n;
const sourceDigest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

// 沿用库路径守卫的规范化和真实路径规则。即使链接仍在库内，也不能换到另一个逻辑目录。
function sameDirectory(root: string, dir: string, binding?: ReadOnlyRoot, requested = path.join(root, dir)) {
  const actual = realpathSync.native(requested);
  const expected = binding?.physical ?? realpathSync.native(root);
  if (binding && !binding.current()) return false;
  // Only the requested spelling is reusable. A physically different root
  // still requires its own spelling and the platform's original comparison.
  const logical = expected === root ? requested : path.join(expected, dir);
  // Exact strings prove path.relative(logical, actual) === "" without a
  // second normalization. Different spellings retain the original platform
  // comparator (notably Windows case/volume rules); neither realpath is cached.
  return logical === actual || path.relative(logical, actual) === "";
}

/** 只接受同一文件完整读出的原字节。内容增长超限时仅允许当前路径的元数据行。 */
export function readIndexBytes(root: string, rel: string, expected: BigIntStats, binding?: ReadOnlyRoot) {
  const dir = path.posix.dirname(rel);
  if (normalizeRelPath(rel) !== rel) return;
  const requested = path.join(root, dir);
  if (!sameDirectory(root, dir, binding, requested)) return;
  const abs = path.join(root, rel);
  const fd = openSync(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd, { bigint: true });
    // Keep the original first observation at this exact point, before any
    // reads/checks. Do not rely on a later mutable stat object as the baseline.
    const key: FileKeyFields = {
      dev: expected.dev,
      ino: expected.ino,
      size: expected.size,
      ctimeNs: expected.ctimeNs,
      mtimeNs: expected.mtimeNs,
      birthtimeNs: expected.birthtimeNs,
    };
    if (
      !regular(stat) ||
      !sameSearchFileKey(stat, key) ||
      stat.size > MAX_INDEX_BYTES ||
      !sameDirectory(root, dir, binding, requested)
    )
      return;
    const bytes = Buffer.allocUnsafe(Number(stat.size) + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (count === 0) break;
      length += count;
    }
    const after = fstatSync(fd, { bigint: true });
    const current = lstatSync(abs, { bigint: true });
    if (!sameDirectory(root, dir, binding, requested) || !regular(after) || !regular(current)) return;
    // All physical observations and byte checks stay in their original order.
    // Serialize the exact confirmed file key once, never an old observation.
    if (!sameSearchFileKey(after, current)) return;
    if (current.size > MAX_INDEX_BYTES) return { kind: "oversize" as const, fileKey: searchFileKey(current) };
    if (length !== Number(stat.size) || !sameSearchFileKey(current, key)) return;
    const data = bytes.subarray(0, length);
    return { kind: "text" as const, fileKey: searchFileKey(current), sha256: sourceDigest(data), bytes: data };
  } finally {
    closeSync(fd);
  }
}

export interface NoteMeta {
  path: string;
  title: string;
  tags: string[];
  links: WikiLink[];
}

/** Owns the original guard/read/parse operations for one root spelling and
 * its original optional read-only binding. It owns no tree, corpus, SQLite
 * connection, watcher or permission state. */
export class IndexSourceReader {
  constructor(
    readonly root: string,
    readonly binding: ReadOnlyRoot | undefined,
  ) {}

  snapshot(recovering = false) {
    const binding = this.binding;
    const revision = binding?.revision;
    try {
      return takeSnapshot(
        this.root,
        recovering ? "verify" : false,
        undefined,
        binding ? () => binding.assertCurrent(revision) : undefined,
        recovering,
      );
    } catch (error) {
      if (error instanceof RootChanged || (recovering && error instanceof SnapshotIncomplete)) return;
      throw error;
    }
  }

  /** undefined 表示路径不存在，null 表示无法核实。lstat 排除文件符号链接。 */
  statPath(rel: string): BigIntStats | null | undefined {
    try {
      if (normalizeRelPath(rel) !== rel || !sameDirectory(this.root, path.posix.dirname(rel), this.binding))
        return null;
      return lstatSync(path.join(this.root, rel), { bigint: true, throwIfNoEntry: false });
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "ENOENT" ? undefined : null;
    }
  }

  /** 大小写不敏感的路径查找可以命中别名。逐层核对实际目录项，批内每个目录只读一次。 */
  firstMissingPrefix(rel: string, directoryNames: Map<string, Set<string> | null>): string | null | undefined {
    let dir = "";
    for (const name of rel.split("/")) {
      let names = directoryNames.get(dir);
      if (names === undefined) {
        try {
          names = sameDirectory(this.root, dir, this.binding) ? new Set(readdirSync(path.join(this.root, dir))) : null;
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

  /** Observe a single private candidate without handing a caller the live writer. */
  observe(rel: string, stat: BigIntStats, suppressed: ReadonlySet<string>, headers?: BuildTags) {
    const notes = new Map<string, NoteMeta>();
    const capture: { row?: { doc: SearchDoc; source: SearchSource } } = {};
    const writer: Pick<SearchIndex, "upsert" | "withdraw"> = {
      upsert(doc, source) {
        if (source) capture.row = { doc, source };
      },
      withdraw() {},
    };
    if (!this.indexFile(rel, notes, writer, stat, suppressed, headers) || !capture.row) return;
    const note = notes.get(rel);
    return { ...capture.row, ...(note && { note }) };
  }

  indexFile(
    rel: string,
    notes: Map<string, NoteMeta>,
    search: Pick<SearchIndex, "upsert" | "withdraw">,
    expected: BigIntStats | undefined,
    suppressed: ReadonlySet<string>,
    headers?: BuildTags,
  ): boolean {
    if (suppressed.has(rel)) {
      notes.delete(rel);
      search.withdraw(rel);
      return true;
    }
    const ext = path.extname(rel).toLowerCase();
    const stat = expected ?? this.statPath(rel);
    if (!stat || !regular(stat)) return false;
    const base = path.basename(rel, ext);
    if (ext !== ".md" && ext !== ".txt") {
      search.upsert(
        { path: rel, kind: "file", title: base, body: "", tags: "" },
        { kind: "path", fileKey: searchFileKey(stat) },
      );
      return true;
    }
    let source: ReturnType<typeof readIndexBytes>;
    try {
      source =
        stat.size > MAX_INDEX_BYTES
          ? { kind: "oversize", fileKey: searchFileKey(stat) }
          : readIndexBytes(this.root, rel, stat, this.binding);
    } catch {
      return false;
    }
    if (!source) return false;
    if (source.kind === "oversize") {
      notes.delete(rel);
      search.upsert({ path: rel, kind: "note", title: base, body: "", tags: "" }, source);
      return true;
    }
    const { bytes, ...proof } = source;
    const { body, data, tags } = indexFields(bytes.toString("utf8"), headers);
    const meta = data["huhu"] as { kind?: unknown; id?: unknown } | undefined;
    const huhuKind = typeof meta?.kind === "string" ? meta.kind : undefined;
    const knowledgeKind = huhuKind === "memory" || huhuKind === "wiki" ? huhuKind : undefined;
    const typedKnowledge = knowledgeKind && KINDS[knowledgeKind].schema.safeParse(data).success;
    // 文件夹笔记（文件夹里的 index.md）没有显式标题时，以文件夹名为标题（不取 H1）
    const folder = folderNoteDir(rel);
    const title =
      typeof data["title"] === "string"
        ? data["title"]
        : folder !== null
          ? path.posix.basename(folder)
          : (/^#\s+(.+)$/m.exec(body)?.[1] ?? base);
    const links = parseWikiLinks(body);
    if (!huhuKind || typedKnowledge) notes.set(rel, { path: rel, title, tags, links });
    else notes.delete(rel);
    const id = (huhuKind === "task" || typedKnowledge) && typeof meta?.id === "string" ? meta.id : undefined;
    search.upsert({ path: rel, kind: huhuKind ?? "note", title, body, tags: tags.join(" "), ...(id && { id }) }, proof);
    return true;
  }

  confirmedSourceKey(relative: string, source: Readonly<SearchSource>, access: SearchAccess): string | undefined {
    const { stat, realRelative, dynamic, sha256 } = access;
    if (realRelative !== relative || !regular(stat)) return;
    if (source.kind === "path") return searchFileKey(stat);
    if (source.kind === "oversize") return stat.size > MAX_INDEX_BYTES ? searchFileKey(stat) : undefined;
    if (stat.size > MAX_INDEX_BYTES) return;
    if (sha256 !== undefined) return sha256 === source.sha256 ? searchFileKey(stat) : undefined;
    // 动态授权、弱文件身份及时间粒度不足时逐条核对完整摘要。
    const strong =
      stat.dev !== 0n &&
      stat.ino !== 0n &&
      stat.birthtimeNs > 0n &&
      stat.ctimeNs > 0n &&
      stat.ctimeNs % 1000000n !== 0n;
    if (!dynamic && strong) {
      const key = searchFileKey(stat);
      if (key === source.fileKey) return key;
    }
    try {
      const current = readIndexBytes(this.root, relative, stat, this.binding);
      return current?.kind === "text" && current.sha256 === source.sha256 ? current.fileKey : undefined;
    } catch {
      return;
    }
  }
}
