import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ModuleCredentials } from "@huhu/kernel";
import { Vault } from "@huhu/vault";
import { assert, expect, test } from "vitest";
import { z } from "zod";
import { createModuleCredentialHost } from "../../../apps/engine/src/module-credential-host.js";
import { VaultGit } from "../src/engine/repo.js";
import { VaultSync } from "../src/engine/sync.js";

test("普通 Git 传递当前版本的凭据，跳过孤立键、Git 登录与 MCP 来源，另一台机器可登录", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-auth-sync-"));
  const remote = path.join(base, "remote");
  const source = path.join(base, "source");
  const target = path.join(base, process.platform === "win32" ? "target-" + "v".repeat(64) : "target");
  const git = (...args: string[]) => execFileSync("git", args, { windowsHide: true, encoding: "utf8" });
  const sync = (folder: string) => {
    const client = new VaultSync(folder, undefined, {}, undefined, false);
    client.update({ remote, branch: "main", mode: "full" });
    return client;
  };
  const opened: Vault[] = [];
  const owner = (vault: Vault, id: string) => {
    const host = createModuleCredentialHost(vault, path.join(base, vault.root === source ? "first" : "second"));
    assert(host);
    return new ModuleCredentials({
      ...host,
      vault,
      pluginId: id,
      definition: z.object({ name: z.string() }),
      targets: () => ({ password: "fixture.invalid" }),
    });
  };
  const password = randomUUID();
  try {
    for (const folder of ["source", "first", "second"]) mkdirSync(path.join(base, folder));
    git("init", "--bare", "-q", "--initial-branch=main", remote);
    const before = await Vault.open(source, { create: true });
    opened.push(before);
    await new VaultGit(source).init();
    git("-C", source, "checkout", "-q", "-B", "main");
    git("init", "-q", "--initial-branch=main", target);
    git("-C", target, "config", "core.autocrlf", "true");
    if (process.platform === "win32") git("-C", target, "config", "core.longpaths", "false");
    for (const id of ["mail", "mcp", "versioning"]) {
      await owner(before, id).save({
        entityId: "account",
        expectedRevision: null,
        definition: { name: id },
        actions: [{ purpose: "password", action: "replace", value: id === "mail" ? password : randomUUID() }],
      });
    }
    const extra = ".huhu/module-credential-keys/" + "7".repeat(64) + ".key";
    writeFileSync(path.join(source, extra), Buffer.alloc(32, 42));
    const a = sync(source);
    const b = sync(target);
    await a.run("sync");
    const sent = git("-C", remote, "ls-tree", "-r", "--name-only", "main").split("\n");
    expect(sent).not.toContain(extra);
    expect(sent.filter((file) => file.endsWith(".key"))).toHaveLength(1);
    const envelopes = sent.filter((file) => file.endsWith(".bin"));
    expect(envelopes).toHaveLength(1);
    const [value] = envelopes;
    assert(value);
    if (process.platform === "win32") expect(path.join(target, value).length).toBeGreaterThan(259);
    const attributes = path.join(target, ".git", "info", "attributes");
    writeFileSync(attributes, "*.bin text eol=crlf\n");
    await expect(b.run("pull")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    rmSync(attributes);
    await b.run("pull");
    if (process.platform === "win32")
      expect(git("-C", target, "config", "--local", "core.longpaths").trim()).toBe("false");
    const checkout = git("-C", target, "rev-parse", "HEAD");
    await b.run("push");
    expect(git("-C", target, "rev-parse", "HEAD")).toBe(checkout);
    const after = await Vault.open(target);
    opened.push(after);
    await expect(
      owner(after, "mail").use("account", ["password"], async (_, values) => values.get("password") === password),
    ).resolves.toBe(true);
    for (const id of ["mcp", "versioning"]) expect(await owner(after, id).list()).toEqual([]);
    const key = sent.find((file) => file.endsWith(".key"))!;
    const published = git("-C", remote, "rev-parse", "main");
    const savedKey = path.join(base, "offline");
    renameSync(path.join(source, key), savedKey);
    try {
      await expect(a.run("push")).rejects.toMatchObject({ code: "INVALID_INPUT" });
      expect(git("-C", remote, "rev-parse", "main")).toBe(published);
      expect(git("-C", source, "rev-parse", "HEAD")).toBe(published);
    } finally {
      renameSync(savedKey, path.join(source, key));
    }

    const damaged = path.join(base, "damaged");
    git("clone", "-q", "-b", "main", "--no-local", "-c", "core.longpaths=true", remote, damaged);
    git("-C", damaged, "rm", "-q", "--", key);
    git(
      "-C",
      damaged,
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "-qm",
      "lost one key",
    );
    b.update({ remote: damaged, branch: "main", mode: "full" });
    await expect(b.run("pull")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(git("-C", target, "rev-parse", "HEAD")).toBe(published);
    await expect(
      owner(after, "mail").use("account", ["password"], async (_, values) => values.get("password") === password),
    ).resolves.toBe(true);
    git("-C", damaged, "restore", "--source", "HEAD^", "--staged", "--worktree", "--", key);
    writeFileSync(path.join(damaged, value), Buffer.alloc(0));
    git("-C", damaged, "add", "--", value);
    git(
      "-C",
      damaged,
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "-qm",
      "truncated credential",
    );
    await expect(b.run("pull")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(git("-C", target, "rev-parse", "HEAD")).toBe(published);
    await expect(
      owner(after, "mail").use("account", ["password"], async (_, values) => values.get("password") === password),
    ).resolves.toBe(true);
    b.update({ remote, branch: "main", mode: "full" });
    const [mail] = await owner(before, "mail").list();
    await owner(before, "mail").delete("account", mail!.revision);
    await a.run("push");
    await b.run("pull");
    expect(await owner(after, "mail").list()).toEqual([]);
    expect(
      readdirSync(path.join(target, ".huhu"), { recursive: true, encoding: "utf8" }).filter((file) =>
        file.endsWith(".key"),
      ),
    ).toEqual([]);
  } finally {
    for (const vault of opened) await vault.close();
    rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}, 90_000);
