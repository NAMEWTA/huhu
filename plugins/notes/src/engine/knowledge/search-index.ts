import { randomUUID } from "node:crypto";
import { setImmediate as yieldNow } from "node:timers/promises";
import type { KnowledgeIndexReason, KnowledgeIndexRun, KnowledgeScope, KnowledgeVectorSpace } from "@huhu/contracts";
import { bundledKnowledgeVectorPath, KnowledgeVectorIndex, knowledgeChunks, knowledgeVector, type KnowledgeVectorChunk } from "@huhu/vault";
import { scopeMatches } from "./memory.js";
import type { KnowledgeModelBudget } from "./model.js";
import { hashKnowledgeBytes } from "./normalize-source.js";
import type { z } from "zod";

type Reason = z.infer<typeof KnowledgeIndexReason>;
type Run = z.infer<typeof KnowledgeIndexRun>;
type Space = z.infer<typeof KnowledgeVectorSpace>;

export type EmbeddingPort = {
  embeddingConfig(): { model: string; dimensions: number; revision: string } | undefined;
  run<T>(limits: KnowledgeModelBudget, signal: AbortSignal, operation: (model: { embed(input: string[], dimension: number): Promise<number[][]> }) => Promise<T>): Promise<T>;
};

export type IndexDocument = { key: string; entity: string; scope: KnowledgeScope; body: string; current: () => boolean };
type ProjectionRow = Omit<IndexDocument, "body" | "current"> & { chunks: KnowledgeVectorChunk[] };
type Projection = { space: Space; vector: KnowledgeVectorIndex; rows: Map<string, ProjectionRow>; generation: number; indexedSeq: number };
type BuildSnapshot = { stamp: string; seq: number; partial?: boolean; documents: IndexDocument[] };
type Build = { run: Run; stop: AbortController };
const TOKENIZER_VERSION = "opencc-han12-v1/chunk1200-overlap120-v1";
const MAX_CHUNKS = 4_096;
const BATCH = 6;
const QUERY_MS = 1500;
const REBUILD_MS = 40_000;
const MAX_INDEX_BYTES = 8_000_000;
const MAX_VECTOR_BYTES = 64 * 1024 * 1024;

class RebuildFailure extends Error {
  constructor(readonly reason: Reason) {
    super(reason);
  }
}

export class KnowledgeSearchIndex {
  private active: Projection | undefined;
  private current: Build | undefined;
  private latest: Run | undefined;
  private generation = 0;

  constructor(
    private readonly model: EmbeddingPort | undefined,
    private readonly life: AbortSignal,
    private readonly extension = bundledKnowledgeVectorPath(process.env["HUHU_KNOWLEDGE_VECTOR_RESOURCES"]),
  ) {
    life.addEventListener(
      "abort",
      () => {
        this.current?.stop.abort();
        this.active?.vector.close();
        this.active = undefined;
      },
      { once: true },
    );
  }

  space(): Space | undefined {
    const config = this.model?.embeddingConfig();
    if (!config) return;
    const { revision, dimensions, model } = config;
    return { id: hashKnowledgeBytes(JSON.stringify([revision, model, dimensions, TOKENIZER_VERSION])), model, dimensions, tokenizerVersion: TOKENIZER_VERSION };
  }

  private compatible(space = this.space()) {
    return this.active?.space.id === space?.id ? this.active : undefined;
  }

  status(keys?: ReadonlySet<string>, maintenance = false) {
    const space = this.space();
    const generation = this.compatible(space);
    const backlog = keys && space ? [...keys].filter((key) => !generation?.rows.has(key)).length : undefined;
    const reason: Reason | undefined = !space ? "model-unconfigured" : !generation ? "index-pending" : generation.vector.backend === "exact-cosine" ? "extension-unavailable" : undefined;
    const rebuild = this.current?.run ?? this.latest;
    return {
      ...(backlog !== undefined && { backlog }),
      ...(maintenance && rebuild && { rebuild }),
      ...(space && { space }),
      ...(reason && { reason }),
      generation: generation?.generation ?? 0,
      indexedSeq: generation?.indexedSeq ?? 0,
      indexing: !!this.current,
      vector: !space ? ("off" as const) : (generation?.vector.backend ?? ("unavailable" as const)),
    };
  }

  /** M8 calls this after the durable tombstone for each affected entity and fragment owner. */
  purgeEntities(entities: ReadonlySet<string>) {
    this.current?.stop.abort();
    const active = this.active;
    if (!active) return;
    const removed = new Set<string>();
    for (const [key, row] of active.rows) {
      if (!entities.has(row.entity)) continue;
      removed.add(key);
      active.rows.delete(key);
    }
    active.vector.delete((key) => removed.has(key));
    if (removed.size) active.generation = ++this.generation;
  }

  cancel(operationId: string): Run {
    if (this.current?.run.operationId === operationId) {
      this.current.stop.abort();
      return { operationId, state: "cancelled" };
    }
    return this.latest?.operationId === operationId ? this.latest : { operationId, state: "failed", reason: "operation-not-found" };
  }

  private embed(texts: string[], space: Space, signal: AbortSignal, maxMs: number) {
    const bytes = texts.reduce((sum, text) => sum + Buffer.byteLength(text) + 1, 0);
    return this.model!.run(
      {
        maxInputTokens: bytes,
        maxOutputTokens: 0,
        maxTotalTokens: bytes,
        maxCalls: 1,
        maxRetries: 0,
        maxMs,
        timeoutMs: maxMs,
        maxResponseBytes: Math.min(4 * 1024 * 1024, 4096 + 32 * space.dimensions * texts.length),
      },
      signal,
      async (model) => {
        const values = await model.embed(texts, space.dimensions);
        return texts.map((_, index) => {
          const vector = knowledgeVector(values[index] ?? [], space.dimensions);
          if (!vector) throw new RebuildFailure("model-unavailable");
          return vector;
        });
      },
    );
  }

  async search(query: string, keys: ReadonlySet<string>, signal: AbortSignal, stillCurrent: () => boolean, maxMs?: number) {
    const active = this.compatible();
    if (!active || ![...keys].some((key) => active.rows.has(key))) return { hits: [] };
    let vector: Float32Array;
    try {
      const embeddings = await this.embed([query], active.space, AbortSignal.any([signal, this.life]), Math.min(QUERY_MS, maxMs ?? QUERY_MS));
      vector = embeddings[0]!;
    } catch {
      return { hits: [], reason: "model-unavailable" as const };
    }
    if (signal.aborted || !stillCurrent() || this.compatible() !== active) return { hits: [], reason: "snapshot-changed" as const };
    return active.vector.search(vector, keys, 500);
  }

  async rebuild(
    input: { scope?: KnowledgeScope | undefined; targetSpace?: string | undefined; budget?: { maxMs?: number | undefined; maxBytes?: number | undefined; maxTokens?: number | undefined } | undefined; entityIds?: ReadonlySet<string> },
    snapshot: (signal: AbortSignal) => Promise<BuildSnapshot>,
    current: (stamp: string) => boolean,
    signal: AbortSignal,
  ): Promise<Run> {
    const operationId = `index-${randomUUID()}`;
    const result = (state: Run["state"], reason?: Reason): Run => ({ operationId, state, ...(reason && { reason }) });
    if (this.current) return result("failed", "index-busy");
    const space = this.space();
    if (!space) return (this.latest = result("failed", "model-unconfigured"));
    if (input.targetSpace && input.targetSpace !== space.id) return (this.latest = result("failed", "space-mismatch"));

    const stop = new AbortController();
    this.current = { run: result("running"), stop };
    const maxMs = Math.min(REBUILD_MS, input.budget?.maxMs ?? REBUILD_MS);
    const deadline = performance.now() + maxMs;
    const tokenBudget = Math.min(MAX_INDEX_BYTES, input.budget?.maxTokens ?? MAX_INDEX_BYTES, input.budget?.maxBytes ?? MAX_INDEX_BYTES);
    let spent = 0;
    const time = AbortSignal.timeout(maxMs);
    const lifetime = AbortSignal.any([stop.signal, signal, this.life, time]);
    const reusable = new Map(this.compatible(space)?.rows);
    const check = () => {
      lifetime.throwIfAborted();
      if (this.space()?.id !== space.id) throw new RebuildFailure("snapshot-changed");
    };
    let candidate: KnowledgeVectorIndex | undefined;
    try {
      // Replay changes against the new generation while the old one remains queryable.
      for (;;) {
        check();
        const batch = await snapshot(lifetime);
        if (!current(batch.stamp)) continue;
        if (batch.partial) throw new RebuildFailure("budget-exhausted");
        const rows = new Map([...reusable].filter(([, row]) => !scopeMatches(row.scope, input.scope) || (input.entityIds && !input.entityIds.has(row.entity))));
        let count = [...rows.values()].reduce((sum, row) => sum + row.chunks.length, 0);
        let changed = false;

        for (const { body, current: documentCurrent, ...document } of batch.documents) {
          check();
          let row = reusable.get(document.key);
          if (!row) {
            const parts = knowledgeChunks(body);
            if (count + parts.length > MAX_CHUNKS || (count + parts.length) * space.dimensions * 4 > MAX_VECTOR_BYTES) throw new RebuildFailure("budget-exhausted");
            const indexed: KnowledgeVectorChunk[] = [];
            for (let start = 0; start < parts.length; start += BATCH) {
              await yieldNow(undefined, { signal: lifetime });
              if (!current(batch.stamp) || !documentCurrent()) {
                changed = true;
                break;
              }
              check();
              const items = parts.slice(start, start + BATCH);
              const texts = items.map(({ text }) => text);
              spent += texts.reduce((sum, text) => sum + Buffer.byteLength(text) + 1, 0);
              if (spent > tokenBudget) throw new RebuildFailure("budget-exhausted");
              const vectors = await this.embed(texts, space, lifetime, Math.max(1, Math.floor(deadline - performance.now())));
              check();
              if (!current(batch.stamp) || !documentCurrent()) {
                changed = true;
                break;
              }
              items.forEach(({ offset }, index) => indexed.push({ offset, key: document.key, vector: vectors[index]! }));
            }
            if (changed) break;
            row = { ...document, chunks: indexed };
            reusable.set(document.key, row);
          }
          rows.set(document.key, row);
          count += row.chunks.length;
        }
        if (changed || !current(batch.stamp) || !batch.documents.every((doc) => doc.current())) continue;
        if (count > MAX_CHUNKS || count * space.dimensions * 4 > MAX_VECTOR_BYTES) throw new RebuildFailure("budget-exhausted");
        const vectors = new KnowledgeVectorIndex(space.dimensions, this.extension);
        candidate = vectors;
        let written = 0;
        for (const row of rows.values())
          for (const chunk of row.chunks) {
            if (++written % 48 === 0) await yieldNow(undefined, { signal: lifetime });
            vectors.add(chunk);
          }
        check();
        if (!current(batch.stamp) || !batch.documents.every((doc) => doc.current())) {
          vectors.close();
          candidate = undefined;
          continue;
        }
        const previous = this.active;
        this.active = { space, rows, vector: vectors, generation: ++this.generation, indexedSeq: batch.seq };
        previous?.vector.close();
        candidate = undefined;
        return (this.latest = result("committed"));
      }
    } catch (error) {
      if (stop.signal.aborted || signal.aborted || this.life.aborted) return (this.latest = result("cancelled"));
      const reason = time.aborted ? "budget-exhausted" : error instanceof RebuildFailure ? error.reason : candidate ? "index-failed" : "model-unavailable";
      return (this.latest = result("failed", reason));
    } finally {
      candidate?.close();
      this.current = undefined;
    }
  }
}
