import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult, KnowledgeCapabilityName, KnowledgeCapabilityOutput } from "@huhu/contracts";
import { expect, test } from "vitest";
import { durableWait } from "./fixtures/durable-wait.js";
import { boot } from "../../../apps/engine/src/boot.js";

const quote = "部署前先运行完整检查";
const filename = "发布流程.md";
const body = `# 发布流程\n\n准备发布：${quote}，然后记录结果。\n`;

test("remembered passages survive reopening and relocation, and source lookup follows the note identity", async () => {
  using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-memory-source-"));
  writeFileSync(path.join(directory.path, filename), body);
  writeFileSync(path.join(directory.path, "相同原句.md"), body);
  let engine = await boot({ vaultPath: directory.path, create: true });
  const request = (capability: string, input: unknown) =>
    engine.dispatcher.call("desktop", { capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() });
  const call = async <C extends KnowledgeCapabilityName>(capability: C, input: unknown) => {
    const result = (await request(capability, input)) as CapabilityResult<KnowledgeCapabilityOutput<C>>;
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    return result.data;
  };
  const lookup = async (sourcePath: string) =>
    (await call("knowledge.search", { view: "memory", query: "*", sourcePath })).hits;
  const save = async (rel: string, text: string) => {
    const read = await request("notes.read", { path: rel });
    expect(read.ok).toBe(true);
    const { version } = (read as { data: { version: string } }).data;
    expect(await request("notes.save", { path: rel, text, expectedVersion: version })).toMatchObject({ ok: true });
  };

  try {
    for (const params of [{ view: "auto" }, { view: "memory", reviewOnly: true }]) {
      expect(await request("knowledge.search", { ...params, sourcePath: filename, query: "发布" })).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
    }
    const sources = await call("knowledge.search", { view: "raw", query: filename });
    const original = sources.hits.find(({ path }) => path === filename)!;
    expect(original).toBeDefined();
    const input = {
      statement: "发布前完成验证",
      type: "decision",
      scope: {},
      sourceRefs: [original.ref],
      sourceSelection: { ref: original.ref, quote, prefix: "准备发布：", suffix: "，然后记录结果。" },
    };
    expect(
      await request("memory.remember", {
        ...input,
        sourceSelection: { ...input.sourceSelection, quote: "没有出现的原文" },
      }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    const memory = await call("memory.remember", input);
    await call("memory.remember", { statement: "独立记忆", scope: {}, type: "fact" });
    expect(await lookup(filename)).toMatchObject([
      {
        ref: memory.ref,
        sourcePassages: [{ state: "located", passage: { exact: quote, start: body.indexOf(quote) } }],
      },
    ]);
    expect(await lookup("相同原句.md")).toEqual([]);

    await engine.shutdown();
    engine = await boot({ vaultPath: directory.path });
    const prepended = "本周新增一条说明。\n\n" + body;
    await save(filename, prepended);
    expect(await lookup(filename)).toMatchObject([
      {
        ref: memory.ref,
        sourcePassages: [{ state: "located", passage: { exact: quote, start: prepended.indexOf(quote) } }],
      },
    ]);

    await save(filename, prepended.replace(quote, "改用新的部署要求"));
    expect(await lookup(filename)).toMatchObject([{ ref: memory.ref, sourcePassages: [{ state: "unavailable" }] }]);
    expect(await lookup("相同原句.md")).toEqual([]);

    const forgotten = await call("knowledge.read", { ref: memory.ref });
    await call("memory.forget", { mode: "apply", ref: memory.ref, expectedRevision: forgotten.revision });
    expect(await lookup(filename)).toEqual([]);
    writeFileSync(path.join(directory.path, filename), prepended);
    const search = await call("knowledge.search", { view: "raw", query: filename });
    const current = search.hits.find(({ path }) => path === filename)!;
    expect(current).toBeDefined();
    expect((await call("knowledge.read", { ref: current.ref })).content).not.toContain(quote);
  } finally {
    await engine.shutdown();
  }
}, 25_000);

test(
  "a source backlink is hidden after evidence use is withdrawn",
  async () => {
    using directory = mkdtempDisposableSync(path.join(tmpdir(), "huhu-memory-source-revoke-"));
    writeFileSync(path.join(directory.path, filename), body);
    const engine = await boot({ vaultPath: directory.path, create: true });
    async function call<C extends KnowledgeCapabilityName>(capability: C, input: unknown) {
      const result = (await engine.dispatcher.call("desktop", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      })) as CapabilityResult<KnowledgeCapabilityOutput<C>>;
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.data;
    }
    try {
      const source = await call("knowledge.sources.configure", {
        registration: { kind: "vault", path: filename },
        expectedRevision: "r0",
        permissions: { recall: true, evidence: true },
      });
      const raw = await call("knowledge.search", { view: "raw", query: filename });
      const memory = await call("memory.remember", {
        scope: {},
        type: "decision",
        statement: "发布前完成验证",
        sourceRefs: [raw.hits[0]!.ref],
      });
      const input = { view: "memory", query: "*", sourcePath: filename };
      expect((await call("knowledge.search", input)).hits).toMatchObject([{ ref: memory.ref }]);
      await call("knowledge.sources.configure", {
        sourceId: source.sourceId,
        expectedRevision: source.configurationRevision,
        permissions: { recall: true },
      });
      expect((await call("knowledge.search", input)).hits).toEqual([]);
    } finally {
      await engine.shutdown();
    }
  },
  durableWait(5_000),
);
