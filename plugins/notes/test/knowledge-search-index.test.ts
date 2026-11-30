import { expect, test } from "vitest";
import { KnowledgeSearchIndex, type EmbeddingPort, type IndexDocument } from "../src/engine/knowledge/search-index.js";

const signal = () => new AbortController().signal;
function fixture() {
  let revision = "configuration-one";
  let dimensions = 2;
  let configured = true;
  let failing = false;
  let pause: { started: () => void; pending: Promise<void> } | undefined;
  const calls: string[][] = [];
  const model: EmbeddingPort = {
    embeddingConfig: () => (configured ? { revision, model: "fixture-embedding", dimensions } : undefined),
    run: (_limits, _signal, operation) =>
      operation({
        embed: async (texts, dimension) => {
          calls.push(texts);
          if (pause) {
            const gate = pause;
            pause = undefined;
            gate.started();
            await gate.pending;
          }
          if (failing) throw new Error("fixture failure");
          return texts.map(() => [1, ...Array.from({ length: dimension - 1 }, () => 0)]);
        },
      }),
  };
  let seq = 1;
  let rows: IndexDocument[] = [];
  const life = new AbortController();
  const index = new KnowledgeSearchIndex(model, life.signal, "/missing/vec0.so");
  const rebuild = (input: Parameters<typeof index.rebuild>[0] = {}) =>
    index.rebuild(
      input,
      async () => ({ stamp: String(seq), seq, documents: rows }),
      (expected) => expected === String(seq),
      signal(),
    );
  const define = (key: string, text = key, scope = "scope-allowed") => ({ key, entity: key, scope: { scopeId: scope }, body: text, current: () => rows.some((row) => row.key === key) });
  return {
    index,
    rebuild,
    life,
    define,
    calls,
    setDocs(...docs: IndexDocument[]) {
      seq++;
      rows = docs;
    },
    setModel(nextDimensions: number) {
      revision = "configuration-two";
      dimensions = nextDimensions;
    },
    setFailing() {
      failing = true;
    },
    setUnconfigured() {
      configured = false;
    },
    delay() {
      const pending = Promise.withResolvers<void>();
      const started = Promise.withResolvers<void>();
      pause = { started: started.resolve, pending: pending.promise };
      return { started: started.promise, finish: pending.resolve };
    },
  };
}

test("a rebuild folds in edits and withdrawal while embedding and publishes one replacement generation", async () => {
  const f = fixture();
  try {
    f.setDocs(f.define("keep"));
    expect(await f.rebuild()).toMatchObject({ state: "committed" });
    expect(f.index.status(new Set(["keep"]), true)).toMatchObject({ generation: 1, backlog: 0, vector: "exact-cosine" });

    f.setDocs(f.define("keep"), f.define("withdraw"));
    const waiting = f.delay();
    const replacement = f.rebuild();
    await waiting.started;
    expect(f.index.status(new Set(["keep", "withdraw"]), true)).toMatchObject({ generation: 1, backlog: 1, rebuild: { state: "running" } });
    f.setDocs(f.define("keep"), f.define("added"));
    waiting.finish();
    expect(await replacement).toMatchObject({ state: "committed" });
    const hits = await f.index.search("same query", new Set(["keep", "withdraw", "added"]), signal(), () => true);
    expect(hits.hits.map(({ key }) => key)).toEqual(["added", "keep"]);
    expect(f.index.status(new Set(["keep", "added"]), true)).toMatchObject({ generation: 2, backlog: 0, rebuild: { state: "committed" } });

    f.index.purgeEntities(new Set(["added"]));
    expect((await f.index.search("same query", new Set(["keep", "added"]), signal(), () => true)).hits.map(({ key }) => key)).toEqual(["keep"]);
  } finally {
    f.life.abort();
  }
});

test("cancellation and failed embedding preserve the old generation and model changes isolate dimensions", async () => {
  const f = fixture();
  try {
    f.setDocs(f.define("keep"));
    await f.rebuild();
    f.setDocs(f.define("keep"), f.define("pending"));
    const oldSpace = f.index.space()!.id;
    const waiting = f.delay();
    const replacement = f.rebuild();
    await waiting.started;
    const running = f.index.status(undefined, true).rebuild!;
    expect(await f.rebuild({ scope: { scopeId: "a-different-scope" } })).toMatchObject({ state: "failed", reason: "index-busy" });
    expect(f.index.cancel(running.operationId)).toMatchObject({ state: "cancelled" });
    waiting.finish();
    expect(await replacement).toMatchObject({ state: "cancelled" });
    expect(f.index.status(new Set(["keep", "pending"]), true)).toMatchObject({ generation: 1, backlog: 1, rebuild: { state: "cancelled" } });
    f.setFailing();
    expect(await f.rebuild()).toMatchObject({ state: "failed", reason: "model-unavailable" });
    expect(f.index.status(new Set(["keep"]), true)).toMatchObject({ generation: 1, backlog: 0 });
    f.setModel(4);
    expect(f.index.status(new Set(["keep"]), true)).toMatchObject({ generation: 0, backlog: 1, vector: "unavailable", space: { dimensions: 4 } });
    expect(await f.rebuild({ targetSpace: oldSpace })).toMatchObject({ state: "failed", reason: "space-mismatch" });
    expect((await f.index.search("query", new Set(["keep"]), signal(), () => true)).hits).toEqual([]);
    f.setUnconfigured();
    expect(await f.rebuild()).toMatchObject({ state: "failed", reason: "model-unconfigured" });
    expect(f.index.status().vector).toBe("off");
  } finally {
    f.life.abort();
  }
});

test("discard in-flight query embeddings when authority or model space changes", async () => {
  const f = fixture();
  try {
    f.setDocs(f.define("keep"));
    await f.rebuild();
    let authority = true;
    const waiting = f.delay();
    const result = f.index.search("volatile query", new Set(["keep"]), signal(), () => authority);
    await waiting.started;
    authority = false;
    waiting.finish();
    expect(await result).toEqual({ hits: [], reason: "snapshot-changed" });

    const modelWait = f.delay();
    const next = f.index.search("next query", new Set(["keep"]), signal(), () => true);
    await modelWait.started;
    f.setModel(4);
    modelWait.finish();
    expect(await next).toEqual({ hits: [], reason: "snapshot-changed" });
  } finally {
    f.life.abort();
  }
});
