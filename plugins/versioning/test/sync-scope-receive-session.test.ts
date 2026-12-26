import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { HuhuError } from "@huhu/contracts";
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
function fixedScopeErrorCode(failure: unknown) {
  const allowedCodes = new Set([
    "INVALID_INPUT",
    "VERSION_CONFLICT",
    "INTERNAL",
    "NOT_FOUND",
    "GIT_OFFLINE",
    "GIT_AUTH_FAILED",
    "GIT_NOT_REPOSITORY",
    "PERMISSION_DENIED",
    "READ_ONLY_VAULT",
    "CAPABILITY_NOT_FOUND",
    "CAPABILITY_NOT_EXPOSED",
    "EBUSY",
    "EPERM",
    "EACCES",
    "ENOENT",
    "ENOSPC",
    "ENOTEMPTY",
    "ETIMEDOUT",
  ]);
  const candidateCode = failure instanceof Error ? (failure as NodeJS.ErrnoException).code : undefined;
  return candidateCode && allowedCodes.has(candidateCode)
    ? candidateCode
    : failure instanceof Error && failure.name === "AssertionError"
      ? "ASSERTION"
      : failure instanceof Error && failure.name === "ZodError"
        ? "SCHEMA"
        : "OTHER";
}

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
  let lastTransport = "none";
  let lastTransportCode = "NONE";
  const invoke = vi.fn(async (git: GitRunner, args: readonly string[], active: AbortSignal) => {
    const kind =
      args[0] === "ls-remote" ? "list" : args[0] === "fetch" ? "fetch" : args[0] === "push" ? "push" : "other";
    try {
      const result = await git.run([...args], {
        env: { GIT_ALLOW_PROTOCOL: "file" },
        signal: active,
        privateNetwork: true,
      });
      lastTransport = kind + "-ok";
      lastTransportCode = "NONE";
      return result;
    } catch (failure) {
      // The production sender correctly masks uncertain transport details.
      // Observe only this original synthetic invocation's kind and fixed code.
      lastTransport = kind + "-error";
      lastTransportCode = fixedScopeErrorCode(failure);
      throw failure;
    }
  });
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
  let observedExpected: string | null | undefined;
  let observedCandidate: string | null = null;
  let observedReceipt = "not-started";
  const publish = async (selection: SyncScopeSelection, previous: string | null) => {
    observedExpected = previous;
    observedCandidate = null;
    observedReceipt = "not-confirmed";
    lastTransport = "none";
    lastTransportCode = "NONE";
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
    const receipt = await sendScopeSnapshot(
      material,
      remote,
      ref,
      previous,
      signal(),
      invoke,
      context.checkCurrent,
      (commit) => {
        observedCandidate = commit;
      },
    );
    if (receipt.confirmed && receipt.commit === observedCandidate) observedReceipt = "confirmed";
    return receipt;
  };
  const observeTip = () => {
    const expected = observedExpected === undefined ? "unknown" : observedExpected === null ? "initial" : "previous";
    let tip = "unavailable";
    try {
      const actual = execFileSync("git", ["-C", remote, "for-each-ref", "--format=%(objectname)", ref], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 1500,
        maxBuffer: 4096,
        env: {
          ...process.env,
          GIT_CONFIG_GLOBAL: empty,
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_CONFIG_COUNT: "0",
          GIT_CONFIG_PARAMETERS: undefined,
          GIT_ALLOW_PROTOCOL: "file",
          GIT_OPTIONAL_LOCKS: "0",
        },
      }).trim();
      if (!actual) tip = "absent";
      else if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(actual)) tip = "invalid";
      else if (actual === observedCandidate) tip = "candidate";
      else if (actual === observedExpected) tip = "prior";
      else if (!observedCandidate) tip = "present-unbound";
      else tip = "different";
    } catch {
      // An unavailable local observation cannot prove remote state.
    }
    return [
      expected,
      observedCandidate ? "proposed" : "not-proposed",
      tip,
      observedReceipt,
      lastTransport,
      lastTransportCode,
    ];
  };
  return { context, sources, ledgerBackup, publish, invoke, observeTip };
}

test("显式远端接收只返回清单与MCP声明；只有选择已收到正文的账本才调用Ledger owner生成原生包，拒绝旧owner、过期快照与取消", async () => {
  let f: ReturnType<typeof fixture> | undefined;
  let phase = "fixture";
  try {
    f = fixture();
    const selection = { ...DEFAULT_SYNC_SCOPE, includeLedgerRecords: true, includeMcpPortable: true };
    phase = "first-publish";
    const first = await f.publish(selection, null);
    const session = new ScopeReceiveSession();
    phase = "first-preview";
    const preview = await session.preview(f.context, "device-A", signal());
    expect(preview.commit).toBe(first.commit);
    expect(preview.portableSources).toEqual([{ namespace: "fixture", transport: "stdio" }]);
    expect(f.ledgerBackup).not.toHaveBeenCalled();
    expect(JSON.stringify(preview)).not.toContain("body fixture");
    phase = "first-book";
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
    phase = "cancel";
    session.cancel("device-A", preview.id);
    await expect(session.book(f.context, "device-A", preview.id, book, f.sources, signal())).rejects.toThrow();
    phase = "second-preview";
    const previous = await session.preview(f.context, "device-A", signal());
    phase = "second-publish";
    await f.publish(selection, first.commit);
    phase = "final-observation";
    await expect(session.book(f.context, "device-A", previous.id, book, f.sources, signal())).rejects.toThrow();
    expect(f.ledgerBackup).toHaveBeenCalledTimes(1);
  } catch (failure) {
    // Preserve every original assertion. Only classify this ordinary case's
    // observed stage, fixed error code and already-owned local bare-ref state.
    const code = fixedScopeErrorCode(failure);
    const outcome = failure instanceof HuhuError && failure.details?.outcome === "unknown" ? "unknown" : "unclassified";
    throw new Error(
      "A22_SCOPE_RECEIVE_SESSION_DIAGNOSTIC " +
        [
          phase,
          code,
          outcome,
          ...(f?.observeTip() ?? ["unknown", "not-proposed", "unavailable", "not-started", "none", "NONE"]),
        ].join(" "),
      { cause: failure },
    );
  }
}, 60_000);

test("仅收到独立附件的正常清单明确无法恢复为账本，不调用owner写入或备份转换", async () => {
  const f = fixture();
  await f.publish({ ...DEFAULT_SYNC_SCOPE, includeLedgerAttachments: true }, null);
  const session = new ScopeReceiveSession();
  const preview = await session.preview(f.context, "device-A", signal());
  expect(preview.indexPresent).toBe(false);
  expect(preview.books).toEqual([{ id: book, hasBody: false, attachments: 1 }]);
  await expect(session.book(f.context, "device-A", preview.id, book, f.sources, signal())).rejects.toThrow();
  expect(f.ledgerBackup).not.toHaveBeenCalled();
}, 60_000);
