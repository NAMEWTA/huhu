import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { exportPackage, importPackage } from "../../../packages/vault/src/index.js";
import { EngineClient } from "../../../packages/workbench/src/engine-client/client.js";
import { GitRunner } from "../../versioning/src/engine/git.js";
import { VaultGit } from "../../versioning/src/engine/repo.js";
import { sshCapabilityDescriptors } from "../src/engine/capabilities.js";
import type { FileSession } from "../src/shared/files.js";
import type { ConnectionStatus } from "../src/shared/trust.js";
import { startFakeSsh } from "./fake-server.js";

const getName = "ssh.fileSessions.bookmarks.get";
const setName = "ssh.fileSessions.bookmarks.set";
const file = ".huhu/local/ssh-bookmarks.json";
const write = { write: true };

test("bookmark capabilities belong to the workbench only and take the file session, not a caller-selected host", () => {
  const all = Object.values(sshCapabilityDescriptors);
  const get = all.find((entry) => entry.name === getName);
  const set = all.find((entry) => entry.name === setName);
  expect(get).toMatchObject({ scope: "read", exposable: false, defaultExposed: false });
  expect(set).toMatchObject({ scope: "write", exposable: false, defaultExposed: false });
});

test(
  "two same-label hosts retain different device-local paths across a close and reopen, not through Git or a Vault package",
  { timeout: 45000 },
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), "huhu-ssh-file-bookmarks-"));
    const vaultPath = path.join(root, "vault");
    const userData = path.join(root, "device");
    const restored = path.join(root, "restored");
    const servers: Awaited<ReturnType<typeof startFakeSsh>>[] = [];
    let engine: Awaited<ReturnType<typeof boot>> | undefined;
    async function openVault(directory: string, create: boolean) {
      engine = await boot({
        vaultPath: directory,
        desktopUserData: userData,
        moduleCredentialProtection: new TestProtection(userData),
        taskDispatchExecutor: null,
        publicHost: { mode: "optional", overrides: { enabled: false } },
        create,
      });
      return new EngineClient({
        baseUrl: "http://127.0.0.1:" + engine.port,
        host: { kind: "desktop", token: engine.rendererToken },
        vaultId: engine.vault.id,
      });
    }
    async function connect(client: EngineClient, hostId: string) {
      const state = async () =>
        (await client.call<ConnectionStatus[]>("ssh.connections.status")).find((s) => s.hostId === hostId);
      await client.call("ssh.connect", { hostId, background: true }, write);
      await expect.poll(async () => (await state())?.state, { timeout: 6000 }).toMatch(/^(waiting|connected)$/);
      const s = await state();
      if (s?.state === "waiting")
        expect(
          await client.call(
            "ssh.hostKey.decide",
            { attemptId: s.prompt.attemptId, hop: s.prompt.hop, promptId: s.prompt.promptId, accept: true },
            write,
          ),
        ).toEqual({ applied: true });
      await expect.poll(async () => (await state())?.state, { timeout: 6000 }).toBe("connected");
      return (await client.call<FileSession>("ssh.fileSessions.open", { hostId, attached: false }, write))
        .fileSessionId;
    }
    const get = (client: EngineClient, fileSessionId: string) =>
      client.call<{ paths: string[] }>(getName, { fileSessionId });
    const set = (client: EngineClient, fileSessionId: string, p: string, present = true) =>
      client.call<{ paths: string[] }>(setName, { fileSessionId, path: p, present }, write);
    try {
      await mkdir(vaultPath);
      await mkdir(userData);
      seedPluginPreferences(vaultPath, { ssh: true });
      servers.push(await startFakeSsh());
      servers.push(await startFakeSsh());
      let client = await openVault(vaultPath, true);
      const host = async (port: number) =>
        (
          await client.call<{ hostId: string }>(
            "ssh.hosts.configure",
            {
              name: "same-visible-name",
              host: "127.0.0.1",
              port,
              user: "fixture",
              authKind: "password",
              expectedRevision: null,
              vaultPassphrase: "fixture-bookmarks-only",
              credentials: [{ purpose: "password", action: "replace", value: "pw" }],
            },
            write,
          )
        ).hostId;
      const leftHost = await host(servers[0]!.port),
        rightHost = await host(servers[1]!.port);
      expect(leftHost).not.toBe(rightHost);
      const left = await connect(client, leftHost),
        right = await connect(client, rightHost);
      expect(await get(client, left)).toEqual({ paths: [] });
      expect(await get(client, right)).toEqual({ paths: [] });
      await Promise.all([set(client, left, "/reports/冬季"), set(client, right, "/staging")]);
      await set(client, left, "/reports/冬季");
      await set(client, left, "/stories");
      expect(await set(client, left, "/stories", false)).toEqual({ paths: ["/reports/冬季"] });
      expect(await get(client, right)).toEqual({ paths: ["/staging"] });
      expect(await readFile(path.join(vaultPath, file), "utf8")).toContain("/reports/冬季");
      const repo = new VaultGit(vaultPath);
      await repo.init();
      expect((await repo.status()).files.map(({ path }) => path)).not.toContain(file);
      const git = new GitRunner({ workTree: vaultPath });
      const publicFile = "public-bookmark-control.md";
      await writeFile(path.join(vaultPath, publicFile), "ordinary fixture\n");
      expect(
        (
          await git.run(["ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--", file, publicFile])
        ).stdout
          .split("\0")
          .filter(Boolean),
      ).toEqual([file]);
      await repo.stage([publicFile, file]);
      expect((await git.run(["ls-files", "-z", "--", publicFile, file])).stdout.split("\0").filter(Boolean)).toEqual([
        publicFile,
      ]);
      const archive = path.join(root, "packed.huhu");
      const pack = await exportPackage(vaultPath, archive);
      expect(pack.files.map(({ path }) => path)).not.toContain(file);
      importPackage(archive, restored);
      await expect(readFile(path.join(restored, file))).rejects.toMatchObject({ code: "ENOENT" });
      await engine!.shutdown();
      engine = undefined;
      client = await openVault(vaultPath, false);
      const again = await connect(client, leftHost);
      expect(await get(client, again)).toEqual({ paths: ["/reports/冬季"] });
      await client.call("ssh.fileSessions.close", { fileSessionId: again }, write);
      await expect(set(client, again, "/not-for-a-closed-session")).rejects.toMatchObject({ code: "NOT_FOUND" });
      const newFile = (
        await client.call<FileSession>("ssh.fileSessions.open", { hostId: leftHost, attached: false }, write)
      ).fileSessionId;
      expect(await get(client, newFile)).toEqual({ paths: ["/reports/冬季"] });
      // A malformed file is never silently overwritten by a later add.
      await writeFile(path.join(vaultPath, file), "{incomplete");
      await expect(set(client, newFile, "/new")).rejects.toMatchObject({ code: "INVALID_INPUT" });
      expect(await readFile(path.join(vaultPath, file), "utf8")).toBe("{incomplete");
    } finally {
      try {
        await engine?.shutdown();
      } finally {
        try {
          await Promise.all(servers.map((server) => server.close()));
        } finally {
          await rm(root, { recursive: true, force: true });
        }
      }
    }
  },
);
