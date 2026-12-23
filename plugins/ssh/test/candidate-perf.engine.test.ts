import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { createHash } from "node:crypto";
import { execFile, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import net from "node:net";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, test, vi } from "vitest";
import type { ServerChannel } from "ssh2";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { EngineClient } from "../../../packages/workbench/src/engine-client/client.js";
import { startWorkbenchTopology } from "./workbench-topology.js";

const exec = promisify(execFile);
const output = Buffer.from("界🙂\n".repeat(512));
const probe = /HUHU_PROBE_ ([\w]+)/;
const stream = /\bhead -c (\d+)/;

async function emit(channel: ServerChannel, size: number) {
  for (let remaining = size; remaining > 0; remaining -= output.byteLength) {
    const chunk = output.subarray(0, remaining);
    if (!channel.write(chunk)) await once(channel, "drain");
  }
}

test.skipIf(process.platform !== "linux")(
  "candidate sampler drives a full small fake four-hop workload and reclaims its own channels",
  { timeout: 90_000 },
  async () => {
    const project = fileURLToPath(new URL("../../../", import.meta.url));
    const temp = await mkdtemp(path.join(tmpdir(), "huhu-ssh-candidate-perf-"));
    let engine: RunningEngine | undefined;
    let topology: Awaited<ReturnType<typeof startWorkbenchTopology>> | undefined;
    let shellsOpened = 0;
    let shellsClosed = 0;
    const fixtureErrors: unknown[] = [];
    const destination = path.join(temp, "D-echo");
    const forwardTarget = { host: "receipt.ssh-workbench.invalid", port: 30123 };
    const delivered: Buffer[] = [];
    let acknowledge!: () => void;
    const routed = new Promise<void>((resolve) => {
      acknowledge = resolve;
    });
    const echo = net.createServer({ allowHalfOpen: true }, (socket) => {
      const body = Buffer.alloc(32);
      let size = 0;
      socket.on("error", () => socket.destroy());
      socket.on("data", (fragment) => {
        if (size + fragment.length > body.length) return socket.destroy();
        fragment.copy(body, size);
        size += fragment.length;
        if (size !== body.length) return;
        delivered.push(body);
        socket.end(Buffer.concat([Buffer.from("HUHU-PROBE:"), body]), acknowledge);
      });
    });
    try {
      echo.listen(destination);
      await once(echo, "listening");
      const vault = path.join(temp, "vault");
      const device = path.join(temp, "device");
      await Promise.all([mkdir(path.join(vault, ".huhu"), { recursive: true }), mkdir(device)]);
      seedPluginPreferences(vault, { homecli: false, ssh: true });
      topology = await startWorkbenchTopology({
        D: {
          directTcpSocket: (host, port) =>
            host === forwardTarget.host && port === forwardTarget.port ? destination : undefined,
          onShellClose: () => {
            shellsClosed++;
          },
          waitWriteFile: () => wait(4),
          onInteractiveShell(channel) {
            shellsOpened++;
            channel.on("data", (bytes: Buffer) => {
              const command = bytes.toString("utf8");
              const size = stream.exec(command)?.[1];
              const id = probe.exec(command)?.[1];
              void (async () => {
                if (size) {
                  await emit(channel, 4096);
                  await Promise.race([routed, wait(1000)]);
                  await wait(30);
                  await emit(channel, Number(size) - 4096);
                }
                if (id) channel.write(`\nHUHU_PROBE_${id}\n`);
              })().catch((error: unknown) => {
                fixtureErrors.push(error);
              });
            });
          },
          onInteractiveExec(command, channel) {
            const size = stream.exec(command)?.[1];
            if (!size) return false;
            void emit(channel, Number(size))
              .then(() => {
                channel.exit(0);
                channel.end();
              })
              .catch((error: unknown) => {
                fixtureErrors.push(error);
              });
            return true;
          },
        },
      });
      for (let i = 0; i < 8; i++)
        topology.nodes[3]!.server.fs.files.set(`/home/test/entry-${String(i).padStart(5, "0")}`, Buffer.alloc(1));
      engine = await boot({
        vaultPath: vault,
        desktopUserData: device,
        moduleCredentialProtection: new TestProtection(device),
        create: true,
      });
      const endpoint = "http://127.0.0.1:" + engine.port;
      const client = new EngineClient({
        baseUrl: endpoint,
        host: { kind: "desktop", token: engine.rendererToken },
        vaultId: engine.vault.id,
      });
      expect(await client.call("plugins.list")).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: "homecli", runtimeState: "inactive" })]),
      );
      let hostId: string | undefined;
      for (const { name, host, port, user, password } of topology.nodes) {
        const result: { hostId: string } = await client.call(
          "ssh.hosts.configure",
          {
            name,
            host,
            port,
            user,
            authKind: "password",
            jumpHostIds: hostId ? [hostId] : [],
            expectedRevision: null,
            vaultPassphrase: "ssh-fixture-wrap",
            credentials: [{ action: "replace", purpose: "password", value: password }],
          },
          { write: true },
        );
        hostId = result.hostId;
      }
      const sha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: project, encoding: "utf8" }).trim();
      const configPath = path.join(temp, "config.json");
      await writeFile(
        configPath,
        JSON.stringify({
          endpoint,
          rendererToken: engine.rendererToken,
          hostId,
          fingerprints: topology.nodes.map(({ server }) => server.fingerprint),
          enginePid: process.pid,
          sha,
          label: "fixture",
          dir: "/home/test",
          dataRoot: temp,
          forwardTarget,
        }),
        { mode: 0o600 },
      );
      const evidence = process.env["HUHU_SSH_PERF_TEST_LOG"] ?? path.join(temp, "report.json");
      await exec(
        process.execPath,
        [path.join(project, "scripts/measure-ssh-workbench.mjs"), configPath, evidence, "--smoke"],
        { timeout: 80_000 },
      );
      const report = JSON.parse(await readFile(evidence, "utf8"));
      expect(report).toMatchObject({
        mode: "fake-smoke",
        stages: [
          {
            name: "connection",
            result: {
              first: {
                prompts: Array.from({ length: 4 }, (_, hop) => expect.objectContaining({ type: "trust", hop })),
              },
              runs: [expect.any(Object), expect.any(Object)],
              connectMs: { count: 2 },
            },
          },
          {
            name: "terminals-and-exec",
            result: {
              responseMs: { count: 3 },
              concurrentServices: {
                listedEntries: 8,
                listener: { port: expect.any(Number) },
                forward: { sentBytes: 32, receivedBytes: 43, receiptSha256: expect.stringMatching(/^[a-f\d]{64}$/u) },
              },
              exec: { truncated: true },
            },
          },
          {
            name: "sftp",
            result: {
              downloads: [{ bytes: 768 * 1024 }],
              uploads: [{ bytes: 768 * 1024 }],
              directory: { count: 8 },
              sha256: expect.stringMatching(/^[a-f\d]{64}$/),
            },
          },
        ],
        failures: [],
        cancel: expect.objectContaining({ ms: expect.any(Number) }),
        lifecycle: expect.arrayContaining([
          expect.objectContaining({ label: "disconnect+300ms" }),
          expect.objectContaining({ label: "cancel+300ms" }),
          expect.objectContaining({ label: "plugin-stop+300ms" }),
        ]),
      });
      expect(delivered).toHaveLength(1);
      const terminalStage = report.stages[1].result;
      const receipt = terminalStage.concurrentServices.forward;
      expect(receipt.completedAfterMs).toBeLessThan(terminalStage.pressureMs);
      expect(receipt.payloadSha256).toBe(createHash("sha256").update(delivered[0]!).digest("hex"));
      expect(receipt.receiptSha256).toBe(
        createHash("sha256").update("HUHU-PROBE:").update(delivered[0]!).digest("hex"),
      );
      expect(topology.forwards).toContainEqual({ from: "D", ...forwardTarget, allowed: true });
      await vi.waitFor(() => {
        for (const { server } of topology!.nodes) expect(server.closed()).toBe(server.conns.length);
        const sftp = topology!.nodes[3]!.server.sftpChannels();
        expect(sftp.opened).toBeGreaterThan(0);
        expect(sftp.closed).toBe(sftp.opened);
        expect(shellsOpened).toBeGreaterThanOrEqual(4);
        expect(shellsClosed).toBe(shellsOpened);
      });
      expect(fixtureErrors).toEqual([]);
    } finally {
      await engine?.shutdown();
      await topology?.close();
      await new Promise<void>((resolve) => echo.close(() => resolve()));
      await rm(temp, { recursive: true, force: true });
    }
  },
);
