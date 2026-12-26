import { fixtureEntry, writeWebFixture } from "../../../packages/kernel/test/fixtures/web-assets.js";
import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  WebBootstrapSchema,
  type AccessKeyCreateResult,
  type CapabilityResult,
  type PublicHostStatus,
} from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { WebSocket } from "ws";
import { boot } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { EngineClient } from "../../../packages/workbench/src/engine-client/client.js";
import type { FileSession } from "../src/shared/files.js";
import type { ConnectionStatus } from "../src/shared/trust.js";
import type { ForwardRule, ForwardRun } from "../src/shared/forwarding.js";
import { browserDownloads } from "../src/ui/client-file-download.js";
import { fixtureSocketPath, startWorkbenchTopology } from "./workbench-topology.js";

test(
  "invited Web creates a four-hop SSH route and uses its existing terminal, file and tunnel services",
  { timeout: 30_000 },
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), "huhu-web-ssh-"));
    const vaultPath = path.join(root, "vault");
    const webAssetsDir = path.join(root, "web");
    const device = path.join(root, "device");
    const destination = fixtureSocketPath(root, "destination");
    await Promise.all([mkdir(vaultPath), mkdir(webAssetsDir), mkdir(device)]);
    writeWebFixture(webAssetsDir, fixtureEntry("Workbench fixture"));
    const echo = net.createServer((socket) => socket.pipe(socket));
    echo.listen(destination);
    await once(echo, "listening");
    const topology = await startWorkbenchTopology({
      D: {
        onExec: (command) => (command === "pwd" ? { stdout: "/home/test\n" } : undefined),
        directTcpSocket: (host, port) => (host === "127.0.0.1" && port === 23456 ? destination : undefined),
      },
    });
    seedPluginPreferences(vaultPath, { ssh: true });
    const engine = await boot({
      vaultPath,
      webAssetsDir,
      desktopUserData: device,
      moduleCredentialProtection: new TestProtection(device),
      create: true,
    });
    let terminal: WebSocket | undefined;
    let tcp: net.Socket | undefined;
    const engineUrl = "http://127.0.0.1:" + engine.port;
    const raw = async <T = unknown>(
      base: string,
      headers: Record<string, string>,
      capability: string,
      input: object = {},
    ) => {
      const response = await fetch(base + "/api/v1/call", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ capability, input, requestId: randomUUID(), idempotencyKey: randomUUID() }),
      });
      expect(response.status, capability).toBe(200);
      return (await response.json()) as CapabilityResult<T>;
    };
    function data<T>(result: CapabilityResult<T>): T {
      if (!result.ok) throw new Error(result.error.code + ": " + result.error.message);
      return result.data;
    }
    const desktop = <T = unknown>(capability: string, input?: object) =>
      raw<T>(engineUrl, { authorization: "Bearer " + engine.rendererToken }, capability, input);
    try {
      const hostStatus = data(
        await desktop<PublicHostStatus>("host.configure", { enabled: true, bind: "127.0.0.1", port: 0 }),
      );
      if (hostStatus.state !== "running") throw new Error("公开 Host 未启动");
      const origin = `http://127.0.0.1:${hostStatus.port}`;
      const { token } = data(
        await desktop<AccessKeyCreateResult>("access.keys.create", { name: "SSH 测试", purpose: "web" }),
      );
      expect((await fetch(origin + "/api/v1/capabilities")).status).toBe(401);
      const joined = await fetch(origin + "/api/v1/session", {
        method: "POST",
        headers: { origin, authorization: "Bearer " + token },
      });
      expect(joined.status).toBe(204);
      const cookie = joined.headers.get("set-cookie")!.split(";")[0]!;
      const headers = { origin, cookie };
      const web = <T = unknown>(capability: string, input?: object) => raw<T>(origin, headers, capability, input);
      const discovery = (await (await fetch(origin + "/api/v1/capabilities?view=names", { headers })).json()) as {
        name: string;
      }[];
      expect(discovery.map(({ name }) => name)).toContain("ssh.hosts.configure");
      expect(discovery.map(({ name }) => name)).not.toContain("ssh.quickConnections.start");
      expect(await web("ssh.hosts.list")).toMatchObject({ ok: true, data: [] });
      let target = { hostId: "", revision: "" };
      let original = { name: "", host: "", port: 22, user: "", authKind: "password", jumpHostIds: [] as string[] };
      const hostIds: string[] = [];
      for (const node of topology.nodes) {
        original = {
          name: node.name,
          host: node.host,
          port: node.port,
          user: node.user,
          authKind: "password",
          jumpHostIds: target.hostId ? [target.hostId] : [],
        };
        target = data(
          await web<{ hostId: string; revision: string }>("ssh.hosts.configure", {
            ...original,
            expectedRevision: null,
            vaultPassphrase: "ssh-fixture-wrap",
            credentials: [{ purpose: "password", action: "replace", value: node.password }],
          }),
        );
        hostIds.push(target.hostId);
      }
      const { hostId, revision: expectedRevision } = target;
      const edit = { ...original, hostId, expectedRevision, credentials: [] };
      data(await desktop("ssh.hosts.configure", { ...edit, name: "D edited from desktop" }));
      expect(await web("ssh.hosts.configure", { ...edit, name: "Web stale draft" })).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT" },
      });
      expect(
        await web("ssh.hosts.configure", {
          ...original,
          expectedRevision: null,
          credentials: [],
          outboundProxy: { mode: "direct" },
        }),
      ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });

      const opening = web("ssh.connect", { hostId });
      const status = async () =>
        data(await web<ConnectionStatus[]>("ssh.connections.status")).find((entry) => entry.hostId === hostId);
      for (const [hop, node] of topology.nodes.entries()) {
        await expect
          .poll(async () => {
            const current = await status();
            return current?.state === "waiting" ? current.prompt.fingerprint : null;
          })
          .toBe(node.server.fingerprint);
        const current = await status();
        if (current?.state !== "waiting") throw new Error("SSH trust prompt not waiting");
        const { attemptId, prompt } = current;
        expect(prompt.hop).toBe(hop);
        expect(
          await web("ssh.hostKey.decide", { attemptId, hop, promptId: prompt.promptId, accept: true }),
        ).toMatchObject({ ok: true, data: { applied: true } });
      }
      data(await opening);
      expect(await status()).toMatchObject({
        state: "connected",
        route: hostIds.map((id) => expect.objectContaining({ id })),
      });
      expect(await web("ssh.exec.run", { hostId, command: "pwd" })).toMatchObject({
        ok: true,
        data: { state: "exited", exitCode: 0, stdout: { text: "/home/test\n" } },
      });

      const shell = data(await web<{ id: string }>("ssh.shells.open", { hostId }));
      terminal = new WebSocket(origin.replace("http:", "ws:") + "/ws/terminal/" + shell.id, { headers });
      const chunks: Buffer[] = [];
      terminal.on("message", (data, binary) => {
        if (binary) chunks.push(Buffer.from(data as Buffer));
      });
      await once(terminal, "open");
      terminal.send(Buffer.from("workbench-D\n"));
      await expect.poll(() => Buffer.concat(chunks).toString()).toContain("ECHO:workbench-D");

      const session = data(
        await web<FileSession>("ssh.fileSessions.open", { hostId, shellId: shell.id, attached: true }),
      );
      const { fileSessionId } = session;
      const remotePath = "/home/test/浏览器 D.bin";
      const payload = Buffer.from([0, 1, 255, 10]);
      const sha256 = createHash("sha256").update(payload).digest("hex");
      const { transferId } = data(
        await web<{ transferId: string }>("ssh.transfers.upload.start", {
          fileSessionId,
          remotePath,
          size: payload.length,
          intentKey: randomUUID(),
        }),
      );
      data(
        await web("ssh.transfers.upload.chunk", {
          transferId,
          offset: 0,
          dataBase64: payload.toString("base64"),
          sha256,
        }),
      );
      expect(await web("ssh.transfers.upload.complete", { transferId, size: payload.length, sha256 })).toMatchObject({
        ok: true,
        data: { sha256, size: payload.length },
      });
      expect(topology.nodes[3]!.server.fs.files.get(remotePath)).toEqual(payload);
      expect(
        await web("ssh.sftp.download", { fileSessionId, remotePath, localPath: path.join(vaultPath, "private") }),
      ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });

      const remote = topology.nodes[3]!.server;
      const large = Buffer.alloc(300 * 1024, 91);
      const largePath = "/home/test/多块.bin";
      remote.fs.files.set(largePath, large);
      const { vaultId, sessionId, generation, draftScopeId } = WebBootstrapSchema.parse(
        await (await fetch(`${origin}/api/v1/bootstrap`, { headers })).json(),
      );
      const client = new EngineClient(
        { baseUrl: origin, vaultId, host: { kind: "browser", sessionId, generation, draftScopeId } },
        (url, init) => {
          const sessionHeaders = new Headers(init?.headers);
          for (const [name, value] of Object.entries(headers)) sessionHeaders.set(name, value);
          return fetch(url, { ...init, headers: sessionHeaders });
        },
      );
      const chunksWritten: Uint8Array[] = [];
      const writer = {
        async write(bytes: Uint8Array) {
          chunksWritten.push(bytes);
        },
        close: vi.fn(async () => undefined),
        abort: vi.fn(async () => undefined),
      };
      vi.stubGlobal("window", { showSaveFilePicker: async () => ({ createWritable: async () => writer }) });
      try {
        const downloads = browserDownloads(client);
        await downloads.start(session, largePath, "多块.bin", large.length);
        const results = downloads.snapshot();
        expect(results, results[0]?.error).toMatchObject([{ state: "done", bytes: large.length }]);
        expect(chunksWritten.map(({ length }) => length)).toEqual([256 * 1024, 44 * 1024]);
        expect(Buffer.concat(chunksWritten)).toEqual(large);
        expect(writer.close).toHaveBeenCalledOnce();
        expect(writer.abort).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
      const { fileSessionId: copyId } = data(
        await web<{ fileSessionId: string }>("ssh.fileSessions.open", { fromFileSessionId: fileSessionId }),
      );
      const copy = { fileSessionId: copyId };
      await expect
        .poll(() => {
          const { opened, closed } = remote.sftpChannels();
          return opened - closed;
        })
        .toBe(0);
      const beforeDownload = remote.sftpChannels();
      const request = { ...copy, remotePath: largePath, transferId: randomUUID() };
      type Page = { dataBase64: string; nextOffset: number; revision: string; eof: boolean; fileSha256?: string };
      const first = data(await web<Page>("ssh.sftp.download", request));
      expect(first.eof).toBe(false);
      const rest = { ...request, offset: first.nextOffset, expectedRevision: first.revision };
      const last = data(await web<Page>("ssh.sftp.download", rest));
      expect(last).toMatchObject({ eof: true, fileSha256: createHash("sha256").update(large).digest("hex") });
      expect(Buffer.concat([Buffer.from(first.dataBase64, "base64"), Buffer.from(last.dataBase64, "base64")])).toEqual(
        large,
      );
      await expect
        .poll(remote.sftpChannels)
        .toEqual({ opened: beforeDownload.opened + 1, closed: beforeDownload.closed + 1 });

      const cancelled = { ...request, transferId: randomUUID() };
      expect(data(await web<Page>("ssh.sftp.download", cancelled)).eof).toBe(false);
      expect(remote.sftpChannels()).toEqual({ opened: beforeDownload.opened + 2, closed: beforeDownload.closed + 1 });
      expect(await web("ssh.sftp.cancel", { ...copy, transferId: cancelled.transferId })).toMatchObject({
        ok: true,
        data: { cancelled: true },
      });
      await expect
        .poll(remote.sftpChannels)
        .toEqual({ opened: beforeDownload.opened + 2, closed: beforeDownload.closed + 2 });
      expect(await web("ssh.sftp.download", { ...rest, transferId: cancelled.transferId })).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
      remote.fs.timestamps.set(largePath, 1_701_234_567);
      const changing = { ...request, transferId: randomUUID() };
      const old = data(await web<Page>("ssh.sftp.download", changing));
      remote.fs.files.set(largePath, Buffer.alloc(large.length, 37));
      expect(
        await web("ssh.sftp.download", { ...changing, offset: old.nextOffset, expectedRevision: old.revision }),
      ).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT", message: expect.stringContaining("整文件摘要不符") },
      });
      await expect
        .poll(remote.sftpChannels)
        .toEqual({ opened: beforeDownload.opened + 3, closed: beforeDownload.closed + 3 });
      data(await web("ssh.fileSessions.close", copy));

      const rule = data(
        await web<ForwardRule>("ssh.forwarding.rules.save", {
          hostId,
          mode: "local",
          name: "Web Engine listener",
          listenPort: 0,
          resume: false,
          target: { host: "127.0.0.1", port: 23456 },
        }),
      );
      const ref = { id: rule.id, expectedRevision: rule.revision };
      data(await web("ssh.forwarding.runs.start", ref));
      const read = async () =>
        data(await web<ForwardRun[]>("ssh.forwarding.runs.list")).find(({ ruleId }) => ruleId === rule.id);
      await expect.poll(async () => (await read())?.state).toBe("running");
      const running = await read();
      expect(running?.listener).toMatchObject({ device: "local", host: "127.0.0.1", port: expect.any(Number) });
      const port = running!.listener!.port;
      tcp = net.createConnection({ host: "127.0.0.1", port });
      await once(tcp, "connect");
      const received = once(tcp, "data");
      tcp.write(payload);
      expect((await received)[0]).toEqual(payload);
      data(await web("ssh.forwarding.runs.stop", ref));
      await expect.poll(async () => (await read())?.state).toBe("stopped");
      const stopped = net.createConnection({ host: "127.0.0.1", port });
      expect((await once(stopped, "error"))[0]).toMatchObject({ code: "ECONNREFUSED" });
      expect(topology.forwards.filter(({ from }) => from !== "D").map(({ from, allowed }) => [from, allowed])).toEqual([
        ["A", true],
        ["B", true],
        ["C", true],
      ]);
      expect(topology.forwards).toContainEqual({ from: "D", host: "127.0.0.1", port: 23456, allowed: true });

      data(await web("ssh.fileSessions.close", { fileSessionId, attached: true }));
      data(await web("ssh.shells.close", { id: shell.id }));
      data(await web("ssh.disconnect", { hostId }));
      await expect.poll(() => topology.nodes.map(({ server }) => server.closed())).toEqual([1, 1, 1, 1]);
    } finally {
      terminal?.terminate();
      tcp?.destroy();
      await engine.shutdown();
      await topology.close();
      await new Promise<void>((resolve) => echo.close(() => resolve()));
      await rm(root, { recursive: true, force: true });
    }
  },
);
