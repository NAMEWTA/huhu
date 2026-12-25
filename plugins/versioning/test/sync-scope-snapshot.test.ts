import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { DEFAULT_SYNC_SCOPE, MCP_PORTABLE_SYNC_PATH } from "../src/shared/sync-scope.js";
import { buildScopePreview, type SyncScopeSources } from "../src/engine/sync-scope-preview.js";
import {
  captureScopeMaterial,
  scopeSnapshotRef,
  sendScopeSnapshot,
  SCOPE_MANIFEST_PATH,
} from "../src/engine/sync-scope-snapshot.js";
import type { GitRunner } from "../src/engine/git.js";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
const book = "11111111-1111-4111-8111-111111111111";
const index = ".huhu/ledger/books.json";
const body = ".huhu/ledger/books/" + book + "/state.json";
const attachment = ".huhu/ledger/books/" + book + "/attachments/22222222-2222-4222-8222-222222222222";
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const selection = { ...DEFAULT_SYNC_SCOPE, includeLedgerRecords: true, includeMcpPortable: true };
const signal = () => new AbortController().signal;
const bind = (git: GitRunner, args: readonly string[], active: AbortSignal) =>
  git.run([...args], { env: { GIT_ALLOW_PROTOCOL: "file" }, signal: active, privateNetwork: true });

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-explicit-snapshot-"));
  dirs.push(root);
  const peer = path.join(root, "peer.git");
  const ordinary = path.join(root, "ordinary");
  mkdirSync(peer);
  mkdirSync(ordinary);
  const empty = path.join(root, "empty-config");
  writeFileSync(empty, "");
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: empty,
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_COUNT: "0",
        GIT_CONFIG_PARAMETERS: undefined,
        GIT_ALLOW_PROTOCOL: "file",
        GIT_AUTHOR_NAME: "Fixture",
        GIT_AUTHOR_EMAIL: "fixture@example.invalid",
        GIT_COMMITTER_NAME: "Fixture",
        GIT_COMMITTER_EMAIL: "fixture@example.invalid",
      },
    }).trimEnd();
  git(peer, "init", "--quiet", "--bare", "--template=");
  git(ordinary, "init", "--quiet", "--initial-branch=main", "--template=");
  writeFileSync(path.join(ordinary, "ordinary.md"), "ordinary-only fixture marker");
  git(ordinary, "add", "ordinary.md");
  git(ordinary, "-c", "commit.gpgSign=false", "commit", "-qm", "normal main");
  git(ordinary, "push", "--quiet", peer, "HEAD:refs/heads/main");
  return { root, peer, ordinary, git, main: git(peer, "rev-parse", "refs/heads/main"), ref: scopeSnapshotRef("main") };
}

function owner(marker: string) {
  const values = new Map<string, Uint8Array>([
    [index, Buffer.from('{"synthetic":"ledger index"}')],
    [body, Buffer.from(JSON.stringify({ text: marker, attachments: [], attachmentIds: [] }))],
  ]);
  let revision = sha(values.get(body)!);
  const ledger = vi.fn(async (withAttachments: boolean) => ({
    paths: withAttachments ? [index, body, attachment] : [index, body],
    attachmentPaths: [attachment],
    projectedPaths: withAttachments ? [] : [body],
    revision,
  }));
  const captureLedger = vi.fn(async (_withAttachments: boolean, expected: string, paths: readonly string[]) => {
    if (expected !== revision) return null;
    return new Map(
      paths.map((file) => [file, file === attachment ? Buffer.from("attachment payload") : values.get(file)!]),
    );
  });
  const mcp = vi.fn(async () => ({
    document: { format: 1, sources: [{ namespace: "fixture", transport: "stdio" }] },
    rejectedCount: 0,
  }));
  const sources: SyncScopeSources = { ledger, captureLedger, mcp };
  return {
    sources,
    captureLedger,
    change: () => {
      revision = "e".repeat(64);
    },
  };
}

async function prepare(f: ReturnType<typeof fixture>, marker: string) {
  const source = owner(marker);
  const draft = await buildScopePreview(
    selection,
    "config-revision",
    f.main,
    { remote: f.peer, branch: "main", status: "matched" },
    { push: ["ordinary.md"], skipped: [] },
    () => undefined,
    source.sources,
    signal(),
  );
  expect(source.captureLedger).not.toHaveBeenCalled();
  const material = await captureScopeMaterial(draft, f.ref, source.sources, signal());
  expect(source.captureLedger).toHaveBeenCalledExactlyOnceWith(
    false,
    draft.sourceRevisions.ledger,
    [index, body],
    expect.any(AbortSignal),
  );
  return { material, draft, source };
}

test("独立真实Git ref只推已明确选择的脱附正文与MCP便携声明，既有普通主分支和默认fetch不变", async () => {
  const f = fixture();
  expect(f.ref).toMatch(/^refs\/huhu\/explicit-scope-v1\/[a-f0-9]{64}$/u);
  const { material } = await prepare(f, "record marker");
  const accepted = vi.fn();
  const result = await sendScopeSnapshot(material, f.peer, f.ref, null, signal(), bind, () => undefined, accepted);
  expect(accepted).toHaveBeenCalledExactlyOnceWith(result.commit);
  expect(result).toEqual({ ref: f.ref, old: null, commit: result.commit, confirmed: true });
  expect(f.git(f.peer, "rev-parse", f.ref)).toBe(result.commit);
  expect(f.git(f.peer, "rev-parse", "refs/heads/main")).toBe(f.main);
  expect(f.git(f.peer, "rev-list", "--parents", "-n", "1", result.commit)).toBe(result.commit);
  const paths = f.git(f.peer, "ls-tree", "-r", "--name-only", f.ref).split("\n").sort();
  expect(paths).toEqual([SCOPE_MANIFEST_PATH, index, body, MCP_PORTABLE_SYNC_PATH].sort());
  expect(f.git(f.peer, "show", f.ref + ":" + body)).toBe(
    '{"text":"record marker","attachments":[],"attachmentIds":[]}',
  );
  expect(JSON.parse(f.git(f.peer, "show", f.ref + ":" + MCP_PORTABLE_SYNC_PATH))).toEqual({
    format: 1,
    sources: [{ namespace: "fixture", transport: "stdio" }],
  });
  f.git(f.ordinary, "fetch", "--quiet", "--prune", f.peer, "+refs/heads/*:refs/remotes/origin/*");
  expect(f.git(f.ordinary, "for-each-ref", "--format=%(refname)", "refs/remotes/origin")).toBe(
    "refs/remotes/origin/main",
  );
  expect(f.git(f.ordinary, "rev-parse", "HEAD")).toBe(f.main);
});

test("另一设备后续快进只以确切上一个专用快照为父；旧批准与撤回不发送新内容", async () => {
  const f = fixture();
  const first = (await prepare(f, "first")).material;
  const a = await sendScopeSnapshot(
    first,
    f.peer,
    f.ref,
    null,
    signal(),
    bind,
    () => undefined,
    () => {},
  );
  const second = (await prepare(f, "second")).material;
  const b = await sendScopeSnapshot(
    second,
    f.peer,
    f.ref,
    a.commit,
    signal(),
    bind,
    () => undefined,
    () => {},
  );
  expect(f.git(f.peer, "rev-list", "--parents", "-n", "1", b.commit)).toBe(b.commit + " " + a.commit);
  const cancelled = new AbortController();
  cancelled.abort();
  const untouched = vi.fn();
  await expect(
    sendScopeSnapshot(first, f.peer, f.ref, a.commit, signal(), bind, () => undefined, untouched),
  ).rejects.toThrow();
  await expect(
    sendScopeSnapshot(first, f.peer, f.ref, b.commit, cancelled.signal, bind, () => undefined, untouched),
  ).rejects.toThrow();
  expect(untouched).not.toHaveBeenCalled();
  expect(f.git(f.peer, "rev-parse", f.ref)).toBe(b.commit);
  expect(f.git(f.peer, "rev-parse", "refs/heads/main")).toBe(f.main);
  const { draft, source } = await prepare(f, "third");
  source.change();
  await expect(captureScopeMaterial(draft, f.ref, source.sources, signal())).rejects.toThrow();
});

test("正常双设备先后确认同一旧快照，实际目标ref租约保留先被接受的快进；未知结果不自动二写", async () => {
  const f = fixture();
  const initial = (await prepare(f, "initial")).material;
  const a = await sendScopeSnapshot(
    initial,
    f.peer,
    f.ref,
    null,
    signal(),
    bind,
    () => undefined,
    () => {},
  );
  const first = (await prepare(f, "first device")).material;
  const second = (await prepare(f, "second device")).material;
  let winner: string | undefined;
  let pushes = 0;
  const concurrent = async (git: GitRunner, args: readonly string[], active: AbortSignal) => {
    if (args[0] === "push") {
      pushes++;
      winner = (
        await sendScopeSnapshot(
          second,
          f.peer,
          f.ref,
          a.commit,
          signal(),
          bind,
          () => undefined,
          () => {},
        )
      ).commit;
    }
    return bind(git, args, active);
  };
  await expect(
    sendScopeSnapshot(
      first,
      f.peer,
      f.ref,
      a.commit,
      signal(),
      concurrent,
      () => undefined,
      () => {},
    ),
  ).rejects.toMatchObject({ details: expect.objectContaining({ outcome: "unknown" }) });
  expect(pushes).toBe(1);
  expect(winner).toBeDefined();
  expect(f.git(f.peer, "rev-parse", f.ref)).toBe(winner);
  expect(f.git(f.peer, "show", f.ref + ":" + body)).toContain("second device");
});

test("仅勾选凭证原件时的真实快照没有正文、MCP或默认文件", async () => {
  const f = fixture();
  const source = owner("body must not travel");
  const chosen = { ...DEFAULT_SYNC_SCOPE, includeLedgerAttachments: true };
  const draft = await buildScopePreview(
    chosen,
    "config-revision",
    f.main,
    { remote: f.peer, branch: "main", status: "matched" },
    { push: ["ordinary.md"], skipped: [] },
    () => undefined,
    source.sources,
    signal(),
  );
  const material = await captureScopeMaterial(draft, f.ref, source.sources, signal());
  expect(source.captureLedger).toHaveBeenCalledExactlyOnceWith(
    true,
    draft.sourceRevisions.ledger,
    [attachment],
    expect.any(AbortSignal),
  );
  const result = await sendScopeSnapshot(
    material,
    f.peer,
    f.ref,
    null,
    signal(),
    bind,
    () => undefined,
    () => {},
  );
  expect(f.git(f.peer, "ls-tree", "-r", "--name-only", result.commit).split("\n").sort()).toEqual(
    [SCOPE_MANIFEST_PATH, attachment].sort(),
  );
  expect(f.git(f.peer, "show", result.commit + ":" + attachment)).toBe("attachment payload");
});
