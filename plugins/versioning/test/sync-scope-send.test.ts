import { execFileSync } from "node:child_process";
import type { CapabilityContext } from "@huhu/kernel";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { GitRunner } from "../src/engine/git.js";
import { VaultSync } from "../src/engine/sync.js";
import { ScopeSendJournal } from "../src/engine/sync-scope-journal.js";
import { withPrivateScopeRepository } from "../src/engine/sync-scope-snapshot.js";
import { ScopeRestorePointerJournal } from "../src/engine/sync-scope-restore-journal.js";
import { DEFAULT_SYNC_SCOPE, MCP_PORTABLE_SYNC_PATH } from "../src/shared/sync-scope.js";
import { SCOPE_MANIFEST_PATH } from "../src/shared/sync-scope-confirmation.js";

const dirs: string[] = [];
// Fail only the final removal of the private projection, after Git has already
// accepted the push. All subprocesses, remote reads and journal writes are real.
const removal = vi.hoisted(() => ({ fault: undefined as ((directory: string) => void) | undefined }));
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  const before = (file: unknown) => {
    if (typeof file === "string" && /^huhu-explicit-scope-[a-zA-Z0-9]{6}$/.test(path.basename(file)))
      removal.fault?.(file);
  };
  return {
    ...fs,
    rmSync(...args: Parameters<typeof fs.rmSync>) {
      before(args[0]);
      fs.rmSync(...args);
    },
    rmdirSync(...args: Parameters<typeof fs.rmdirSync>) {
      before(args[0]);
      fs.rmdirSync(...args);
    },
  };
});
afterEach(() => {
  removal.fault = undefined;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  vi.unstubAllEnvs();
});
vi.setConfig({ testTimeout: 60_000 });
const book = "11111111-1111-4111-8111-111111111111";
const index = ".huhu/ledger/books.json";
const body = ".huhu/ledger/books/" + book + "/state.json";
const owner = "desktop-fixture";
const selection = { ...DEFAULT_SYNC_SCOPE, includeLedgerRecords: true, includeMcpPortable: true };
const permit = () => {};
function fixture() {
  const outer = mkdtempSync(path.join(tmpdir(), "huhu-scope-engine-"));
  dirs.push(outer);
  const root = path.join(outer, "vault");
  const peer = path.join(outer, "peer.git");
  mkdirSync(root);
  mkdirSync(peer);
  const empty = path.join(outer, "empty-config");
  writeFileSync(empty, "");
  vi.stubEnv("GIT_CONFIG_GLOBAL", empty);
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
  vi.stubEnv("GIT_CONFIG_COUNT", "0");
  vi.stubEnv("GIT_CONFIG_PARAMETERS", undefined);
  vi.stubEnv("GIT_ALLOW_PROTOCOL", "file");
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        GIT_OPTIONAL_LOCKS: "0",
        GIT_ALLOW_PROTOCOL: "file",
        GIT_AUTHOR_NAME: "Fixture",
        GIT_AUTHOR_EMAIL: "fixture@example.invalid",
        GIT_COMMITTER_NAME: "Fixture",
        GIT_COMMITTER_EMAIL: "fixture@example.invalid",
      },
    }).trimEnd();
  const put = (file: string, text: string) => {
    const p = path.join(root, file);
    mkdirSync(path.dirname(p), { recursive: true });
    writeFileSync(p, text);
  };
  git(peer, "init", "--quiet", "--bare", "--template=");
  git(root, "init", "--quiet", "--initial-branch=main", "--template=");
  put("ordinary.md", "original ordinary");
  git(root, "add", "ordinary.md");
  git(root, "-c", "commit.gpgSign=false", "commit", "-qm", "base");
  git(root, "remote", "add", "origin", peer);
  git(root, "push", "--quiet", "origin", "HEAD:refs/heads/main");
  put(index, "local ledger index draft");
  put(body, "raw original local ledger fixture");
  put(".huhu/mcp/sources.json", "local-only source config marker");
  let captured = 0;
  const sources = {
    ledger: async (_includeAttachments: boolean, _signal: AbortSignal) => ({
      revision: "a".repeat(64),
      paths: [index, body],
      attachmentPaths: [],
      projectedPaths: [body],
    }),
    captureLedger: async (_full: boolean, expected: string, paths: readonly string[]) => {
      captured++;
      if (expected !== "a".repeat(64)) return null;
      return new Map(
        paths.map((p) => [
          p,
          Buffer.from(p === index ? "valid index projection fixture" : "detached body projection fixture"),
        ]),
      );
    },
    mcp: async () => ({
      document: { format: 1, sources: [{ namespace: "fixture", transport: "stdio" }] },
      rejectedCount: 0,
    }),
    settleLedgerRestore: vi.fn(
      async (
        _context: CapabilityContext,
        _previewId: string,
        _decision: "confirmed" | "abandon",
      ): Promise<"confirmed" | "cancelled" | null> => null,
    ),
    ledgerBackup: vi.fn(async (_files: ReadonlyMap<string, Uint8Array>, _book: string, _attachments: boolean) => ({
      fileName: "fixture.zip",
      base64: "dGVzdA==",
    })),
  };
  const journalPath = path.join(outer, "runtime", "scope-receipts.ndjson");
  const open = () =>
    new VaultSync(
      root,
      undefined,
      {},
      undefined,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      sources,
      new ScopeSendJournal(journalPath),
      new ScopeRestorePointerJournal(path.join(outer, "runtime", "restore-pointer.ndjson")),
    );
  const sync = open();
  sync.update({ remote: peer, branch: "main", mode: "off" });
  const fingerprint = () => [
    git(root, "rev-parse", "HEAD"),
    ...[
      ".git/index",
      ".git/config",
      ".huhu/sync/config.json",
      "ordinary.md",
      index,
      body,
      ".huhu/mcp/sources.json",
    ].map((file) => readFileSync(path.join(root, file)).toString("base64")),
  ];
  return {
    root,
    peer,
    git,
    put,
    sync,
    open,
    sources,
    fingerprint,
    captured: () => captured,
    main: git(peer, "rev-parse", "refs/heads/main"),
  };
}

test("实际VaultSync正常入口：预览/核对远端均不发送或读取可发送字节，确认后仅写专用ref和本机最小回执", async () => {
  const f = fixture(),
    before = f.fingerprint();
  const draft = await f.sync.previewScope(selection);
  const confirmation = await f.sync.prepareScopeSend(draft, undefined, permit, owner);
  expect(confirmation.remote).toBe(f.peer);
  expect(confirmation.ref).toMatch(/^refs\/huhu\/explicit-scope-v1\/[a-f0-9]{64}$/u);
  expect(confirmation.previous).toBeNull();
  expect(confirmation.planned.map(({ path }) => path)).toEqual([index, body, MCP_PORTABLE_SYNC_PATH]);
  expect(confirmation.manifestPath).toBe(SCOPE_MANIFEST_PATH);
  expect(f.captured()).toBe(0);
  expect(f.git(f.peer, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
  expect(f.sync.scopeReceipt(owner)).toBeNull();
  expect(f.fingerprint()).toEqual(before);

  const receipt = await f.sync.sendApprovedScope(confirmation.id, undefined, permit, owner);
  expect(receipt).toMatchObject({ id: confirmation.id, ref: confirmation.ref, phase: "confirmed" });
  expect(f.captured()).toBe(1);
  expect(f.git(f.peer, "rev-parse", confirmation.ref)).toBe(receipt.candidate);
  expect(f.git(f.peer, "ls-tree", "-r", "--name-only", confirmation.ref).split("\n").sort()).toEqual(
    [index, body, SCOPE_MANIFEST_PATH, MCP_PORTABLE_SYNC_PATH].sort(),
  );
  expect(f.git(f.peer, "show", confirmation.ref + ":" + body)).toBe("detached body projection fixture");
  expect(f.git(f.peer, "rev-parse", "refs/heads/main")).toBe(f.main);
  expect(f.fingerprint()).toEqual(before);
  f.sync.dispose();
  const reopened = f.open();
  expect(reopened.scopeReceipt(owner)).toEqual(receipt);
  expect(reopened.scopeReceipt("desktop-other")).toBeNull();
  await expect(reopened.sendApprovedScope(confirmation.id, undefined, permit, owner)).rejects.toThrow();
  expect(f.git(f.peer, "rev-parse", confirmation.ref)).toBe(receipt.candidate);
  reopened.dispose();
});

test.each(["同一提交换分支", "更新暂存区"])(
  "核对远端前围绕真实资料读取各观察一次仓库，拒绝读取中%s",
  async (change) => {
    const f = fixture();
    const draft = await f.sync.previewScope(selection);
    const observed = vi.spyOn(GitRunner.prototype, "run");
    const observations = () => observed.mock.calls.filter(([args]) => args.includes("--show-toplevel")).length;
    const atRead: number[] = [];
    const original = f.sources.ledger;
    const ledger = vi.spyOn(f.sources, "ledger").mockImplementationOnce(async (...args) => {
      atRead.push(observations());
      if (change === "同一提交换分支") {
        f.git(f.root, "branch", "another", "HEAD");
        f.git(f.root, "symbolic-ref", "HEAD", "refs/heads/another");
      } else {
        f.put("ordinary.md", "new staged content");
        f.git(f.root, "add", "ordinary.md");
      }
      return original(...args);
    });
    try {
      await expect(f.sync.prepareScopeSend(draft, undefined, permit, owner)).rejects.toMatchObject({
        code: "VERSION_CONFLICT",
      });
      expect(f.git(f.root, "rev-parse", "HEAD")).toBe(f.main);
      expect(f.captured()).toBe(0);
      expect(f.sync.scopeReceipt(owner)).toBeNull();
      expect(observed.mock.calls.some(([args]) => ["ls-remote", "fetch", "push"].includes(args[0] ?? ""))).toBe(false);
      expect(atRead).toEqual([1]);
      expect(observations()).toBe(2);
    } finally {
      ledger.mockRestore();
      observed.mockRestore();
      f.sync.dispose();
    }
  },
);

test("普通取消、暂存区更新与权限撤回均使旧确认不能发送，不回退到普通主分支", async () => {
  const f = fixture(),
    before = f.fingerprint();
  const first = await f.sync.prepareScopeSend(await f.sync.previewScope(selection), undefined, permit, owner);
  await f.sync.cancelScopeSend(first.id, owner);
  await expect(f.sync.sendApprovedScope(first.id, undefined, permit, owner)).rejects.toThrow();
  expect(f.fingerprint()).toEqual(before);
  const next = await f.sync.prepareScopeSend(await f.sync.previewScope(selection), undefined, permit, owner);
  f.put("ordinary.md", "user's next staged version");
  f.git(f.root, "add", "ordinary.md");
  const staged = f.fingerprint();
  await expect(f.sync.sendApprovedScope(next.id, undefined, permit, owner)).rejects.toThrow();
  expect(f.fingerprint()).toEqual(staged);
  const last = await f.sync.prepareScopeSend(await f.sync.previewScope(selection), undefined, permit, owner);
  let authorized = true;
  const original = f.sources.captureLedger;
  const during = vi.spyOn(f.sources, "captureLedger").mockImplementationOnce(async (...args) => {
    const data = await original(...args);
    authorized = false;
    return data;
  });
  const check = () => {
    if (!authorized) throw new Error("fixture scope revoked");
  };
  await expect(f.sync.sendApprovedScope(last.id, undefined, check, owner)).rejects.toThrow();
  expect(during).toHaveBeenCalledOnce();
  expect(f.fingerprint()).toEqual(staged);
  expect(f.git(f.peer, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
  expect(f.git(f.peer, "rev-parse", "refs/heads/main")).toBe(f.main);
  expect(f.sync.scopeReceipt(owner)).toBeNull();
  f.sync.dispose();
});

test.each(["短暂占用", "持续拒绝", "退避时失权"] as const)(
  "专用快照发送后清理%s，只写一次并按同一候选回读",
  async (fault) => {
    const f = fixture();
    const before = f.fingerprint();
    const confirmation = await f.sync.prepareScopeSend(await f.sync.previewScope(selection), undefined, permit, owner);
    const runner = vi.spyOn(GitRunner.prototype, "run");
    let attempts = 0;
    let directory = "";
    const check = () => {
      if (attempts && fault === "退避时失权") throw new Error("fixture scope revoked");
    };
    removal.fault = (file) => {
      directory ||= file;
      if (file !== directory) throw new Error("不应创建另一个发送仓库");
      if (++attempts === 1 || fault === "持续拒绝")
        throw Object.assign(new Error("fixture: private Git directory in use"), { code: "EPERM" });
    };
    try {
      const receipt = await f.sync.sendApprovedScope(confirmation.id, undefined, check, owner);
      removal.fault = undefined;
      expect(receipt).toMatchObject({
        id: confirmation.id,
        ref: confirmation.ref,
        phase: fault === "短暂占用" ? "confirmed" : "unknown",
      });
      expect(attempts).toBeGreaterThan(1);
      expect(existsSync(directory)).toBe(fault === "持续拒绝");
      expect(f.git(f.peer, "rev-parse", confirmation.ref)).toBe(receipt.candidate);
      expect(f.sync.scopeReceipt(owner)).toEqual(receipt);
      await expect(f.sync.sendApprovedScope(confirmation.id, undefined, permit, owner)).rejects.toThrow();
      expect(await f.sync.readBackScopeSend(undefined, permit, owner)).toEqual({ ...receipt, phase: "confirmed" });
      expect(runner.mock.calls.filter(([args]) => args.includes("push"))).toHaveLength(1);
      expect(f.captured()).toBe(1);
      expect(f.fingerprint()).toEqual(before);
    } finally {
      runner.mockRestore();
      if (directory && existsSync(directory)) dirs.push(directory);
      f.sync.dispose();
    }
  },
);

test.each(["清理前", "清理退避中"])("专用快照%s替换临时根，清理不删除替身", async (when) => {
  let replacement = "";
  await expect(
    withPrivateScopeRepository(new AbortController().signal, async (git) => {
      const root = path.normalize((await git.run(["rev-parse", "--absolute-git-dir"])).stdout.trimEnd());
      if (!/^huhu-explicit-scope-[a-zA-Z0-9]{6}$/.test(path.basename(root))) throw new Error("临时目录不符");
      const replace = () => {
        const saved = root + "-saved";
        renameSync(root, saved);
        dirs.push(saved);
        mkdirSync(root);
        dirs.push(root);
        replacement = path.join(root, "config");
        writeFileSync(replacement, "replacement");
      };
      if (when === "清理前") replace();
      else
        removal.fault = () => {
          removal.fault = undefined;
          replace();
          throw Object.assign(new Error("fixture: directory busy"), { code: "EBUSY" });
        };
    }),
  ).rejects.toThrow();
  expect(readFileSync(replacement, "utf8")).toBe("replacement");
});

test("实际目标服务拒绝专用ref时不退到heads、不自动重发；本机unknown经再次打开只能核对原意图", async () => {
  const f = fixture(),
    before = f.fingerprint();
  f.git(f.peer, "config", "receive.hideRefs", "refs/huhu");
  const confirmation = await f.sync.prepareScopeSend(await f.sync.previewScope(selection), undefined, permit, owner);
  const receipt = await f.sync.sendApprovedScope(confirmation.id, undefined, permit, owner);
  expect(receipt).toMatchObject({ phase: "unknown", ref: confirmation.ref, id: confirmation.id });
  expect(f.git(f.peer, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
  expect(f.git(f.peer, "for-each-ref", "--format=%(refname)", "refs/heads")).toBe("refs/heads/main");
  expect(f.git(f.peer, "rev-parse", "refs/heads/main")).toBe(f.main);
  expect(f.fingerprint()).toEqual(before);
  f.sync.dispose();
  const reopened = f.open();
  expect(reopened.scopeReceipt(owner)).toEqual(receipt);
  expect(await reopened.readBackScopeSend(undefined, permit, owner)).toEqual(receipt);
  await expect(reopened.sendApprovedScope(confirmation.id, undefined, permit, owner)).rejects.toThrow();
  await expect(
    reopened.prepareScopeSend(await reopened.previewScope(selection), undefined, permit, owner),
  ).rejects.toThrow();
  expect(f.git(f.peer, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
  reopened.dispose();
});

test("实际VaultSync显式接收入口复用当前绑定目标，只抽选中账本生成原生包，不改变普通仓或调用未选owner", async () => {
  const f = fixture(),
    before = f.fingerprint();
  const confirmation = await f.sync.prepareScopeSend(await f.sync.previewScope(selection), undefined, permit, owner);
  const sent = await f.sync.sendApprovedScope(confirmation.id, undefined, permit, owner);
  const reader = await f.sync.previewScopeReceive(undefined, permit, owner);
  expect(reader).toMatchObject({
    commit: sent.candidate,
    ref: confirmation.ref,
    remote: f.peer,
    indexPresent: true,
    books: [{ id: book, hasBody: true, attachments: 0 }],
    portableSources: [{ namespace: "fixture", transport: "stdio" }],
  });
  expect(f.sources.ledgerBackup).not.toHaveBeenCalled();
  expect(JSON.stringify(reader)).not.toContain("detached body projection fixture");
  const rejectBeforeGit = async (subject: string) => {
    const observed = vi.spyOn(GitRunner.prototype, "run");
    try {
      const denied = new Error("访问已撤销");
      await expect(
        f.sync.prepareScopeReceiveBook(
          reader.id,
          book,
          undefined,
          () => {
            throw denied;
          },
          subject,
        ),
      ).rejects.toBe(denied);
      await expect(f.sync.prepareScopeReceiveBook(reader.id, book, undefined, permit, subject)).rejects.toThrow(
        "显式读取预览已失效",
      );
      expect(observed).not.toHaveBeenCalled();
    } finally {
      observed.mockRestore();
    }
  };
  await rejectBeforeGit("other-device");
  expect(await f.sync.prepareScopeReceiveBook(reader.id, book, undefined, permit, owner)).toEqual({
    fileName: "fixture.zip",
    base64: "dGVzdA==",
  });
  const [files, chosen, attachments] = f.sources.ledgerBackup.mock.calls[0]!;
  expect([...files.keys()].sort()).toEqual([index, body].sort());
  expect(files.get(body)).toEqual(Buffer.from("detached body projection fixture"));
  expect(chosen).toBe(book);
  expect(attachments).toBe(false);
  await f.sync.cancelScopeReceive(reader.id, owner);
  await rejectBeforeGit(owner);
  expect(f.fingerprint()).toEqual(before);
  expect(f.git(f.peer, "rev-parse", "refs/heads/main")).toBe(f.main);
  const prior = await f.sync.previewScopeReceive(undefined, permit, owner);
  const another = await f.sync.prepareScopeSend(await f.sync.previewScope(selection), undefined, permit, owner);
  await f.sync.sendApprovedScope(another.id, undefined, permit, owner);
  await expect(f.sync.prepareScopeReceiveBook(prior.id, book, undefined, permit, owner)).rejects.toThrow();
  expect(f.sources.ledgerBackup).toHaveBeenCalledTimes(1);
  expect(f.fingerprint()).toEqual(before);
  f.sync.dispose();
});

test("确认Ledger新账本恢复前持久于本机同一源tip指针，重开未核对原owner回执时不能准备另一次恢复", async () => {
  const f = fixture(),
    before = f.fingerprint();
  const send = await f.sync.prepareScopeSend(await f.sync.previewScope(selection), undefined, permit, owner);
  const receipt = await f.sync.sendApprovedScope(send.id, undefined, permit, owner);
  const received = await f.sync.previewScopeReceive(undefined, permit, owner);
  const previewId = "33333333-3333-4333-8333-333333333333";
  await expect(f.sync.trackScopeRestore(received.id, book, previewId, undefined, permit, owner)).rejects.toThrow();
  await f.sync.prepareScopeReceiveBook(received.id, book, undefined, permit, owner);
  const pointer = await f.sync.trackScopeRestore(received.id, book, previewId, undefined, permit, owner);
  expect(pointer).toEqual({ previewId, remote: f.peer, ref: send.ref, commit: receipt.candidate, sourceBookId: book });
  f.sync.dispose();
  const reopened = f.open();
  expect(await reopened.readScopeRestorePointer(owner, permit)).toEqual(pointer);
  expect(await reopened.readScopeRestorePointer("other-device", permit)).toBeNull();
  const next = await reopened.previewScopeReceive(undefined, permit, owner);
  await expect(reopened.prepareScopeReceiveBook(next.id, book, undefined, permit, owner)).rejects.toThrow();
  const actualContext = {
    caller: "desktop",
    subject: "desktop",
    signal: new AbortController().signal,
    requestId: "fixture",
  };
  await expect(
    reopened.clearScopeRestorePointer("other-device", previewId, "confirmed", actualContext, permit),
  ).rejects.toThrow();
  expect(f.sources.settleLedgerRestore).not.toHaveBeenCalled();
  await expect(
    reopened.clearScopeRestorePointer(owner, previewId, "confirmed", actualContext, permit),
  ).rejects.toThrow();
  expect(await reopened.readScopeRestorePointer(owner, permit)).toEqual(pointer);
  f.sources.settleLedgerRestore.mockResolvedValueOnce("cancelled");
  expect(await reopened.clearScopeRestorePointer(owner, previewId, "abandon", actualContext, permit)).toEqual({
    cleared: true,
    outcome: "cancelled",
  });
  expect(f.sources.settleLedgerRestore).toHaveBeenLastCalledWith(actualContext, previewId, "abandon");
  expect(await reopened.readScopeRestorePointer(owner, permit)).toBeNull();
  expect(f.fingerprint()).toEqual(before);
  expect(f.git(f.peer, "rev-parse", send.ref)).toBe(receipt.candidate);
  reopened.dispose();
});

test("显式资料owner仍和普通同步共享唯一VaultSync队列，空闲与原owner读数结算一致", async () => {
  const f = fixture();
  const before = f.fingerprint();
  const original = f.sources.ledger;
  let enter!: () => void;
  let release!: () => void;
  const entered = new Promise<void>((resolve) => {
    enter = resolve;
  });
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const order: string[] = [];
  vi.spyOn(f.sources, "ledger").mockImplementationOnce(async (includeAttachments, signal) => {
    order.push("scope-owner-started");
    enter();
    await blocked;
    const result = await original(includeAttachments, signal);
    order.push("scope-owner-settled");
    return result;
  });
  const scope = f.sync.previewScope(selection);
  await entered;
  const ordinary = f.sync.exclusive(async () => {
    order.push("ordinary-started");
  });
  const idle = f.sync.idle().then(() => {
    order.push("idle");
  });
  try {
    // The actual owner is blocked at a deterministic input boundary, not
    // a wall-clock delay. Neither the ordinary queue nor idle can pass it.
    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual(["scope-owner-started"]);
  } finally {
    release();
    await Promise.all([scope, ordinary, idle]);
  }
  expect(order).toEqual(["scope-owner-started", "scope-owner-settled", "ordinary-started", "idle"]);
  expect(f.fingerprint()).toEqual(before);
  expect(f.git(f.peer, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
});

test("显式资料owner的在途只读随VaultSync真实生命周期关闭，不能重新发布或遗留本机批准", async () => {
  const f = fixture();
  const before = f.fingerprint();
  const original = f.sources.ledger;
  let enter!: () => void;
  let release!: () => void;
  const entered = new Promise<void>((resolve) => {
    enter = resolve;
  });
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  let active: AbortSignal | undefined;
  vi.spyOn(f.sources, "ledger").mockImplementationOnce(async (includeAttachments, signal) => {
    active = signal;
    enter();
    await blocked;
    return original(includeAttachments, signal);
  });
  const pending = f.sync.previewScope(selection);
  const result = pending.then(
    () => "completed",
    () => "aborted",
  );
  await entered;
  try {
    f.sync.dispose();
    expect(active?.aborted).toBe(true);
  } finally {
    release();
    await f.sync.idle();
  }
  expect(await result).toBe("aborted");
  expect(f.sync.scopeReceipt(owner)).toBeNull();
  expect(f.fingerprint()).toEqual(before);
  expect(f.git(f.peer, "for-each-ref", "--format=%(refname)", "refs/huhu")).toBe("");
});
