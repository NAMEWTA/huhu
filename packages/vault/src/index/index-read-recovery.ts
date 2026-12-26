import { realpathSync } from "node:fs";
import path from "node:path";
import { directoryInstance } from "../identity.js";
import type { FileInfo } from "../watch/snapshot.js";
import { readIndexBytes, regular, searchFileKey, type IndexSourceReader, type NoteMeta } from "./index-file-source.js";
import type { IndexProjection, TreeEntry } from "./index-projection.js";
import type { SearchCorpus } from "./search-corpus.js";
import type { SearchDoc, SearchIndex, SearchSource } from "./search.js";

export type RecoveryFailure = { files: Map<string, FileInfo | undefined>; retried: boolean };

export function recoveryAttempt(
  prior: RecoveryFailure | undefined,
  snapshot: Map<string, FileInfo>,
  automatic: boolean,
  reader: IndexSourceReader,
) {
  if (!prior) return "first";
  let changed = false;
  const names = new Map<string, Set<string> | null>();
  for (const [rel, before] of prior.files) {
    const now = snapshot.get(rel);
    if (!now) {
      // 摘要读取失败也会使路径从快照消失。只有实际目录项缺失才按移除处理。
      if (!reader.firstMissingPrefix(rel, names)) return "wait";
      changed = true;
    } else if (
      !before ||
      now.identity !== before.identity ||
      now.revision !== before.revision ||
      now.size !== before.size ||
      (now.hash !== null && before.hash !== null && now.hash !== before.hash)
    )
      changed = true;
  }
  if (changed) return "first";
  return automatic && prior.retried ? "wait" : "retry";
}

/** Keep the original shared-snapshot failure baseline; manual retry retains
 * the earlier failed observation exactly as before. */
export function recoveryFailureFrom(
  failed: ReadonlySet<string>,
  snap: Map<string, FileInfo>,
  attempt: ReturnType<typeof recoveryAttempt> | undefined,
  prior: RecoveryFailure | undefined,
  automatic: boolean,
): RecoveryFailure {
  const files = new Map<string, FileInfo | undefined>();
  for (const rel of failed) {
    const previous = attempt === "retry" && !automatic ? prior?.files.get(rel) : undefined;
    files.set(rel, previous ?? snap.get(rel));
  }
  return { files, retried: attempt === "retry" && (automatic || !!prior?.retried) };
}

/** Use the actual one named row, and only the original already-admitted
 * index/corpus pair. The caller owns all live generation/lifecycle fences. */
export function repairObservedRead(
  rel: string,
  reader: IndexSourceReader,
  projection: IndexProjection,
  search: SearchIndex,
  corpus: SearchCorpus | undefined,
  suppressed: () => ReadonlySet<string>,
  fence: { beforePhysical(tree: TreeEntry): boolean; afterPhysical(tree: TreeEntry): boolean },
): boolean {
  const tree = projection.tree.get(rel);
  const stat = reader.statPath(rel);
  if (tree?.type !== "file" || search.sourceOf(rel) || !stat || !regular(stat) || stat.size > 65536n) return false;
  const real = realpathSync.native(reader.root);
  const rootId = directoryInstance(real);
  if (!rootId) return false;
  const rootStamp = JSON.stringify([real, ...rootId]);
  const version = searchFileKey(stat);
  const notes = new Map<string, NoteMeta>();
  const prepared: { row?: { doc: SearchDoc; source: SearchSource } } = {};
  const read = reader.indexFile(
    rel,
    notes,
    {
      withdraw() {},
      upsert(doc, source) {
        if (source) prepared.row = { doc, source };
      },
    },
    stat,
    suppressed(),
  );
  if (!read || !prepared.row) return false;
  const { doc, source } = prepared.row;
  const confirm = () => {
    if (!fence.beforePhysical(tree)) return false;
    const actual = realpathSync.native(reader.root);
    const id = directoryInstance(actual);
    if (
      !id ||
      JSON.stringify([actual, ...id]) !== rootStamp ||
      path
        .relative(actual, realpathSync.native(path.join(reader.root, rel)))
        .split(path.sep)
        .join("/") !== rel
    )
      return false;
    const current = reader.statPath(rel);
    if (!current || !regular(current) || searchFileKey(current) !== version || source.fileKey !== version)
      return false;
    if (source.kind === "text") {
      const reread = readIndexBytes(reader.root, rel, current, reader.binding);
      if (reread?.kind !== "text" || reread.fileKey !== version || reread.sha256 !== source.sha256) return false;
    }
    return fence.afterPhysical(tree);
  };
  const disk = corpus;
  if (disk && !disk.begin()) return false;
  let published = false;
  try {
    published = search.restoreMissing(doc, source, confirm);
  } finally {
    if (disk) {
      const persisted = disk.finish(published);
      if (published) disk.recordPersistence([rel], persisted);
      else if (!persisted) {
        disk.requestPurge(new Set([rel]));
        disk.reconcileCleanup();
      }
    }
  }
  if (!published) return false;
  const note = notes.get(rel);
  if (note) projection.notes.set(rel, note);
  if (tree.size !== Number(stat.size) || tree.mtimeMs !== Number(stat.mtimeMs)) {
    projection.tree.set(rel, { path: rel, type: "file", size: Number(stat.size), mtimeMs: Number(stat.mtimeMs) });
    projection.revision++;
  }
  projection.failedPaths.delete(rel);
  return true;
}
