import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { credentialDefinitionFile, ModuleCredentials, sshCredentialPaths } from "@huhu/kernel";
import { Vault } from "@huhu/vault";
import { assert, expect, test, vi } from "vitest";
import { z } from "zod";
import { createModuleCredentialHost } from "../../../apps/engine/src/module-credential-host.js";
import { VaultHosts } from "../../ssh/src/engine/vault-hosts.js";
import type { Resolution } from "../src/engine/conflicts/conflicts.js";
import { VaultGit } from "../src/engine/repo.js";
import { VaultSync } from "../src/engine/sync.js";

const hostId = "host-owned-" + randomUUID().replaceAll("-", "");
const entityId = "fixture";
const document = "shared.md";

function account(vault: Vault, pluginId: string) {
  const host = createModuleCredentialHost(vault, vault.root + "-state");
  assert(host);
  return new ModuleCredentials({
    ...host,
    vault,
    pluginId,
    definition: z.object({ name: z.string() }),
    targets: () => ({ password: "fixture.invalid" }),
  });
}

async function save(vault: Vault, module: string, value: string) {
  const owner = account(vault, module);
  const [prior] = await owner.list();
  return owner.save({
    entityId,
    expectedRevision: prior?.revision ?? null,
    definition: { name: "private-fixture-label" },
    actions: [{ purpose: "password", action: "replace", value }],
  });
}

async function saveSsh(vault: Vault, value: string) {
  const hosts = new VaultHosts(vault.files);
  try {
    await hosts.save({
      entityId: hostId,
      expectedRevision: null,
      definition: {
        format: 1,
        configId: randomUUID(),
        host: "fixture.invalid",
        name: "private-host-label",
        port: 22,
        user: "user",
        authKind: "password",
        tags: [],
        jumpHostIds: [],
      },
      actions: [{ purpose: "password", action: "replace", value }],
      vaultPassphrase: randomUUID(),
    });
  } finally {
    hosts.dispose();
  }
}

test("双端换密按模块整组选择，SSH 不混选，保留自动合并的其他模块与正文选择", async () => {
  const base = mkdtempSync(path.join(tmpdir(), "huhu-credential-conflict-"));
  const remote = path.join(base, "remote");
  const a = path.join(base, "a");
  const b = path.join(base, "b");
  const git = (...args: string[]) => execFileSync("git", args, { windowsHide: true, encoding: "utf8" });
  const opened: Vault[] = [];
  const openVault = async (root: string, create = false) => {
    const vault = await Vault.open(root, { create });
    opened.push(vault);
    return vault;
  };
  try {
    for (const folder of [a, a + "-state", b + "-state"]) mkdirSync(folder);
    git("init", "--bare", "-q", "--initial-branch=main", remote);
    const alice = await openVault(a, true);
    await new VaultGit(a).init();
    git("-C", a, "checkout", "-q", "-B", "main");
    git("init", "-q", "--initial-branch=main", b);
    for (const root of [a, b]) git("-C", root, "config", "core.autocrlf", "false");
    const checkpoint = vi.fn();
    const first = new VaultSync(a);
    const second = new VaultSync(b, undefined, { beforeOverwrite: checkpoint });
    for (const client of [first, second]) client.update({ remote, branch: "main", mode: "full" });

    await save(alice, "mail", randomUUID());
    writeFileSync(path.join(a, document), "base\n");
    await first.run("sync");
    await second.run("pull");
    const bob = await openVault(b);
    const localPassword = randomUUID();
    const remoteSshPassword = randomUUID();
    const remoteModel = randomUUID();
    const localModel = randomUUID();
    await save(alice, "mail", randomUUID());
    await save(alice, "mail.ai", remoteModel);
    await saveSsh(alice, remoteSshPassword);
    writeFileSync(path.join(a, document), "remote\n");
    await first.run("sync");

    await save(bob, "mail", localPassword);
    await save(bob, "knowledge-model", localModel);
    await saveSsh(bob, randomUUID());
    writeFileSync(path.join(b, document), "local\n");
    await expect(second.run("sync")).rejects.toMatchObject({ code: "GIT_CONFLICT" });
    const conflict = await second.conflicts();
    assert(conflict);
    const mail = credentialDefinitionFile("mail");
    const ssh = [...sshCredentialPaths];
    expect(conflict.files.map((file) => file.path).sort()).toEqual([document, mail, ...ssh].sort());
    for (const file of [mail, ...ssh]) {
      const view = await second.conflictFile(file);
      expect(view.kind).toBe("whole");
      assert(view.kind === "whole");
      expect(view.reason).toContain(file === mail ? "邮箱" : "SSH 主机");
      for (const side of [view.ours, view.theirs]) expect(side).toEqual({ exists: true, mode: "100644", binary: true });
    }
    const decisions: Resolution[] = [
      { path: document, blocks: ["theirs"] },
      { path: mail, whole: "ours" },
      ...ssh.map((file) => ({ path: file, whole: "theirs" as const })),
    ];
    for (const wrong of [
      { path: ssh[0]!, whole: "ours" as const },
      { path: mail, whole: "delete" as const },
      { path: mail, blocks: [] },
    ]) {
      const invalid = decisions.map((item) => (item.path === wrong.path ? wrong : item));
      await expect(second.resolveConflicts(conflict.id, invalid)).rejects.toMatchObject({ code: "INVALID_INPUT" });
      expect(git("-C", b, "rev-parse", "HEAD").trim()).toBe(conflict.localHead);
      expect((await second.conflicts())?.id).toBe(conflict.id);
      expect(checkpoint).not.toHaveBeenCalled();
    }

    const resolved = await second.resolveConflicts(conflict.id, decisions);
    expect(resolved.pushed).toBe(true);
    expect(checkpoint).toHaveBeenCalledExactlyOnceWith([document]);
    expect(await second.conflicts()).toBeNull();
    await first.run("pull");
    for (const vault of [alice, bob]) {
      expect(readFileSync(path.join(vault.root, document), "utf8")).toBe("remote\n");
      const verify = (expected: string) => async (_: unknown, values: ReadonlyMap<string, string>) =>
        values.get("password") === expected;
      await expect(account(vault, "mail").use(entityId, ["password"], verify(localPassword))).resolves.toBe(true);
      await expect(account(vault, "mail.ai").use(entityId, ["password"], verify(remoteModel))).resolves.toBe(true);
      await expect(account(vault, "knowledge-model").use(entityId, ["password"], verify(localModel))).resolves.toBe(
        true,
      );
      const hosts = new VaultHosts(vault.files);
      try {
        await expect(hosts.use(hostId, ["password"], verify(remoteSshPassword))).resolves.toBe(true);
      } finally {
        hosts.dispose();
      }
    }
  } finally {
    for (const vault of opened) await vault.close();
    rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}, 90_000);
