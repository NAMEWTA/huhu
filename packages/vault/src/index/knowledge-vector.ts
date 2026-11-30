import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { KnowledgeMatch } from "./knowledge-lexical.js";

export const KNOWLEDGE_EXACT_VECTOR_OPERATIONS = 524_288;
const SQL_BATCH = 512;
const MAX_DISTANCE = 0.65;
const CHUNK_SIZE = 1_200;
const OVERLAP = 120;

export type KnowledgeVectorChunk = { key: string; offset: number; vector: Float32Array };
export type KnowledgeVectorResult = {
  hits: KnowledgeMatch[];
  backend: "sqlite-vec" | "exact-cosine" | "unavailable";
  reason?: "extension-unavailable" | "exact-budget";
};

export function bundledKnowledgeVectorPath(resources?: string) {
  if (!resources) return undefined;
  const ext = { linux: "so", darwin: "dylib", win32: "dll" }[process.platform as "linux" | "darwin" | "win32"];
  return ext && path.join(resources, "knowledge-vector", `${process.platform}-${process.arch}`, `vec0.${ext}`);
}

export function knowledgeVector(values: readonly number[], dimension: number): Float32Array | undefined {
  if (values.length !== dimension || !values.every(Number.isFinite)) return undefined;
  const length = Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
  if (!Number.isFinite(length) || length === 0) return undefined;
  return Float32Array.from(values, (value) => value / length);
}

export function knowledgeChunks(body: string) {
  const boundary = (offset: number) => {
    const unit = body.charCodeAt(offset);
    return unit >= 0xdc00 && unit <= 0xdfff ? offset + 1 : offset;
  };
  const parts = [];
  for (let offset = 0; offset < body.length; offset = boundary(offset + CHUNK_SIZE - OVERLAP)) {
    const end = boundary(Math.min(offset + CHUNK_SIZE, body.length));
    const text = body.slice(offset, end);
    if (text.trim()) parts.push({ text, offset });
    if (end === body.length) break;
  }
  return parts;
}

export class KnowledgeVectorIndex {
  private readonly rows = new Map<number, KnowledgeVectorChunk>();
  private db: DatabaseSync | undefined;
  private nextId = 1;

  constructor(
    readonly dimension: number,
    extension: string | undefined,
  ) {
    if (!Number.isSafeInteger(dimension) || dimension < 1 || dimension > 8192) throw new RangeError("Invalid embedding dimension");
    if (!extension) return;
    const db = new DatabaseSync(":memory:", { allowExtension: true });
    try {
      db.loadExtension(extension, "sqlite3_vec_init");
      db.enableLoadExtension(false);
      db.exec(`CREATE VIRTUAL TABLE chunks USING vec0(embedding FLOAT[${dimension}] distance_metric=cosine)`);
      this.db = db;
    } catch {
      db.close();
    }
  }

  get backend() {
    return this.db ? ("sqlite-vec" as const) : ("exact-cosine" as const);
  }
  get storageBytes() {
    if (!this.db) return this.rows.size * this.dimension * Float32Array.BYTES_PER_ELEMENT;
    const pages = Number(this.db.prepare("PRAGMA page_count").get()?.page_count);
    return pages * Number(this.db.prepare("PRAGMA page_size").get()?.page_size);
  }

  add(chunk: KnowledgeVectorChunk) {
    if (chunk.vector.length !== this.dimension) throw new RangeError("Embedding space mismatch");
    const rowid = this.nextId++;
    this.db?.prepare("INSERT INTO chunks(rowid, embedding) VALUES (?, ?)").run(BigInt(rowid), Buffer.from(chunk.vector.buffer, chunk.vector.byteOffset, chunk.vector.byteLength));
    this.rows.set(rowid, chunk);
  }

  delete(eligible: (key: string) => boolean) {
    const remove = this.db?.prepare("DELETE FROM chunks WHERE rowid = ?");
    for (const [rowid, row] of this.rows) {
      if (!eligible(row.key)) continue;
      remove?.run(BigInt(rowid));
      this.rows.delete(rowid);
    }
  }

  close() {
    this.db?.close();
    this.db = undefined;
    this.rows.clear();
  }

  search(vector: Float32Array, eligible: ReadonlySet<string>, limit: number): KnowledgeVectorResult {
    if (vector.length !== this.dimension) throw new RangeError("Embedding space mismatch");
    const rows = [...this.rows].filter(([, row]) => eligible.has(row.key));
    const matches = new Map<string, { offset: number; distance: number }>();
    const accept = (rowid: number, distance: number) => {
      if (!Number.isFinite(distance) || distance > MAX_DISTANCE) return;
      const { key, offset } = this.rows.get(rowid)!;
      const prior = matches.get(key);
      if (!prior || distance < prior.distance || (distance === prior.distance && offset < prior.offset)) matches.set(key, { distance, offset });
    };
    let fallback = !this.db;
    if (this.db) {
      const input = Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength);
      try {
        // Filtering is part of vec0's MATCH query. Per batch all allowed chunks enter the ranking,
        // so many chunks from one revision cannot consume all of the result slots.
        const scan = this.db.prepare(`SELECT rowid, distance FROM chunks WHERE embedding MATCH ? AND k = ?
          AND rowid IN (SELECT value FROM json_each(?)) ORDER BY distance`);
        for (let start = 0; start < rows.length; start += SQL_BATCH) {
          const ids = rows.slice(start, start + SQL_BATCH).map(([id]) => id);
          const matches = scan.all(input, BigInt(ids.length), JSON.stringify(ids));
          if (matches.length !== ids.length) throw new Error("Incomplete vec0 filter");
          const allowed = new Set(ids);
          for (const hit of matches) {
            const rowid = Number(hit.rowid);
            if (!allowed.delete(rowid)) throw new Error("Unexpected vec0 row");
            accept(rowid, Number(hit.distance));
          }
        }
      } catch {
        matches.clear();
        fallback = true;
      }
    }
    if (fallback) {
      if (rows.length * this.dimension > KNOWLEDGE_EXACT_VECTOR_OPERATIONS) return { hits: [], backend: "unavailable", reason: "exact-budget" };
      for (const [id, row] of rows) {
        let similarity = 0;
        for (let i = 0; i < vector.length; i++) similarity += vector[i]! * row.vector[i]!;
        accept(id, 1 - similarity);
      }
    }
    const hits = [...matches]
      .sort(([a, left], [b, right]) => left.distance - right.distance || a.localeCompare(b))
      .slice(0, limit)
      .map(([key, { offset }]) => ({ key, offset }));
    return fallback ? { hits, backend: "exact-cosine", reason: "extension-unavailable" } : { hits, backend: "sqlite-vec" };
  }
}
