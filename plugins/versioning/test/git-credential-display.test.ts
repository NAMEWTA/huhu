import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { credentialDefinitionFile, credentialSnapshot, ModuleCredentials } from "@huhu/kernel";
import { Vault, VaultFiles } from "@huhu/vault";
import { afterEach, assert, expect, test, vi } from "vitest";
import { z } from "zod";
import { createModuleCredentialHost } from "../../../apps/engine/src/module-credential-host.js";
import { deepSeekCredentials } from "../../tools/src/engine/credentials.js";
import { NotesDisplayPreferences } from "../../notes/src/engine/display-preferences.js";
import { SyncConflicts } from "../src/engine/conflicts/conflicts.js";
import { GitRunner } from "../src/engine/git.js";
import { VaultGit } from "../src/engine/repo.js";
import { VaultSync } from "../src/engine/sync.js";

const directories: string[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

function git(root: string, ...args: string[]) {
  return execFileSync("git", ["-C", root, "-c", "core.autocrlf=false", ...args], {
    encoding: "utf8",
    windowsHide: true,
  }).trimEnd();
}

function put(root: string, file: string, text: string) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function fixture() {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-credential-view-"));
  directories.push(base);
  const root = path.join(base, "vault");
  mkdirSync(root);
  put(base, "empty-config", "");
  vi.stubEnv("GIT_CONFIG_GLOBAL", path.join(base, "empty-config"));
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
  vi.stubEnv("GIT_CONFIG_COUNT", "0");
  vi.stubEnv("GIT_ALLOW_PROTOCOL", "file");
  git(root, "init", "-q", "--initial-branch=main", "--template=");
  git(root, "config", "user.name", "Fixture");
  git(root, "config", "user.email", "fixture@example.invalid");
  return { base, root, repo: new VaultGit(root) };
}

const ssh = ".huhu/ssh/credentials/unlock.json";
const moduleKey = ".huhu/module-credential-keys/" + "a".repeat(64) + ".key";
const keys = [
  ssh,
  moduleKey,
  ".huhu/ssh/hosts/index.json",
  ".huhu/SSH/CREDENTIALS/.huhu-create-fixture",
  ".huhu/module-credential-values/fixture/keys/version.bin",
  ".huhu/module-credentials/fixture.json",
  ".huhu/module-credential-definitions/fixture.json",
];

test("工作台保留外部已暂存状态，工作区、暂存和首次提交差异均不展示凭据", async () => {
  const { root, repo } = fixture();
  const update = (revision: string) => {
    for (const file of keys) put(root, file, "fixture-secret-" + revision + "\n");
    put(root, ".huhu/settings.json", revision + " settings\n");
    put(root, "ordinary.md", revision + " note\n");
  };
  update("first");
  git(root, "add", "-f", "--", ".huhu", "ordinary.md");
  git(root, "commit", "-qm", "包含凭据的首次提交");
  const id = git(root, "rev-parse", "HEAD");
  update("staged");
  git(root, "add", "-f", "--", ".huhu", "ordinary.md");
  update("working");
  const status = await repo.workbenchStatus();
  const before = readFileSync(path.join(root, ".git/index"));
  for (const file of [ssh, moduleKey]) {
    expect(status.files).toContainEqual({ path: file, index: "M", worktree: "M" });
    await expect(repo.stagedPreview(file, status.workbenchRepository!)).rejects.toMatchObject({
      code: "PERMISSION_DENIED",
    });
    for (const caller of ["desktop", "web:fixture"]) {
      const context = { caller, signal: new AbortController().signal, requestId: "credential-preview" };
      expect(await repo.history({ kind: "file", id, path: file }, context)).toMatchObject({
        before: { kind: "restricted" },
        after: { kind: "restricted" },
      });
    }
  }
  for (const [options, revision] of [
    [{}, "working"],
    [{ staged: true }, "staged"],
    [{ commit: id }, "first"],
  ] as const) {
    const diff = await repo.diff(options);
    expect(diff).toContain("+" + revision + " note");
    expect(diff).toContain("+" + revision + " settings");
    expect(diff).not.toContain("fixture-secret-");
    const parent = await repo.diff({ ...options, path: ".huhu" });
    expect(parent).toContain("+" + revision + " settings");
    expect(parent).not.toContain("fixture-secret-");
    for (const file of keys) {
      await expect(repo.diff({ ...options, path: file })).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
    }
  }
  await expect(repo.commit("拒绝强制加入的凭据")).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  const expected = status.workbenchRepository!;
  const approved = status.files.map((file) => file.path);
  await expect(repo.commitApproved("拒绝明示凭据", approved, expected, () => {})).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  await expect(repo.commitApproved("拒绝漏报凭据", ["ordinary.md"], expected, () => {})).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  expect(readFileSync(path.join(root, ".git/index"))).toEqual(before);
  expect(git(root, "rev-parse", "HEAD")).toBe(id);
}, 60_000);

test("B07 保存显示规则不改变工作台文件顺序或目录暂存；外部暂存可见、可取消但不能提交", async () => {
  const { root, repo } = fixture();
  const rules = ".huhu/notes/ui-preferences.json";
  const sibling = rules + ".notes";
  put(root, ".gitignore", "# user rules\n");
  git(root, "add", ".gitignore");
  git(root, "commit", "-qm", "initial");
  put(root, sibling, "ordinary");
  put(root, "visible.md", "unchanged");
  const files = async () => (await repo.workbenchStatus()).files.map((entry) => entry.path);
  const initial = await files();
  expect(initial).toEqual([sibling, "visible.md"]);
  const preferences = new NotesDisplayPreferences(new VaultFiles(root), rules);
  const first = await preferences.replace("/visible.md", "missing", () => {});
  expect(await files()).toEqual(initial);
  const next = await preferences.replace("/.agents/skills/fixture/", first.version, () => {});
  expect(await files()).toEqual(initial);
  expect(git(root, "status", "--porcelain", "-uall")).toContain("?? " + rules);
  await expect(repo.stage([rules])).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  await repo.stage([".huhu/notes", rules, "visible.md"]);
  expect(git(root, "diff", "--cached", "--name-only", "-z").split("\0").filter(Boolean)).toEqual(initial);
  git(root, "add", "-f", "--", rules);
  const staged = await repo.workbenchStatus();
  expect(staged.files).toContainEqual({ path: rules, index: "A", worktree: " " });
  expect(await repo.diff({ staged: true })).not.toContain("fixture");
  await expect(repo.stagedPreview(rules, staged.workbenchRepository!)).rejects.toMatchObject({
    code: "PERMISSION_DENIED",
  });
  await expect(repo.commit("must not commit")).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  await expect(
    repo.commitApproved("no omission", initial, staged.workbenchRepository!, () => {}),
  ).rejects.toMatchObject({
    code: "INVALID_INPUT",
  });
  await repo.unstageApproved([rules], staged.workbenchRepository!, () => {});
  const ready = await repo.workbenchStatus();
  expect(ready.files.map((entry) => entry.path)).toEqual(initial);
  const { id } = await repo.commitApproved("ordinary only", initial, ready.workbenchRepository!, () => {});
  expect(git(root, "ls-tree", "-r", "--name-only", id).split("\n")).toEqual([".gitignore", ...initial]);
  expect(preferences.get()).toEqual(next);
  expect(readFileSync(path.join(root, ".gitignore"), "utf8")).toBe("# user rules\n");
}, 60_000);

test("已有仓库手工暂存排除凭据和残件，父目录和混选仍保留普通文件", async () => {
  const { root, repo } = fixture();
  for (const file of keys) put(root, file, "fixture-secret\n");
  const ordinary = ".huhu/ssh/known_hosts";
  const adjacent = ".huhu/module-credential-keys.notes";
  put(root, ordinary, "fixture\n");
  put(root, adjacent, "fixture\n");
  const index = () => git(root, "ls-files", "-z").split("\0").filter(Boolean);
  await expect(repo.stage(keys)).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
  expect(index()).toEqual([]);
  await repo.stage([".huhu/ssh"]);
  expect(index()).toEqual([ordinary]);
  await repo.stage([".huhu", ...keys]);
  expect(index()).toEqual([adjacent, ordinary]);
}, 30_000);

test("先保存认证、工作台全部暂存并提交普通文件，再同步只发送当前授权的凭据", async () => {
  const { base, root, repo } = fixture();
  const remote = path.join(base, "remote");
  git(base, "init", "--bare", "-q", "--initial-branch=main", remote);
  put(root, ".gitignore", "/.huhu/*\n!/.huhu/module-credential*/\n!/.huhu/vault.json\n");
  git(root, "add", ".gitignore");
  git(root, "commit", "-qm", "已有仓库");
  const vault = await Vault.open(root, { create: true });
  try {
    const device = path.join(base, "device");
    mkdirSync(device);
    const host = createModuleCredentialHost(vault, device);
    assert(host);
    const signal = new AbortController().signal;
    const providerKey = randomUUID();
    const context = { signal, caller: "desktop", requestId: randomUUID(), intentKey: randomUUID() };
    const saved = await deepSeekCredentials({ ...host, vault }, signal).configure(context, {
      expectedRevision: null,
      key: { action: "replace", value: providerKey },
    });
    assert(saved.revision);
    for (const pluginId of ["mail", "versioning"]) {
      const credentials = new ModuleCredentials({
        ...host,
        vault,
        pluginId,
        definition: z.object({ name: z.string() }),
        targets: () => ({ password: "fixture.invalid" }),
      });
      await credentials.save({
        entityId: "account",
        expectedRevision: null,
        definition: { name: pluginId },
        actions: [{ purpose: "password", action: "replace", value: randomUUID() }],
      });
    }
    const mail = [...credentialSnapshot(vault.files, ["mail"]).keys()];
    const tools = [...credentialSnapshot(vault.files, ["tools.deepseek"]).keys()];
    const login = [...credentialSnapshot(vault.files, ["versioning"]).keys()];
    const untracked = git(root, "ls-files", "--others", "--exclude-standard", "-z").split("\0");
    for (const files of [mail, tools, login]) {
      expect(files.some((file) => file.endsWith(".key"))).toBe(true);
      expect(untracked).toEqual(expect.arrayContaining(files));
    }
    put(root, "ordinary.md", "工作台内容\n");
    const chosen = (await repo.workbenchStatus()).files.map((file) => file.path);
    expect(chosen).toContain("ordinary.md");
    for (const file of [...mail, ...tools, ...login]) expect(chosen).not.toContain(file);
    await repo.stage(chosen);
    const staged = await repo.workbenchStatus();
    const paths = staged.files.map((file) => file.path);
    const { id } = await repo.commitApproved("工作台提交", paths, staged.workbenchRepository!, () => {});
    const tree = (ref: string, location = root) => git(location, "ls-tree", "-rz", "--name-only", ref).split("\0");
    const submitted = tree(id);
    expect(submitted).toContain("ordinary.md");
    for (const file of [...mail, ...tools, ...login]) expect(submitted).not.toContain(file);
    const sync = new VaultSync(root, undefined, {}, undefined, false);
    sync.update({ remote, branch: "main", mode: "full" });
    await sync.run("sync");
    const sent = tree("main", remote);
    expect(sent).toEqual(expect.arrayContaining(["ordinary.md", ...mail, ...tools]));
    for (const file of login) expect(sent).not.toContain(file);
    expect(git(remote, "show", "main:ordinary.md")).toBe("工作台内容");
    const copy = path.join(base, "other-device");
    git(
      base,
      ...(process.platform === "win32" ? ["-c", "core.longpaths=true"] : []),
      "clone",
      "-q",
      "--no-local",
      remote,
      copy,
    );
    const restored = await Vault.open(copy, { create: true });
    try {
      const other = deepSeekCredentials(
        { ...createModuleCredentialHost(restored, undefined), vault: restored },
        signal,
      );
      expect(await other.read()).toEqual(saved);
      const provider = vi.fn(async (value: string) => value === providerKey);
      expect(
        await other.use(
          { ...context, requestId: randomUUID() },
          { source: "vault", revision: saved.revision },
          provider,
        ),
      ).toBe(true);
      expect(provider).toHaveBeenCalledOnce();
    } finally {
      await restored.close();
    }
  } finally {
    await vault.close();
  }
}, 90_000);

test("密钥的三方文本冲突与双新增冲突只显示文件状态，普通正文仍可逐块预览", async () => {
  const { root } = fixture();
  const local = ".huhu/local/fixture";
  const commit = (name: string) => {
    put(root, ssh, "fixture-secret-" + name + "\n");
    put(root, local, "fixture-local-" + name + "\n");
    if (name !== "base") put(root, moduleKey, "fixture-secret-" + name + "\n");
    put(root, "ordinary.md", name + " note\n");
    git(root, "add", "-f", "--", ".huhu", "ordinary.md");
    git(root, "commit", "-qm", name);
    return git(root, "rev-parse", "HEAD").trim();
  };
  const base = commit("base");
  const ours = commit("ours");
  git(root, "checkout", "-qb", "other", base);
  const theirs = commit("theirs");
  git(root, "checkout", "-q", "main");
  const conflicts = new SyncConflicts(root, new GitRunner({ workTree: root }), { name: "t", email: "t@t" });
  expect(await conflicts.detect(ours, theirs, "refs/heads/other")).toHaveProperty("conflict");
  const sync = new VaultSync(root);
  const listing = await sync.conflicts();
  for (const file of [ssh, moduleKey, local]) {
    expect(listing?.files).toContainEqual({ path: file, kind: "whole", blocks: 0, reason: expect.any(String) });
    const side = { exists: true, mode: "100644", binary: true };
    expect(await sync.conflictFile(file)).toEqual({
      path: file,
      kind: "whole",
      reason: expect.any(String),
      ours: side,
      theirs: side,
    });
  }
  const ordinary = await sync.conflictFile("ordinary.md");
  expect(ordinary.kind).toBe("blocks");
  expect(JSON.stringify(ordinary)).toContain("theirs note");
  expect(readFileSync(path.join(root, ssh), "utf8")).toBe("fixture-secret-ours\n");
}, 30_000);

test.each(["unlock", "response"])("外部同步在 %s 期间更换密钥版本时，旧版本不再出库或显示结果", async (phase) => {
  const { root } = fixture();
  const vault = await Vault.open(root, { create: true });
  try {
    const signal = new AbortController().signal;
    const host = createModuleCredentialHost(vault, undefined);
    const tools = deepSeekCredentials({ ...host, vault }, signal);
    const context = { signal, caller: "desktop", requestId: randomUUID(), intentKey: randomUUID() };
    const { revision } = await tools.configure(context, {
      expectedRevision: null,
      key: { action: "replace", value: "synthetic-in-flight" },
    });
    assert(revision);
    const file = vault.files.abs(credentialDefinitionFile("tools.deepseek"));
    const before = readFileSync(file, "utf8");
    expect(before).toContain(revision);
    const external = () => writeFileSync(file, before.replace(revision, randomUUID()));
    if (phase === "unlock") {
      const read = host.protection.read.bind(host.protection);
      vi.spyOn(host.protection, "read").mockImplementationOnce(async (id) => {
        const key = await read(id);
        external();
        return key;
      });
    }
    const send = vi.fn(async () => {
      if (phase === "response") external();
      return "obsolete";
    });
    await expect(tools.use(context, { source: "vault", revision }, send)).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(send).toHaveBeenCalledTimes(phase === "unlock" ? 0 : 1);
  } finally {
    vi.restoreAllMocks();
    await vault.close();
  }
});
