import { utimesSync } from "node:fs";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { OperationLog } from "@huhu/vault";
import { createKnowledgeRoot, knowledgeFixture } from "./fixtures/knowledge.js";
import { durableWait } from "./fixtures/durable-wait.js";
import { knowledgePackageSelection } from "../src/engine/knowledge/package.js";
import {
  KNOWLEDGE_DIR,
  PUBLICATION_PATH,
  KnowledgeWriter,
  type KnowledgeCommit,
} from "../src/engine/knowledge/publication.js";
import { hashKnowledgeBytes } from "../src/engine/knowledge/normalize-source.js";

// The recovery fixtures publish and replay real multi-file generations. Keep
// the directory owned by each test until its writer and receipt have settled.
const publicationOptions = { timeout: durableWait(5_000, 45_000) };

const doc = ".huhu/knowledge/wiki/wiki-1234567890abcdef12345678/memories/mem-example01.md";
const record = `${KNOWLEDGE_DIR}/records/memory/mem-example01.json`;
const interrupted = "simulated engine interruption";
function change(f: ReturnType<typeof knowledgeFixture>, key: string, text: string): KnowledgeCommit {
  const before = f.catalog.writer.snapshot();
  return {
    expectedCommitSeq: before.commitSeq,
    intentKey: key,
    fingerprint: hashKnowledgeBytes(text),
    writes: [
      { action: "write", path: doc, bytes: Buffer.from(text), expectedVersion: f.files.currentVersion(doc) },
      {
        action: "write",
        path: record,
        bytes: Buffer.from(JSON.stringify({ contentHash: hashKnowledgeBytes(text) })),
        expectedVersion: before.read(record)?.version ?? null,
      },
    ],
    work: [{ key, kind: "index", path: doc, status: "pending" }],
  };
}

test("a backup reader waits for the committed generation's portable proof", publicationOptions, async () => {
  using dir = createKnowledgeRoot();
  const f = knowledgeFixture(dir.path);
  const reader = new KnowledgeWriter(f.files, f.ops);
  let selection: Promise<ReturnType<typeof knowledgePackageSelection>> | undefined;
  await f.catalog.writer.commit(change(f, "backup", "accepted"), {
    afterCommitted: () => {
      expect(() => knowledgePackageSelection(f.files, reader, true)).toThrow(
        expect.objectContaining({ code: "VERSION_CONFLICT" }),
      );
      selection = reader.settled().then(() => knowledgePackageSelection(f.files, reader, true));
    },
  });
  expect((await selection)?.includeFile(`${KNOWLEDGE_DIR}/commits/1.json`)).toBe(true);
});

test.each(["prepare", "md", "governance", "pointer"] as const)(
  "recovers a prepared publication stopped after %s and retries the same intent once",
  publicationOptions,
  async (phase) => {
    using dir = createKnowledgeRoot();
    const f = knowledgeFixture(dir.path);
    const first = await f.catalog.writer.commit(change(f, "first", "accepted"));
    const correction = change(f, "correction", "next");
    const operations = f.ops as unknown as { rollbackReserved(): never };
    vi.spyOn(operations, "rollbackReserved").mockImplementationOnce(() => {
      throw new Error(interrupted);
    });
    const crash = () => {
      throw new Error(interrupted);
    };
    await expect(
      f.catalog.writer.commit(correction, {
        afterPrepare: () => {
          if (phase === "prepare") crash();
        },
        afterStep: (index) => {
          if ((phase === "md" && index === 0) || (phase === "governance" && index === 1)) crash();
        },
        afterPublish: (index) => {
          if (
            phase === "pointer" &&
            f.ops.list().some((o) => o.state === "prepared" && o.steps[index]?.path === PUBLICATION_PATH)
          ) {
            expect(() => f.catalog.writer.snapshot()).toThrow(/待恢复/);
            crash();
          }
        },
      }),
    ).rejects.toThrow(interrupted);
    expect(f.ops.list().some((o) => o.state === "prepared")).toBe(true);
    const reopened = knowledgeFixture(f.root);
    expect(reopened.ops.recover()).toMatchObject([{ state: "rolled_back" }]);
    const old = reopened.catalog.writer.snapshot();
    expect(old.commitSeq).toBe(first.commitSeq);
    expect(old.read(doc)?.bytes.toString()).toBe("accepted");
    expect(old.read(record)?.bytes.toString()).toContain(hashKnowledgeBytes("accepted"));
    const replay = await reopened.catalog.writer.commit(correction);
    expect(replay.commitSeq).toBe(first.commitSeq + 1);
    expect(await reopened.catalog.writer.commit(correction)).toEqual(replay);
    const published = reopened.catalog.writer.snapshot();
    expect(published.pendingWork()).toHaveLength(2);
    expect(published.read(record)?.bytes.toString()).toContain(hashKnowledgeBytes(published.read(doc)!.bytes));
  },
);

test(
  "preserves committed receipts and outbox after OperationLog retention and index rebuilding",
  publicationOptions,
  async () => {
    using dir = createKnowledgeRoot();
    const f = knowledgeFixture(dir.path);
    const request = change(f, "receipt", "durable");
    await expect(
      f.catalog.writer.commit(request, {
        afterCommitted: () => {
          throw new Error(interrupted);
        },
      }),
    ).rejects.toThrow(interrupted);
    const opened = knowledgeFixture(f.root);
    const recent = opened.ops.list()[0]!;
    expect(recent).toMatchObject({ state: "committed", retainCommitProof: true });
    const opsDir = path.join(f.stateDir, "operations");
    const oldTime = new Date(Date.now() - 40 * 24 * 3_600_000);
    const opFile = path.join(opsDir, `${recent.opId}.json`);
    utimesSync(opFile, oldTime, oldTime);
    new OperationLog(f.files, opsDir).recover();
    expect(opened.ops.load(recent.opId)).toMatchObject({ state: "committed" });
    await opened.catalog.writer.recoverReceipt();
    utimesSync(opFile, oldTime, oldTime);
    opened.ops.recover();
    expect(opened.ops.load(recent.opId)).toBeNull();
    expect((await opened.catalog.writer.commit(request)).opId).toBe(recent.opId);
    await expect(
      opened.catalog.writer.commit({ ...request, fingerprint: hashKnowledgeBytes("different") }),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_MISMATCH" });
    opened.index.clearSearch();
    const index = await opened.catalog.writer.rebuildProjection(async (view) => {
      await opened.index.build();
      return { pending: view.pendingWork(), content: view.read(doc)?.bytes.toString() };
    });
    expect(index).toMatchObject({ indexedSeq: 1, value: { pending: [{ key: "receipt" }], content: "durable" } });
  },
);

test(
  "enforces revision CAS, rejects read-only writes, and aborts a fenced attempt before publication",
  publicationOptions,
  async () => {
    using dir = createKnowledgeRoot();
    const f = knowledgeFixture(dir.path);
    const initial = await f.catalog.writer.commit(change(f, "initial", "first"));
    const initialView = f.catalog.writer.snapshot();
    const original = initialView.read(doc)!.bytes.toString();
    const first = change(f, "first-writer", "updated");
    const second = change(f, "second-writer", "old contender");
    const competing = knowledgeFixture(f.root);
    const results = await Promise.allSettled([f.catalog.writer.commit(first), competing.catalog.writer.commit(second)]);
    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect(results.find((item) => item.status === "rejected")).toMatchObject({ reason: { code: "VERSION_CONFLICT" } });
    expect(initialView.read(record)?.bytes.toString()).toContain(hashKnowledgeBytes("first"));
    expect(() => initialView.read(doc)).toThrow(/修订不符/);
    const denied = change(f, "late", "late");
    let revoked = false;
    const current = f.catalog.writer.snapshot();
    const fence = () => {
      if (revoked) throw new Error("fence revoked");
    };
    await expect(
      f.catalog.writer.commit(
        { ...denied, fence },
        {
          afterStep: (i) => {
            if (i === 0) revoked = true;
          },
        },
      ),
    ).rejects.toMatchObject({ details: { state: "rolled_back" } });
    expect(f.catalog.writer.snapshot().commitSeq).toBe(current.commitSeq);
    await expect(knowledgeFixture(f.root, true).catalog.writer.commit(denied)).rejects.toMatchObject({
      code: "READ_ONLY_VAULT",
    });
    const rollback = await f.catalog.writer.commit(change(f, "restore", original));
    expect(rollback.commitSeq).toBeGreaterThan(initial.commitSeq + 1);
    await expect(f.catalog.writer.commit({ ...denied, intentKey: "old-attempt" })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
  },
);

test(
  "reconciles missed changes and retained work after re-open without admitting unexpected bytes",
  publicationOptions,
  async () => {
    using dir = createKnowledgeRoot();
    const f = knowledgeFixture(dir.path);
    f.put("ordinary.md", "first");
    const source = await f.catalog.observeFile("ordinary.md");
    f.put("ordinary.md", "---\npartial: [");
    const reopened = knowledgeFixture(f.root);
    await reopened.catalog.reconcile();
    const current = reopened.catalog.writer.snapshot();
    expect(current.pendingWork()).toMatchObject([
      { kind: "index", path: "ordinary.md" },
      { kind: "reconcile", path: "ordinary.md" },
    ]);
    await expect(reopened.catalog.readRevision(source.sourceId, source.sourceRevision)).rejects.toMatchObject({
      details: { reason: "REVISION_UNAVAILABLE" },
    });
    await reopened.catalog.reconcile(["ordinary.md"]);
    expect(reopened.catalog.writer.snapshot().commitSeq).toBe(current.commitSeq);
    f.put("ordinary.md", "first");
    expect(await reopened.catalog.readRevision(source.sourceId, source.sourceRevision)).toBe("first");
  },
);

test(
  "a competing external edit cancels observation without rolling back the user's bytes",
  publicationOptions,
  async () => {
    using dir = createKnowledgeRoot();
    const f = knowledgeFixture(dir.path);
    await f.catalog.writer.commit(change(f, "original", "before"));
    f.put(doc, "draft1");
    const view = f.catalog.writer.snapshot();
    const contentHash = hashKnowledgeBytes("draft1");
    await expect(
      f.catalog.writer.commit(
        {
          expectedCommitSeq: view.commitSeq,
          intentKey: "observe",
          fingerprint: contentHash,
          observed: [{ path: doc, contentHash }],
          writes: [
            {
              action: "write",
              path: record,
              expectedVersion: view.read(record)!.version,
              bytes: Buffer.from(JSON.stringify({ contentHash })),
            },
          ],
        },
        {
          afterStep: (index) => {
            if (index === 0) f.put(doc, "draft2");
          },
        },
      ),
    ).rejects.toMatchObject({ details: { state: "rolled_back" } });
    expect(f.catalog.writer.snapshot().commitSeq).toBe(view.commitSeq);
    expect(f.files.read(doc)?.bytes.toString()).toBe("draft2");
    expect(() => view.read(doc)).toThrow();
  },
);
