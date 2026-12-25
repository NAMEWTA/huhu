import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { DEFAULT_SYNC_SCOPE, type SyncScopeSelection } from "../src/shared/sync-scope.js";
import { buildScopePreview, type SyncScopeSources } from "../src/engine/sync-scope-preview.js";
import { captureScopeMaterial, scopeSnapshotRef, sendScopeSnapshot } from "../src/engine/sync-scope-snapshot.js";
import { ScopeReceiveSession } from "../src/engine/sync-scope-receive-session.js";
import type { GitRunner } from "../src/engine/git.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
const book = "11111111-1111-4111-8111-111111111111";
const index = ".huhu/ledger/books.json";
const body = ".huhu/ledger/books/" + book + "/state.json";
const attachment = ".huhu/ledger/books/" + book + "/attachments/22222222-2222-4222-8222-222222222222";
const signal = () => new AbortController().signal;
function fixture() {
  const remote = mkdtempSync(path.join(tmpdir(), "huhu-scope-reader-"));
  dirs.push(remote);
  const empty = path.join(remote, "empty-config");
  writeFileSync(empty, "");
  execFileSync("git", ["-C", remote, "init", "--quiet", "--bare", "--template="], {
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: empty,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_COUNT: "0",
      GIT_CONFIG_PARAMETERS: undefined,
    },
  });
  const ref = scopeSnapshotRef("main");
  const invoke = vi.fn((git: GitRunner, args: readonly string[], active: AbortSignal) =>
    git.run([...args], { env: { GIT_ALLOW_PROTOCOL: "file" }, signal: active, privateNetwork: true }),
  );
  const context = { remote, ref, invoke, checkCurrent: () => {} };
  const ledgerBackup = vi.fn(
    async (_files: ReadonlyMap<string, Uint8Array>, _bookId: string, _attachments: boolean, _signal: AbortSignal) => ({
      fileName: "fixture.zip",
      base64: "dGVzdA==",
    }),
  );
  const sources: SyncScopeSources = {
    ledger: async (full) => ({
      revision: "a".repeat(64),
      paths: full ? [index, body, attachment] : [index, body],
      attachmentPaths: [attachment],
      projectedPaths: full ? [] : [body],
    }),
    captureLedger: async (_full, _rev, paths) =>
      new Map(
        paths.map((p) => [
          p,
          Buffer.from(p === body ? "body fixture" : p === attachment ? "attachment fixture" : "index fixture"),
        ]),
      ),
    mcp: async () => ({
      document: { format: 1, sources: [{ namespace: "fixture", transport: "stdio" }] },
      rejectedCount: 0,
    }),
    ledgerBackup,
  };
  const publish = async (selection: SyncScopeSelection, previous: string | null) => {
    const proposed = await buildScopePreview(
      selection,
      "r",
      null,
      { remote, branch: "main", status: "matched" },
      { push: [], skipped: [] },
      () => undefined,
      sources,
      signal(),
    );
    const material = await captureScopeMaterial(proposed, ref, sources, signal());
    return sendScopeSnapshot(material, remote, ref, previous, signal(), invoke, context.checkCurrent, () => {});
  };
  return { context, sources, ledgerBackup, publish, invoke };
}

test("显式远端接收只返回清单与MCP声明；只有选择已收到正文的账本才调用Ledger owner生成原生包，拒绝旧owner、过期快照与取消", async () => {
  const f = fixture();
  const selection = { ...DEFAULT_SYNC_SCOPE, includeLedgerRecords: true, includeMcpPortable: true };
  const first = await f.publish(selection, null);
  const session = new ScopeReceiveSession();
  const preview = await session.preview(f.context, "device-A", signal());
  expect(preview.commit).toBe(first.commit);
  expect(preview.portableSources).toEqual([{ namespace: "fixture", transport: "stdio" }]);
  expect(f.ledgerBackup).not.toHaveBeenCalled();
  expect(JSON.stringify(preview)).not.toContain("body fixture");
  const prior = f.invoke.mock.calls.length;
  await expect(session.book(f.context, "device-B", preview.id, book, f.sources, signal())).rejects.toThrow();
  expect(f.invoke.mock.calls).toHaveLength(prior);
  expect(await session.book(f.context, "device-A", preview.id, book, f.sources, signal())).toEqual({
    fileName: "fixture.zip",
    base64: "dGVzdA==",
  });
  expect(f.ledgerBackup).toHaveBeenCalledTimes(1);
  const [paths, receivedBook, withAttachments, active] = f.ledgerBackup.mock.calls[0]!;
  expect([...paths.keys()].sort()).toEqual([index, body].sort());
  expect(receivedBook).toBe(book);
  expect(withAttachments).toBe(false);
  expect(active).toBeInstanceOf(AbortSignal);
  session.cancel("device-A", preview.id);
  await expect(session.book(f.context, "device-A", preview.id, book, f.sources, signal())).rejects.toThrow();
  const previous = await session.preview(f.context, "device-A", signal());
  await f.publish(selection, first.commit);
  await expect(session.book(f.context, "device-A", previous.id, book, f.sources, signal())).rejects.toThrow();
  expect(f.ledgerBackup).toHaveBeenCalledTimes(1);
});

test("仅收到独立附件的正常清单明确无法恢复为账本，不调用owner写入或备份转换", async () => {
  const f = fixture();
  await f.publish({ ...DEFAULT_SYNC_SCOPE, includeLedgerAttachments: true }, null);
  const session = new ScopeReceiveSession();
  const preview = await session.preview(f.context, "device-A", signal());
  expect(preview.indexPresent).toBe(false);
  expect(preview.books).toEqual([{ id: book, hasBody: false, attachments: 1 }]);
  await expect(session.book(f.context, "device-A", preview.id, book, f.sources, signal())).rejects.toThrow();
  expect(f.ledgerBackup).not.toHaveBeenCalled();
});
