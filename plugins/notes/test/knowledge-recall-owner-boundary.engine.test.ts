import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type {
  CapabilityResult,
  KnowledgeCapabilityName,
  KnowledgeCapabilityOutput,
  KNOWLEDGE_CAPABILITY_CONTRACTS,
} from "@huhu/contracts";
import type { z } from "zod";
import { expect, test } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";

function success<T>(result: CapabilityResult<T>) {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.data;
}

test("recall keeps one ranked source order, read budget and current receipt across real corpus and memory projections", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-recall-owners-"));
  for (let index = 0; index < 25; index++) {
    writeFileSync(
      path.join(directory.path, `ordinary-${index}.md`),
      "# Ordinary fixture\nIndependent orchard notes.\n",
    );
  }
  const sourceText = "# Amber one\nSaffron owner fixture and original evidence.\n";
  writeFileSync(path.join(directory.path, "amber-one.md"), sourceText);
  writeFileSync(
    path.join(directory.path, "amber-two.md"),
    "# Amber two\nSaffron owner fixture and alternate observation.\n",
  );
  writeFileSync(
    path.join(directory.path, "amber-three.md"),
    "# Amber three\nSaffron owner fixture and third observation.\n",
  );
  const engine = await boot({ vaultPath: directory.path, create: true });
  const call = <C extends KnowledgeCapabilityName>(
    capability: C,
    input: z.input<(typeof KNOWLEDGE_CAPABILITY_CONTRACTS)[C]["input"]>,
  ) =>
    engine.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
    }) as Promise<CapabilityResult<KnowledgeCapabilityOutput<C>>>;
  try {
    const query = { query: "Saffron", view: "raw" } as const;
    const whole = success(await call("knowledge.search", { ...query, limit: 3 }));
    expect(whole.hits.map(({ path }) => path).sort()).toEqual(["amber-one.md", "amber-three.md", "amber-two.md"]);
    expect(whole.hits.map(({ relevance }) => relevance.rank)).toEqual([1, 2, 3]);
    const first = success(await call("knowledge.search", { ...query, limit: 1 }));
    expect(first.nextCursor).toEqual(expect.any(String));
    const second = success(await call("knowledge.search", { ...query, limit: 1, cursor: first.nextCursor }));
    expect(second.nextCursor).toEqual(expect.any(String));
    const third = success(await call("knowledge.search", { ...query, limit: 1, cursor: second.nextCursor }));
    expect(third.nextCursor).toBeUndefined();
    expect(
      [first, second, third].flatMap(({ hits }) => hits.map(({ ref, relevance }) => ({ ref, rank: relevance.rank }))),
    ).toEqual(whole.hits.map(({ ref, relevance }) => ({ ref, rank: relevance.rank })));
    const source = whole.hits.find(({ path }) => path === "amber-one.md")!;
    const read = success(await call("knowledge.read", { ref: source.ref }));
    expect(read).toMatchObject({
      ref: source.ref,
      content: sourceText,
      rootEvidenceIds: source.rootEvidenceIds,
      truncated: false,
    });
    expect(read.budget.returnedChars).toBeGreaterThan(0);
    expect(read.budget.sessionChars).toBeGreaterThan(third.budget.sessionChars);
    const remembered = {
      statement: "Saffron owner fixture and original evidence.",
      type: "fact" as const,
      scope: {},
      sourceRefs: [source.ref],
      core: true,
    };
    const saved = success(await call("memory.remember", remembered));
    if (!saved.ref) throw new Error("Missing committed memory reference");
    expect(success(await call("memory.remember", remembered)).ref).toBe(saved.ref);
    const recalled = success(await call("knowledge.search", { query: "Saffron", view: "memory" }));
    expect(recalled.hits).toMatchObject([
      { ref: saved.ref, sourceRefs: [source.ref], rootEvidenceIds: source.rootEvidenceIds },
    ]);
    const snapshot = success(await call("knowledge.context.get", {}));
    expect(snapshot.items).toMatchObject([{ ref: saved.ref, sourceRefs: [source.ref] }]);
    expect(success(await call("knowledge.context.check", { snapshotId: snapshot.snapshotId })).valid).toBe(true);
    const row = success(await call("knowledge.read", { ref: saved.ref }));
    expect(row.content).toBe(remembered.statement);
    // The ordinary owner edit advances the same receipt authority, not a second projection ledger.
    success(
      await call("memory.correct", {
        ref: saved.ref,
        expectedRevision: row.revision,
        statement: "Saffron owner corrected observation.",
        resolution: "correct",
        reason: "ordinary edit",
      }),
    );
    expect(success(await call("knowledge.context.check", { snapshotId: snapshot.snapshotId }))).toMatchObject({
      valid: false,
      reason: "SNAPSHOT_INVALIDATED",
    });
    expect(await call("knowledge.cite", { queryId: recalled.queryId, refs: [saved.ref] })).toMatchObject({ ok: false });
  } finally {
    await engine.shutdown();
  }
}, 30_000);
