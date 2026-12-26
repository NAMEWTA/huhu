import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { VaultSync, classify } from "../src/engine/sync.js";
import { deferred } from "./deferred.js";

const book = "11111111-1111-4111-8111-111111111111";
const attachment = "22222222-2222-4222-8222-222222222222";
const index = ".huhu/ledger/books.json";
const state = ".huhu/ledger/books/" + book + "/state.json";
const blob = ".huhu/ledger/books/" + book + "/attachments/" + attachment;
const portable = ".huhu/mcp-portable/sources.json";
const defaultScope = { includeLedgerRecords: false, includeLedgerAttachments: false, includeMcpPortable: false };
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  vi.unstubAllEnvs();
});

function fixture() {
  const outer = mkdtempSync(path.join(tmpdir(), "huhu-scope-preview-"));
  dirs.push(outer);
  const root = path.join(outer, "vault");
  const remote = path.join(outer, "configured-remote.git");
  const other = path.join(outer, "other-remote.git");
  for (const dir of [root, remote, other]) mkdirSync(dir);
  const empty = path.join(outer, "empty-config");
  writeFileSync(empty, "");
  vi.stubEnv("GIT_CONFIG_GLOBAL", empty);
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
  vi.stubEnv("GIT_CONFIG_COUNT", "0");
  vi.stubEnv("GIT_ALLOW_PROTOCOL", "");
  vi.stubEnv("GIT_CONFIG_PARAMETERS", undefined);
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_OPTIONAL_LOCKS: "0",
        GIT_ALLOW_PROTOCOL: "",
        GIT_AUTHOR_NAME: "Fixture",
        GIT_AUTHOR_EMAIL: "fixture@example.invalid",
        GIT_COMMITTER_NAME: "Fixture",
        GIT_COMMITTER_EMAIL: "fixture@example.invalid",
      },
    }).trimEnd();
  const put = (file: string, text: string) => {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  };
  git(root, "init", "-q", "--initial-branch=main", "--template=");
  put("plain.md", "base marker\n");
  git(root, "add", "plain.md");
  git(root, "-c", "commit.gpgSign=false", "commit", "-qm", "base");
  put("plain.md", "default changed marker\n");
  put(index, "fixture indexes, never visible in scope result");
  put(state, "fixture records, never visible in scope result");
  put(blob, "fixture attachment bytes, never visible in scope result");
  put(".huhu/ledger/operations/ordinary.json", "local journal marker");
  put(".huhu/mcp/sources.json", "local source configuration marker");
  put(".huhu/runtime/local.json", "runtime marker");
  git(root, "remote", "add", "origin", remote);
  const ledger = vi.fn(async (withAttachments: boolean) => ({
    paths: withAttachments ? [index, state, blob] : [index, state],
    attachmentPaths: [blob],
    projectedPaths: withAttachments ? [] : [state],
    revision: (withAttachments ? "b" : "a").repeat(64),
  }));
  const mcp = vi.fn(async () => ({
    document: { format: 1, sources: [{ namespace: "fixture", transport: "stdio" }] },
    rejectedCount: 0,
  }));
  // Existing ordinary VaultSync is exercised through the new local read entry,
  // with only synthetic owner snapshots; no transport is allowed by Git.
  const sync = new VaultSync(root, undefined, {}, undefined, false, undefined, undefined, undefined, undefined, {
    ledger,
    mcp,
  });
  sync.update({ remote, branch: "main", mode: "off" });
  const fingerprint = () => [
    git(root, "rev-parse", "HEAD"),
    readFileSync(path.join(root, ".git", "index")).toString("base64"),
    readFileSync(path.join(root, ".git", "config")).toString("base64"),
    readFileSync(path.join(root, ".huhu", "sync", "config.json")).toString("base64"),
    ...[index, state, blob, "plain.md"].map((file) => readFileSync(path.join(root, file)).toString("base64")),
  ];
  return { root, remote, other, sync, ledger, mcp, git, fingerprint };
}

test("三项默认关闭，真实本地目标核对不读取账本/MCP owner、不改原配置、HEAD、index或文件", async () => {
  const f = fixture();
  const before = f.fingerprint();
  const preview = await f.sync.previewScope(defaultScope);
  expect(preview.selection).toEqual(defaultScope);
  expect(preview.destination).toEqual({ remote: f.remote, branch: "main", status: "matched" });
  expect(preview.draftOnly).toBe(true);
  expect(preview.sourceRevisions).toEqual({ ledger: null, mcp: null });
  expect(preview.planned.map(({ path }) => path)).toContain("plain.md");
  expect(preview.planned.some(({ path }) => path.startsWith(".huhu/ledger") || path.startsWith(".huhu/mcp"))).toBe(
    false,
  );
  expect(f.ledger).not.toHaveBeenCalled();
  expect(f.mcp).not.toHaveBeenCalled();
  expect(f.fingerprint()).toEqual(before);
  expect(classify(index, []).include).toBe(false);
  expect(classify(state, []).include).toBe(false);
  expect(classify(blob, []).include).toBe(false);
  expect(classify(portable, []).include).toBe(false);
});

test("正文投影、附件原件与便携声明分别预览；现有排除规则优先且原路径不外发", async () => {
  const f = fixture();
  const before = f.fingerprint();
  const records = await f.sync.previewScope({ ...defaultScope, includeLedgerRecords: true });
  expect(f.ledger).toHaveBeenLastCalledWith(false, expect.any(AbortSignal));
  expect(records.planned.filter(({ category }) => category.startsWith("ledger"))).toEqual([
    expect.objectContaining({ path: index, category: "ledger-records", source: "owner-snapshot" }),
    expect.objectContaining({ path: state, category: "ledger-records", source: "projection" }),
  ]);
  expect(records.sourceRevisions).toEqual({ ledger: "a".repeat(64), mcp: null });
  expect(records.skipped).toContainEqual({ path: blob, reason: "账本附件未勾选" });
  const attachments = await f.sync.previewScope({ ...defaultScope, includeLedgerAttachments: true });
  expect(f.ledger).toHaveBeenLastCalledWith(true, expect.any(AbortSignal));
  expect(attachments.planned.filter(({ category }) => category.startsWith("ledger"))).toEqual([
    expect.objectContaining({ path: blob, category: "ledger-attachments", source: "owner-snapshot" }),
  ]);
  expect(attachments.sourceRevisions).toEqual({ ledger: "b".repeat(64), mcp: null });
  const mcp = await f.sync.previewScope({ ...defaultScope, includeMcpPortable: true });
  expect(mcp.planned.filter(({ category }) => category === "mcp-portable")).toEqual([
    expect.objectContaining({ path: portable, source: "portable", detail: expect.stringContaining("1 个来源声明") }),
  ]);
  expect(mcp.sourceRevisions).toEqual({ ledger: null, mcp: expect.stringMatching(/^[0-9a-f]{64}$/u) });
  expect(mcp.skipped).toContainEqual(
    expect.objectContaining({ path: ".huhu/mcp/", reason: expect.stringContaining("本机授权") }),
  );
  const text = JSON.stringify([records, attachments, mcp]);
  for (const marker of [
    "fixture records",
    "fixture attachment bytes",
    "local source configuration marker",
    "local journal marker",
    "runtime marker",
  ])
    expect(text).not.toContain(marker);
  expect(f.fingerprint()).toEqual(before);
  f.sync.update({ exclude: [blob] });
  const excluded = await f.sync.previewScope({
    includeLedgerRecords: true,
    includeLedgerAttachments: true,
    includeMcpPortable: true,
  });
  expect(excluded.planned.some(({ path }) => path === blob)).toBe(false);
  expect(excluded.skipped).toContainEqual(
    expect.objectContaining({ path: blob, reason: expect.stringContaining("排除规则") }),
  );
  expect(excluded.draftOnly).toBe(true);
});

test("实际推送地址不符、取消在途owner清单均不能改变任何真实状态", async () => {
  const f = fixture();
  f.git(f.root, "remote", "set-url", "--push", "origin", f.other);
  const before = f.fingerprint();
  const wrong = await f.sync.previewScope(defaultScope);
  expect(wrong.destination).toEqual({ remote: f.remote, branch: "main", status: "mismatch" });
  expect(JSON.stringify(wrong)).not.toContain(f.other);
  const entered = deferred<void>();
  const answer = deferred<{
    paths: string[];
    projectedPaths: string[];
    attachmentPaths: string[];
    revision: string;
  }>();
  f.ledger.mockImplementationOnce(async () => {
    entered.resolve();
    return answer.promise;
  });
  const controller = new AbortController();
  const pending = f.sync.previewScope({ ...defaultScope, includeLedgerRecords: true }, controller.signal);
  await entered.promise;
  controller.abort();
  answer.resolve({ paths: [index, state], projectedPaths: [state], attachmentPaths: [blob], revision: "a".repeat(64) });
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(f.fingerprint()).toEqual(before);
  expect((await f.sync.previewScope(defaultScope)).selection).toEqual(defaultScope);
});
