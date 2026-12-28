import { lstatSync, realpathSync, type BigIntStats } from "node:fs";
import path from "node:path";
import { isCanonicalLocalRoot } from "../paths.js";
import { regular, type IndexSourceReader, type NoteMeta } from "./index-file-source.js";
import type {
  Changes,
  IndexProjection,
  PreparedCreation,
  PreparedCreationProjection,
  TreeEntry,
} from "./index-projection.js";
import type { SearchIndex } from "./search.js";

// An individual synchronous observation still cannot guarantee a host's I/O
// latency. Only small ordinary text files qualify for cooperative staging.
const WATCH_STAGE_MAX_BYTES = 64 * 1024;
const WATCH_STAGE_BUDGET_MS = 8;
export const WATCH_STAGE_ROWS = 32;
export const WATCH_STAGE_MAX_ROWS = 4096;
// The base maps can be much larger than the watcher batch. Copy them in
// private bounded turns, before the final native confirmation transaction.
const WATCH_STAGE_PROJECTION_ROWS = 512;

type StagedCreation = PreparedCreation & { readonly requestedPath: string };
type StagedProjection = Omit<PreparedCreationProjection, "rows"> & { rows: StagedCreation[] };

/** Only privately prepares rows for the one existing SearchIndex and
 * structural projection. The actual writer and stage-current checks remain
 * with VaultIndex, including the final synchronous publication. */
export class IndexWatchPreparation {
  constructor(
    private readonly reader: IndexSourceReader,
    private readonly projection: IndexProjection,
  ) {}

  async stageFreshCreation(
    changes: Changes,
    owner: SearchIndex,
    current: () => boolean,
    suppressed: () => ReadonlySet<string>,
  ) {
    await new Promise<void>((resolve) => setImmediate(resolve));
    let started = performance.now();
    let rows = 0;
    let bytes = 0;
    const prepared: StagedCreation[] = [];
    for (const { path: relative } of changes) {
      if (!current()) return;
      // No remote, large, special, ignored or already registered path takes
      // this route. Use the exact original stat, source and Markdown rules.
      const ext = path.extname(relative).toLowerCase();
      const stat = this.reader.statPath(relative);
      if ((ext !== ".md" && ext !== ".txt") || !stat || !regular(stat) || stat.size > WATCH_STAGE_MAX_BYTES) return;
      bytes += Number(stat.size);
      // Keep private candidate text/terms bounded, including ordinary large
      // bursts. A larger batch retains the original synchronous behavior.
      if (bytes > 16 * 1024 * 1024) return;
      const row = this.reader.observe(relative, stat, suppressed());
      if (!row || row.source.kind !== "text") return;
      const note = row.note;
      // Format only the immutable requested spelling in this bounded turn.
      // Resolve both physical paths anew during final confirmation.
      const doc = owner.prepareDocument(row.doc, row.source);
      const requestedPath = path.join(this.reader.root, doc.path);
      prepared.push({ doc, source: row.source, requestedPath, stat, ...(note && { note }) });
      if (++rows >= WATCH_STAGE_ROWS || performance.now() - started >= WATCH_STAGE_BUDGET_MS) {
        await new Promise<void>((resolve) => setImmediate(resolve));
        started = performance.now();
        rows = 0;
      }
    }
    return current() ? prepared : undefined;
  }

  /** Build the complete private tree and notes in bounded turns. Every
   * yield rechecks the live owner. Each new entry still needs a fresh
   * physical confirmation before the batch can be published. */
  async stageCreationProjection(
    rows: StagedCreation[],
    current: () => boolean,
    healthy: () => boolean,
  ): Promise<StagedProjection | undefined> {
    const sourceTree = this.projection.tree;
    const sourceNotes = this.projection.notes;
    const sourceFailures = this.projection.failedPaths;
    const sourceRevision = this.projection.revision;
    const same = () =>
      current() &&
      this.projection.tree === sourceTree &&
      this.projection.notes === sourceNotes &&
      this.projection.failedPaths === sourceFailures &&
      sourceFailures.size === 0 &&
      this.projection.revision === sourceRevision &&
      healthy();
    if (!same()) return;
    const tree = new Map<string, TreeEntry>();
    const notes = new Map<string, NoteMeta>();
    let revision = sourceRevision;
    let copied = 0;
    let started = performance.now();
    const full = () => ++copied >= WATCH_STAGE_PROJECTION_ROWS || performance.now() - started >= WATCH_STAGE_BUDGET_MS;
    const pause = async () => {
      await new Promise<void>((resolve) => setImmediate(resolve));
      copied = 0;
      started = performance.now();
    };
    for (const [key, entry] of sourceTree) {
      tree.set(key, entry);
      if (full()) {
        await pause();
        if (!same()) return;
      }
    }
    for (const [key, note] of sourceNotes) {
      notes.set(key, note);
      if (full()) {
        await pause();
        if (!same()) return;
      }
    }
    for (const { doc, stat, note } of rows) {
      revision += this.projection.updateTreePath(doc.path, stat, tree);
      notes.delete(doc.path);
      if (note) notes.set(doc.path, note);
      if (full()) {
        await pause();
        if (!same()) return;
      }
    }
    if (!same()) return;
    const failedPaths = new Set<string>();
    return { rows, sourceTree, sourceNotes, sourceFailures, sourceRevision, revision, tree, notes, failedPaths };
  }

  /** Confirm precisely the original file → root → directory entry → source
   * sequence, in the original row order. Never publish or reuse a physical
   * observation as permission. */
  confirmPreparedCreationRows(rows: StagedCreation[]): boolean {
    // At the final ordinary, single-threaded commit boundary every path
    // is freshly checked. Same strong identity is an existing index
    // proof; on weak filesystems read the complete bytes and compare SHA
    // using the original guarded reader. A changed path is not a candidate.
    const direct = path.sep === "/" || isCanonicalLocalRoot(this.reader.root);
    for (const row of rows) {
      let realRelative: string;
      let stat: BigIntStats | undefined;
      try {
        // Same native identity boundary as the live search guard: both
        // full physical paths are read afresh for THIS file, followed by
        // its current ordinary directory entry. No parent/root cache.
        const absolute = row.requestedPath;
        const file = realpathSync.native(absolute);
        const root = realpathSync.native(this.reader.root);
        // Both native observations are still fresh for this row. Staging
        // has already accepted this normalized relative path; equality of
        // both independently resolved local spellings proves the pure
        // relative-path result without another formatting pass.
        realRelative =
          direct && root === this.reader.root && file === absolute
            ? row.doc.path
            : path.relative(root, file).split(path.sep).join("/");
        stat = lstatSync(absolute, { bigint: true, throwIfNoEntry: false });
      } catch {
        return false;
      }
      if (!stat || !regular(stat) || stat.size > WATCH_STAGE_MAX_BYTES) return false;
      const key = this.reader.confirmedSourceKey(row.doc.path, row.source, { realRelative, stat, dynamic: false });
      // The private tree was populated from these two fields before this
      // final observation. A mismatch discards it and rereads the whole batch.
      if (key !== row.source.fileKey || stat.size !== row.stat.size || stat.mtimeMs !== row.stat.mtimeMs) return false;
    }
    return true;
  }
}
