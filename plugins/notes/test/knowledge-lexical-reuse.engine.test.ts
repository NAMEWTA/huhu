import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync, readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult, KnowledgeCapabilityName, KnowledgeCapabilityOutput } from "@huhu/contracts";
import * as vault from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { KnowledgeRecall } from "../src/engine/knowledge/recall.js";
import { KnowledgeSnapshot } from "../src/engine/knowledge/publication.js";
import * as documents from "../src/engine/knowledge/documents.js";
import * as hashes from "../src/engine/knowledge/normalize-source.js";

const { KnowledgeLexicalIndex } = vault;
const scope = { scopeId: "scope-harbour", projectId: "码头" };
const web = "web:fixture";
const timeout = process.platform === "win32" ? 90_000 : 45_000;

async function open(vaultPath: string) {
  const engine = await boot({ vaultPath, create: true });
  async function request<T>(capability: string, input: object, caller: "desktop" | "web:fixture" = "desktop") {
    return engine.dispatcher.call(caller, {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
    }) as Promise<CapabilityResult<T>>;
  }
  async function invoke<T>(capability: string, input: object, caller?: "desktop" | "web:fixture") {
    const answer = await request<T>(capability, input, caller);
    if (!answer.ok) throw new Error(JSON.stringify(answer.error));
    return answer.data;
  }
  const call = <K extends KnowledgeCapabilityName>(capability: K, input: object, caller?: "desktop" | "web:fixture") =>
    invoke<KnowledgeCapabilityOutput<K>>(capability, input, caller);
  const save = (statement: string, extra = {}) => call("memory.remember", { scope, statement, type: "fact", ...extra });
  const search = (query: string, extra = {}) => call("knowledge.search", { query, scope, ...extra });
  return { engine, vaultPath, call, invoke, request, save, search };
}

test(
  "W09 hot search still reads and hashes current bytes, skips Markdown parsing and FTS writes, replaces one correction",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-hot-"));
    // These process-wide parser spies must count only searches. Native directory
    // reconciliation can independently parse both pages during a single correction.
    // start now owns the initial snapshot as well. Stop events only after it
    // has handed the real snapshot to the index and published the first build.
    const start = vault.VaultWatcher.prototype.start;
    const watcher = vi.spyOn(vault.VaultWatcher.prototype, "start").mockImplementationOnce(async function (
      this: vault.VaultWatcher,
      ...args
    ) {
      await start.apply(this, args);
      await this.close();
    });
    const f = await open(dir.path).finally(() => watcher.mockRestore());
    const add = vi.spyOn(KnowledgeLexicalIndex.prototype, "add");
    const remove = vi.spyOn(KnowledgeLexicalIndex.prototype, "removePath");
    const read = vi.spyOn(KnowledgeSnapshot.prototype, "read");
    const hash = vi.spyOn(hashes, "hashKnowledgeBytes");
    const parse = vi.spyOn(documents, "documentFields");
    const frontmatter = vi.spyOn(vault, "parseFrontmatter");
    const links = vi.spyOn(vault, "parseWikiLinks");
    const strip = vi.spyOn(vault, "stripCode");
    const measure = async (query: string, expected: number) => {
      for (const spy of [add, remove, read, hash, parse, frontmatter, links, strip]) spy.mockClear();
      const before = { indexing: f.engine.index.indexing, incomplete: f.engine.index.searchIncomplete };
      const start = performance.now();
      const result = await f.search(query);
      const elapsed = performance.now() - start;
      const readBytes = read.mock.results.reduce(
        (sum, r) => sum + (r.type === "return" ? (r.value?.bytes.length ?? 0) : 0),
        0,
      );
      const hashedBytes = hash.mock.calls.reduce((sum, [bytes]) => sum + Buffer.byteLength(bytes), 0);
      const headers = new Set(frontmatter.mock.calls.map(([text]) => text).filter((text) => text.includes("铜湾")));
      const bodies = new Set(links.mock.calls.map(([text]) => text).filter((text) => text.includes("铜湾")));
      console.info("W09 engine", {
        before,
        index: result.index,
        incomplete: f.engine.index.searchIncomplete,
        elapsed,
        readBytes,
        hashedBytes,
        parsed: parse.mock.calls.length,
        frontmatter: frontmatter.mock.calls.length,
        links: links.mock.calls.length,
        strip: strip.mock.calls.length,
        indexed: add.mock.calls.length,
        removed: remove.mock.calls.length,
      });
      expect(headers.size).toBe(expected);
      expect(bodies.size).toBe(expected);
      if (!expected) expect(strip.mock.calls.some(([text]) => text.includes("铜湾"))).toBe(false);
      expect(readBytes).toBeGreaterThan(0);
      expect(hashedBytes).toBeGreaterThan(0);
      expect(add).toHaveBeenCalledTimes(expected);
      expect(parse).toHaveBeenCalledTimes(expected);
      expect(result.index.partial).toBe(false);
      expect(result.index.indexedSeq).toBe(result.index.commitSeq);
      return result;
    };
    try {
      expect(f.engine.index.hasContentIndex).toBe(true);
      expect(f.engine.index.searchIncomplete).toBe(false);
      const first = await f.save("铜湾北岸提供夜间接驳");
      await f.save("铜湾船班支持英文查询");
      const cold = await measure("铜湾", 2);
      expect(cold.hits).toHaveLength(2);
      const hot = await measure("夜間", 0);
      expect(hot.hits).toMatchObject([{ ref: first.ref }]);
      await f.call("knowledge.cite", { queryId: hot.queryId, refs: [first.ref] });
      await measure("英文", 0);
      const corrected = await f.call("memory.correct", {
        ref: first.ref,
        expectedRevision: hot.hits[0]!.revision,
        statement: "铜湾南岸改用渡轮",
        reason: "更正",
        resolution: "correct",
      });
      expect((await measure("渡轮", 1)).hits).toMatchObject([{ ref: corrected.ref }]);
      expect(remove).toHaveBeenCalledTimes(1);
      expect((await measure("北岸", 0)).hits).toEqual([]);
      await f.call("memory.propose", { type: "fact", scope, statement: "铜湾候选" });
      expect((await f.search("候选", { view: "memory", reviewOnly: true })).hits).toHaveLength(1);
      await f.search("北岸", { knownAt: hot.hits[0]!.time.recordedAt });
      await f.search("铜湾", { view: "raw" });
      await f.search("*", { view: "memory", sourcePath: "unrelated.md" });
      expect((await measure("铜湾", 0)).hits).toHaveLength(2);
      const latest = await f.call("knowledge.read", { ref: corrected.ref });
      await f.call("memory.forget", { mode: "apply", ref: latest.ref, expectedRevision: latest.revision });
      expect((await f.search("渡轮")).hits).toEqual([]);
      expect(await f.request("knowledge.read", { ref: latest.ref })).toMatchObject({ ok: false });
    } finally {
      vi.restoreAllMocks();
      await f.engine.shutdown();
    }
  },
  timeout,
);

test(
  "W09 describe, context and direct reads report the same scoped auto table lag even after a transient scan",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-progress-"));
    const f = await open(dir.path);
    try {
      const saved = await f.save("铜湾北岸接驳");
      const progress = async (ref: string, expectedSeq: number) => {
        const { index } = await f.call("knowledge.describe", { scope });
        const lag = index.commitSeq - expectedSeq;
        expect(index).toMatchObject({ indexedSeq: expectedSeq, partial: lag > 0 });
        const context = await f.call("knowledge.context.get", { scope });
        const read = await f.call("knowledge.read", { ref });
        expect(context.indexLag).toBe(lag);
        expect(read.indexLag).toBe(lag);
        return read;
      };
      const cold = await progress(saved.ref!, 0);
      const hot = await f.search("北岸");
      expect(hot.indexLag).toBe(0);
      await progress(saved.ref!, hot.index.commitSeq);
      const edit = await f.call("memory.correct", {
        ref: saved.ref,
        expectedRevision: cold.revision,
        statement: "铜湾南岸接驳",
        reason: "改站",
        resolution: "correct",
      });
      await progress(edit.ref!, hot.index.commitSeq);
      const size = vi.spyOn(KnowledgeLexicalIndex.prototype, "storageBytes", "get").mockReturnValue(33 * 1024 * 1024);
      const transient = await f.search("南岸");
      expect(transient).toMatchObject({
        hits: [{ ref: edit.ref }],
        index: { indexedSeq: 0, partial: true },
        indexLag: transient.index.commitSeq,
      });
      await progress(edit.ref!, 0);
      size.mockRestore();
      const fresh = await f.search("接驳");
      await progress(edit.ref!, fresh.index.commitSeq);
      for (const filter of [{}, { scopeId: scope.scopeId }, { projectId: scope.projectId }, scope]) {
        await f.search("miss", { view: "memory", scope: filter });
      }
      await progress(edit.ref!, 0);
    } finally {
      vi.restoreAllMocks();
      await f.engine.shutdown();
    }
  },
  timeout,
);

test(
  "W09 cached links still check the live target behind an alias before scoring",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-hot-link-"));
    const f = await open(dir.path);
    try {
      const saved = await f.save("独立的北岸时刻");
      const target = await f.call("knowledge.read", { ref: saved.ref });
      const referring = await f.save(`渡轮资料 [[${path.basename(target.path!)}|时刻表]]`);
      expect((await f.search("渡轮")).hits).toMatchObject([{ ref: referring.ref }]);
      const file = path.join(dir.path, target.path!);
      writeFileSync(file, readFileSync(file, "utf8").replaceAll("北岸", "南岸"));
      expect((await f.search("渡轮")).hits).toEqual([]);
      expect(await f.request("knowledge.read", { ref: referring.ref })).toMatchObject({ ok: false });
    } finally {
      await f.engine.shutdown();
    }
  },
  timeout,
);

test(
  "W09 byte replacement during a hot score, before file notification, invalidates the whole page",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-swap-"));
    const f = await open(dir.path);
    try {
      await f.save("铜湾北岸码头");
      await f.save("铜湾南岸码头");
      const before = await f.search("铜湾");
      expect(before.hits).toHaveLength(2);
      const offPage = before.hits[1]!;
      const file = path.join(dir.path, offPage.path!);
      const old = statSync(file);
      const bytes = readFileSync(file, "utf8").replaceAll("铜湾", "新湾");
      expect(Buffer.byteLength(bytes)).toBe(old.size);
      const original = KnowledgeLexicalIndex.prototype.search;
      const swap = vi.spyOn(KnowledgeLexicalIndex.prototype, "search").mockImplementationOnce(function (
        this: vault.KnowledgeLexicalIndex,
        query,
        limit,
      ) {
        const ranked = original.call(this, query, limit);
        writeFileSync(file, bytes);
        utimesSync(file, old.atime, old.mtime);
        return ranked;
      });
      const current = await f.search("铜湾", { limit: 1 });
      expect(swap).toHaveBeenCalled();
      expect(current.hits).toMatchObject([{ ref: before.hits[0]!.ref }]);
      expect(current.dropped).toBe(0);
      expect(current.nextCursor).toBeUndefined();
      expect(await f.request("knowledge.read", { ref: offPage.ref })).toMatchObject({ ok: false });
    } finally {
      vi.restoreAllMocks();
      await f.engine.shutdown();
    }
  },
  timeout,
);

test(
  "W09 expiry without a watcher event and failure on the next build cannot resurrect the previous revision",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-expire-"));
    const f = await open(dir.path);
    try {
      const until = new Date(Date.now() + 120_000);
      await f.save("铜湾午间限行", { validTo: until.toISOString() });
      await f.save("铜湾全天接驳");
      const first = await f.search("铜湾", { limit: 1 });
      expect(first.nextCursor).toBeTruthy();
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(until);
      expect((await f.search("限行")).hits).toEqual([]);
      expect(
        await f.request("knowledge.search", { scope, query: "铜湾", limit: 1, cursor: first.nextCursor }),
      ).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
      vi.useRealTimers();
      vi.spyOn(KnowledgeLexicalIndex.prototype, "add").mockImplementationOnce(() => {
        throw new Error("index failure");
      });
      const failed = await f.search("全天", { view: "memory" });
      expect(failed).toMatchObject({
        hits: [],
        index: { partial: true, indexedSeq: 0 },
        coverage: { state: "partial", reason: "index_lag" },
      });
      expect((await f.search("全天", { view: "memory" })).hits).toHaveLength(1);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
      await f.engine.shutdown();
    }
  },
  timeout,
);

test(
  "W09 close, switch vaults, reopen from a publication made after the last score",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-reopen-"));
    const a = path.join(dir.path, "a");
    const b = path.join(dir.path, "b");
    mkdirSync(a);
    mkdirSync(b);
    const close = vi.spyOn(KnowledgeLexicalIndex.prototype, "close");
    const search = vi.spyOn(KnowledgeLexicalIndex.prototype, "search");
    try {
      const first = await open(a);
      try {
        const saved = await first.save("铜湾北岸航道");
        const warm = await first.search("航道");
        await first.call("memory.correct", {
          ref: saved.ref,
          expectedRevision: warm.hits[0]!.revision,
          statement: "铜湾南岸渡口",
          reason: "发布后立即关闭",
          resolution: "correct",
        });
      } finally {
        await first.engine.shutdown();
      }
      expect(close.mock.contexts).toContain(search.mock.contexts[0]);
      const second = await open(b);
      try {
        await second.save("其他库的航道");
        expect((await second.search("铜湾")).hits).toEqual([]);
      } finally {
        await second.engine.shutdown();
      }
      const reopened = await open(a);
      try {
        expect((await reopened.search("北岸")).hits).toEqual([]);
        expect((await reopened.search("南岸")).hits).toMatchObject([{ snippet: "铜湾南岸渡口" }]);
        expect((await reopened.search("其他库")).hits).toEqual([]);
      } finally {
        await reopened.engine.shutdown();
      }
      expect(new Set(search.mock.contexts).size).toBe(3);
      for (const handle of search.mock.contexts) expect(close.mock.contexts).toContain(handle);
    } finally {
      vi.restoreAllMocks();
    }
  },
  timeout,
);

test(
  "W09 restricted scoring stays isolated and revocation before delivery blocks warm results, cursors and references",
  async () => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-revoke-"));
    const f = await open(dir.path);
    try {
      for (const capability of ["knowledge.search", "knowledge.read"])
        await f.invoke("gateway.update", { capability, exposed: true });
      const current = await f.call("knowledge.policy.read", {});
      const allowed = await f.call("knowledge.policy.update", {
        expectedRevision: current.revision,
        grants: [{ subject: web, scope, purposes: ["recall"] }],
      });
      const resources = { "knowledge.scopes": [scope.scopeId] };
      const preview = await f.invoke<{ revision: number; catalogRevision: string }>("gateway.policy.preview", {
        resources,
      });
      await f.invoke("gateway.policy.update", {
        resources,
        expectedRevision: preview.revision,
        catalogRevision: preview.catalogRevision,
      });
      await f.save("铜湾北岸航道");
      await f.save("铜湾南岸渡口");
      const input = { query: "铜湾", limit: 1 };
      const first = await f.call("knowledge.search", input, web);
      expect(first.nextCursor).toBeTruthy();
      await f.save("铜湾非公开航道", { scope: { projectId: "码头", scopeId: "scope-hidden" } });
      expect((await f.call("knowledge.search", { query: input.query })).hits).toHaveLength(3);
      const after = await f.call("knowledge.search", input, web);
      expect(after.hits.map(({ ref, relevance }) => ({ ref, relevance }))).toEqual(
        first.hits.map(({ ref, relevance }) => ({ ref, relevance })),
      );
      expect(after.dropped).toEqual(first.dropped);
      const original = KnowledgeRecall.prototype.search;
      const revoke = vi.spyOn(KnowledgeRecall.prototype, "search").mockImplementationOnce(async function (
        this: KnowledgeRecall,
        ctx,
        args,
      ) {
        const page = await original.call(this, ctx, args);
        await f.call("knowledge.policy.update", { expectedRevision: allowed.revision, grants: [] });
        return page;
      });
      expect(await f.request("knowledge.search", input, web)).toMatchObject({ ok: false });
      expect(revoke).toHaveBeenCalledOnce();
      expect((await f.call("knowledge.search", input, web)).hits).toEqual([]);
      expect(await f.request("knowledge.search", { ...input, cursor: after.nextCursor }, web)).toMatchObject({
        ok: false,
      });
      expect(await f.request("knowledge.read", { ref: after.hits[0]!.ref }, web)).toMatchObject({ ok: false });
    } finally {
      vi.restoreAllMocks();
      await f.engine.shutdown();
    }
  },
  timeout,
);
