import { seedPluginPreferences } from "../../engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult } from "@huhu/contracts";
import { boot } from "@huhu/engine";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test, vi } from "vitest";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { startWorkbenchTopology } from "../../../plugins/ssh/test/workbench-topology.js";
import type { ExecJobStatus } from "../../../plugins/ssh/src/engine/public-jobs.js";
import type { PublicProbeStatus } from "../../../plugins/ssh/src/engine/public-probes.js";
import type { ResourceHost } from "../../../plugins/ssh/src/engine/public-resources.js";
import type { ForwardMode, ForwardRule, ForwardRun } from "../../../plugins/ssh/src/shared/forwarding.js";
import type { ConnectionStatus } from "../../../plugins/ssh/src/shared/trust.js";
import { run } from "../src/main.js";

const capabilities = [
  "ssh.quickConnections.start",
  "ssh.quickConnections.status",
  "ssh.quickConnections.trust",
  "ssh.quickConnections.answer",
  "ssh.quickConnections.read",
  "ssh.quickConnections.write",
  "ssh.quickConnections.close",
  "ssh.hosts.configure",
  "ssh.hosts.list",
  "ssh.resources.host.get",
  "ssh.connect",
  "ssh.resources.connection.get",
  "ssh.resources.trust.decide",
  "ssh.disconnect",
  "ssh.jobs.prepare",
  "ssh.jobs.get",
  "ssh.jobs.start",
  "ssh.jobs.output.read",
  "ssh.shells.open",
  "ssh.shells.read",
  "ssh.shells.write",
  "ssh.shells.close",
  "ssh.fileSessions.open",
  "ssh.fileSessions.close",
  "ssh.sftp.upload",
  "ssh.sftp.download",
  "ssh.forwarding.rules.save",
  "ssh.forwarding.rules.list",
  "ssh.forwarding.rules.delete",
  "ssh.forwarding.runs.start",
  "ssh.forwarding.runs.list",
  "ssh.forwarding.runs.stop",
];
const tool = (name: string) => name.replaceAll(".", "_");
type Invoke = <T = unknown>(capability: string, input?: object) => Promise<CapabilityResult<T>>;
type Probe = ReturnType<typeof PublicProbeStatus.parse>;
type Job = ReturnType<typeof ExecJobStatus.parse>;

function use<T>(value: CapabilityResult<T>): T {
  if (!value.ok) {
    const issues = value.error.details?.issues;
    const paths = Array.isArray(issues) ? issues.map(({ path, code }) => ({ path, code })) : [];
    throw Error(value.error.code + ": " + value.error.message + (paths.length ? " " + JSON.stringify(paths) : ""));
  }
  return value.data;
}

async function readExactly(socket: net.Socket, size: number): Promise<Buffer> {
  const signal = AbortSignal.timeout(5000);
  for (;;) {
    const bytes = socket.read(size) as Buffer | null;
    if (bytes) return bytes;
    if (socket.destroyed || socket.readableEnded) throw Error("Fixture listener stopped before returning the payload");
    await once(socket, "readable", { signal });
  }
}

test.skipIf(process.platform === "win32").each(["CLI", "MCP"] as const)(
  "%s owns a granted four-hop SSH journey from configuration to fixed and automatic listeners",
  { timeout: 45_000 },
  async (entry) => {
    const root = await mkdtemp(path.join(tmpdir(), "huhu-ssh-journey-"));
    const vaultPath = path.join(root, "vault");
    const device = path.join(root, "device");
    const destination = path.join(root, "destination");
    await Promise.all([mkdir(path.join(vaultPath, ".huhu"), { recursive: true }), mkdir(device)]);
    seedPluginPreferences(vaultPath, { homecli: false, ssh: true, ...(entry === "MCP" && { mcp: true }) });
    const target = { host: "127.0.0.1", port: 34567 };
    const makeEcho = () => net.createServer((socket) => socket.pipe(socket));
    const fromD = makeEcho();
    const fromEngine = makeEcho();
    const sockets = new Set<net.Socket>();
    const closeEcho = (server: net.Server) => new Promise<void>((resolve) => server.close(() => resolve()));
    fromD.listen(destination);
    fromEngine.listen(0, target.host);
    await Promise.all([once(fromD, "listening"), once(fromEngine, "listening")]);
    const localTarget = { host: target.host, port: (fromEngine.address() as net.AddressInfo).port };
    const topology = await startWorkbenchTopology({
      D: {
        remoteForwarding: true,
        directTcpSocket: (host, port) => (host === target.host && port === target.port ? destination : undefined),
        onExec: (line) => (line === "pwd" ? { stdout: "/home/test\n" } : undefined),
      },
    });
    const engine = await boot({
      vaultPath,
      desktopUserData: device,
      moduleCredentialProtection: new TestProtection(device),
      create: true,
    });
    const client = new Client({ name: "granted-journey", version: "1" });
    const peer = new Client({ name: "distinct-session", version: "1" });
    try {
      const desktop: Invoke = async (capability, input = {}) =>
        engine.dispatcher.call("desktop", {
          capability,
          input,
          requestId: randomUUID(),
          idempotencyKey: randomUUID(),
        }) as Promise<CapabilityResult<never>>;
      expect(use(await desktop("plugins.list"))).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: "homecli", runtimeState: "inactive" })]),
      );
      const cli: Invoke = async (capability, input = {}) => {
        const output: string[] = [];
        await run(["call", capability, "--vault", vaultPath, "--json", "--input-json", JSON.stringify(input)], {
          out: (line) => output.push(line),
          err: (line) => {
            throw Error(line);
          },
        });
        return JSON.parse(output.join(""));
      };
      const mcp =
        (sdk: Client): Invoke =>
        async <T>(capability: string, input: object = {}) => {
          const result = await sdk.callTool({ name: tool(capability), arguments: input as Record<string, unknown> });
          if (!result.isError) return { ok: true, data: (result.structuredContent as { data: T }).data };
          return { ok: false, error: JSON.parse((result.content as { text: string }[])[0]!.text) };
        };
      let invoke: Invoke = cli;
      let subject = "cli";
      if (entry === "MCP") {
        use(await desktop("gateway.mcp.update", { enabled: true }));
        const { id, token } = use(
          await desktop<{ id: string; token: string }>("access.keys.create", {
            purpose: "tool",
            name: "Journey credential",
          }),
        );
        subject = "mcp:" + id;
        const endpoint = new URL("http://127.0.0.1:" + engine.port + "/mcp");
        const transport = () =>
          new StreamableHTTPClientTransport(endpoint, {
            requestInit: { headers: { authorization: "Bearer " + token } },
          });
        await client.connect(transport());
        await peer.connect(transport());
        invoke = mcp(client);
      }
      const set = async (resources: object, changes: { capability: string; exposed: boolean }[] = []) => {
        const { revision, catalogRevision } = use(
          await desktop<{ revision: number; catalogRevision: string }>("gateway.policy.preview", {
            resources,
            changes,
          }),
        );
        use(
          await desktop("gateway.policy.update", { expectedRevision: revision, catalogRevision, resources, changes }),
        );
      };
      const scope = { scopeId: "scope-sshjourney", projectId: "ssh-fixture" };
      use(
        await desktop("knowledge.policy.update", {
          expectedRevision: "r0",
          grants: [{ subject, scope, purposes: ["recall"] }],
        }),
      );
      await set(
        { "ssh.hosts": [], "knowledge.scopes": [scope.scopeId] },
        capabilities.map((capability) => ({ capability, exposed: true })),
      );
      const create = (node: (typeof topology.nodes)[number], jump?: ResourceHost) => ({
        name: node.name,
        host: node.host,
        port: node.port,
        user: node.user,
        authKind: "password",
        expectedRevision: null,
        intentKey: randomUUID(),
        jumpHostIds: jump ? [jump.hostId] : [],
        ...(jump && { jumpRouteRevision: jump.routeRevision }),
        credentials: [{ purpose: "password", action: "replace", value: node.password }],
      });
      const initialized = use(
        await desktop<{ hostId: string; revision: string }>("ssh.hosts.configure", {
          name: "initialization",
          host: "127.0.0.1",
          user: "fixture",
          authKind: "password",
          expectedRevision: null,
          credentials: [{ purpose: "password", action: "replace", value: "fixture" }],
          vaultPassphrase: "ssh-fixture-wrap",
        }),
      );
      use(await desktop("ssh.hosts.remove", { hostId: initialized.hostId, expectedRevision: initialized.revision }));
      expect(await invoke("ssh.hosts.configure", create(topology.nodes[0]!))).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      });
      await set({ "ssh.management": [{ subject, expiresOn: null }] });
      if (entry === "MCP")
        expect((await client.listTools()).tools).toEqual(
          expect.arrayContaining(
            capabilities.map((name) =>
              expect.objectContaining({ name: tool(name), inputSchema: expect.objectContaining({ type: "object" }) }),
            ),
          ),
        );
      expect(use(await invoke("ssh.hosts.list"))).toEqual([]);
      const first = topology.nodes[0]!;
      const transient = { id: randomUUID(), endpoint: first.user + "@127.0.0.1:" + first.port };
      const quick = await invoke("ssh.quickConnections.start", transient);
      expect(quick).toMatchObject({ ok: true, data: { hostId: expect.any(String) } });
      expect(await invoke("ssh.quickConnections.start", transient)).toEqual(quick);
      if (entry === "MCP")
        expect(await mcp(peer)("ssh.quickConnections.status", { id: transient.id })).toMatchObject({
          ok: false,
          error: { code: "NOT_FOUND" },
        });
      const temporary = async () =>
        use(
          await invoke<{ status: ConnectionStatus; shellId?: string } | null>("ssh.quickConnections.status", {
            id: transient.id,
          }),
        );
      await expect.poll(async () => (await temporary())?.status.state).toBe("waiting");
      const pending = (await temporary())?.status;
      if (pending?.state !== "waiting") throw Error("No transient trust prompt");
      const { hop, promptId, fingerprint } = pending.prompt;
      expect(fingerprint).toBe(first.server.fingerprint);
      expect(
        use(await invoke("ssh.quickConnections.trust", { id: transient.id, hop, promptId, fingerprint, accept: true })),
      ).toEqual({ applied: true });
      await expect.poll(async () => (await temporary())?.status.state).toBe("auth-waiting");
      const auth = (await temporary())?.status;
      if (auth?.state !== "auth-waiting") throw Error("No transient authentication prompt");
      expect(
        use(
          await invoke("ssh.quickConnections.answer", {
            id: transient.id,
            hop: auth.authPrompt.hop,
            promptId: auth.authPrompt.promptId,
            answers: [first.password],
          }),
        ),
      ).toEqual({ applied: true });
      await expect.poll(temporary).toMatchObject({ status: { state: "connected" }, shellId: expect.any(String) });
      const bytes = Buffer.from("temporary-A\n");
      const write = { id: transient.id, dataBase64: bytes.toString("base64"), intentKey: randomUUID() };
      expect(use(await invoke("ssh.quickConnections.write", write))).toEqual({ bytes: bytes.length });
      expect(use(await invoke("ssh.quickConnections.write", write))).toEqual({ bytes: bytes.length });
      await expect
        .poll(async () => use(await invoke<{ text: string }>("ssh.quickConnections.read", { id: transient.id })).text)
        .toContain("ECHO:temporary-A");
      expect(use(await invoke("ssh.quickConnections.close", { id: transient.id }))).toEqual({ closed: true });
      expect(await invoke("ssh.quickConnections.start", transient)).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      expect(use(await invoke("ssh.hosts.list"))).toEqual([]);
      await expect.poll(() => first.server.closed()).toBe(1);
      const saved: ResourceHost[] = [];
      for (const node of topology.nodes) {
        const input = create(node, saved.at(-1));
        const reply = await invoke<{ hostId: string; revision: string }>("ssh.hosts.configure", input);
        const { hostId } = use(reply);
        expect(await invoke("ssh.hosts.configure", input)).toEqual(reply);
        saved.push(use(await invoke<ResourceHost>("ssh.resources.host.get", { hostId })));
      }
      const selected = saved.at(-1)!;
      expect(selected.route.map(({ hostId }) => hostId)).toEqual(saved.map(({ hostId }) => hostId));
      const route = { hostId: selected.hostId, routeRevision: selected.routeRevision };
      const done = async (attemptId: string) => {
        const answered: string[] = [];
        let waitOn: string | undefined;
        await vi.waitFor(
          async () => {
            const state = use(await invoke<Probe>("ssh.resources.connection.get", { hostId: route.hostId, attemptId }));
            if (state.state === "waiting" && state.prompt.promptId !== waitOn) {
              const { prompt } = state;
              const node = topology.nodes[prompt.hop]!;
              expect(prompt.fingerprint).toBe(node.server.fingerprint);
              expect(prompt.serverHostId).toBe(saved[prompt.hop]?.hostId);
              use(await invoke("ssh.resources.trust.decide", { ...route, attemptId, ...prompt, accept: true }));
              waitOn = prompt.promptId;
              answered.push(prompt.serverHostId);
              throw Error("Fixture answered the current hop, waiting for the next state");
            }
            expect(state.state).toBe("connected");
          },
          { timeout: 10000, interval: 30 },
        );
        return answered;
      };
      const connectionInput = { ...route, intentKey: randomUUID() };
      const { attemptId } = use(await invoke<{ attemptId: string }>("ssh.connect", connectionInput));
      expect(await invoke("ssh.connect", connectionInput)).toMatchObject({ ok: true, data: { attemptId } });
      expect(await done(attemptId)).toEqual(saved.map(({ hostId }) => hostId));
      const connection = { ...route, attemptId };

      const { shellId } = use(
        await invoke<{ shellId: string }>("ssh.shells.open", { ...connection, intentKey: randomUUID() }),
      );
      use(
        await invoke("ssh.shells.write", {
          shellId,
          intentKey: randomUUID(),
          dataBase64: Buffer.from("journey-D\n").toString("base64"),
        }),
      );
      await expect
        .poll(async () => use(await invoke<{ text: string }>("ssh.shells.read", { shellId, cursor: 0 })).text)
        .toContain("ECHO:journey-D");
      const { fileSessionId } = use(
        await invoke<{ fileSessionId: string }>("ssh.fileSessions.open", {
          ...connection,
          shellId,
          intentKey: randomUUID(),
        }),
      );
      const payload = Buffer.from([0, 255, 17]);
      const remotePath = "/home/test/主流程.bin";
      use(
        await invoke("ssh.sftp.upload", {
          fileSessionId,
          remotePath,
          dataBase64: payload.toString("base64"),
          transferId: randomUUID(),
          intentKey: randomUUID(),
        }),
      );
      expect(
        use(await invoke("ssh.sftp.download", { fileSessionId, remotePath, transferId: randomUUID() })),
      ).toMatchObject({ dataBase64: payload.toString("base64"), eof: true });
      expect(topology.nodes[3]!.server.fs.files.get(remotePath)).toEqual(payload);

      const { jobId } = use(
        await invoke<{ jobId: string }>("ssh.jobs.prepare", { ...route, command: "pwd", intentKey: randomUUID() }),
      );
      if (entry === "MCP")
        expect(await mcp(peer)("ssh.jobs.get", { jobId })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
      const job = async () => use(await invoke<Job>("ssh.jobs.get", { jobId }));
      let ready: Job | undefined;
      await vi.waitFor(
        async () => {
          ready = await job();
          if ("attemptId" in ready && ready.attemptId && ready.state === "connecting") {
            const jobAttempt = ready.attemptId;
            const state = use(
              await invoke<Probe>("ssh.resources.connection.get", { hostId: route.hostId, attemptId: jobAttempt }),
            );
            if (state.state === "waiting")
              use(
                await invoke("ssh.resources.trust.decide", {
                  ...route,
                  attemptId: jobAttempt,
                  ...state.prompt,
                  accept: true,
                }),
              );
          }
          expect(ready.state).toBe("ready");
        },
        { timeout: 10000, interval: 40 },
      );
      if (!ready || !("sessionId" in ready)) throw Error("Job has no confirmed session");
      use(await invoke("ssh.jobs.start", { ...route, jobId, sessionId: ready.sessionId }));
      await expect.poll(async () => (await job()).state).toBe("exited");
      expect(use(await invoke("ssh.jobs.output.read", { jobId, stream: "stdout" }))).toMatchObject({
        text: "/home/test\n",
      });

      const reserved = net.createServer();
      reserved.listen(0, target.host);
      await once(reserved, "listening");
      const fixed = (reserved.address() as net.AddressInfo).port;
      await closeEcho(reserved);
      const dial = async (port: number) => {
        const socket = net.createConnection({ host: target.host, port });
        sockets.add(socket);
        socket.on("error", () => socket.destroy());
        await once(socket, "connect", { signal: AbortSignal.timeout(5000) });
        return socket;
      };
      for (const mode of ["local", "remote", "socks5", "http-connect"] as const satisfies readonly ForwardMode[]) {
        const draft = {
          hostId: route.hostId,
          mode,
          name: "External " + mode,
          listenPort: mode === "local" ? fixed : 0,
          resume: false,
          bindings: [route],
          intentKey: randomUUID(),
          ...(mode === "local" || mode === "remote" ? { target: mode === "local" ? target : localTarget } : {}),
        };
        const created = use(await invoke<{ id: string; revision: string }>("ssh.forwarding.rules.save", draft));
        const original = { id: created.id, expectedRevision: created.revision };
        const input = { ...connection, ...original, intentKey: randomUUID() };
        const listening = use(await invoke<ForwardRun>("ssh.forwarding.runs.start", input));
        const listener = listening.listener!;
        expect(listener.port).toBeGreaterThan(0);
        if (mode === "local") expect(listener.port).toBe(fixed);
        if (mode === "remote") expect(listener).toMatchObject({ device: "remote", requestedPort: 0 });
        expect(await invoke("ssh.forwarding.runs.start", input)).toMatchObject({
          ok: true,
          data: { id: listening.id },
        });
        expect(
          await invoke("ssh.forwarding.rules.save", {
            ...draft,
            previous: original,
            listenPort: 0,
            intentKey: randomUUID(),
          }),
        ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
        const socket = await dial(listener.port);
        if (mode === "socks5") {
          socket.write(Buffer.from([5, 1, 0]));
          expect(await readExactly(socket, 2)).toEqual(Buffer.from([5, 0]));
          socket.write(Buffer.from([5, 1, 0, 1, 127, 0, 0, 1, target.port >>> 8, target.port & 255]));
          expect((await readExactly(socket, 10))[1]).toBe(0);
        } else if (mode === "http-connect") {
          const authority = target.host + ":" + target.port;
          socket.write("CONNECT " + authority + " HTTP/1.1\r\nHost: " + authority + "\r\n\r\n");
          const header = Buffer.from("HTTP/1.1 200 Connection Established\r\n\r\n");
          expect(await readExactly(socket, header.length)).toEqual(header);
        }
        socket.write(payload);
        expect(await readExactly(socket, payload.length)).toEqual(payload);
        use(await invoke("ssh.forwarding.runs.stop", { ...original, runId: listening.id, intentKey: randomUUID() }));
        await expect(dial(listener.port)).rejects.toMatchObject({ code: "ECONNREFUSED" });
        const changed = {
          ...draft,
          previous: original,
          listenPort: mode === "local" ? 0 : fixed,
          intentKey: randomUUID(),
        };
        const edited = use(await invoke<{ id: string; revision: string }>("ssh.forwarding.rules.save", changed));
        expect(await invoke("ssh.forwarding.rules.save", changed)).toMatchObject({ ok: true, data: edited });
        expect(await invoke("ssh.forwarding.rules.save", { ...changed, intentKey: randomUUID() })).toMatchObject({
          ok: false,
          error: { code: "VERSION_CONFLICT" },
        });
        expect(
          use(await invoke<ForwardRule[]>("ssh.forwarding.rules.list")).find(({ id }) => id === edited.id),
        ).toMatchObject({ listenPort: changed.listenPort });
        use(
          await invoke("ssh.forwarding.rules.delete", {
            id: edited.id,
            expectedRevision: edited.revision,
            bindings: [route],
            intentKey: randomUUID(),
          }),
        );
      }
      expect(use(await invoke("ssh.forwarding.rules.list"))).toEqual([]);
      expect(topology.forwards.filter(({ from }) => from !== "D").every(({ allowed }) => allowed)).toBe(true);
      expect(topology.forwards.filter(({ from }) => from === "D")).toHaveLength(3);
      const lease = use(
        await invoke<{ id: string; revision: string }>("ssh.forwarding.rules.save", {
          hostId: route.hostId,
          mode: "local",
          name: "Fixed lease",
          listenPort: fixed,
          target,
          bindings: [route],
          resume: false,
          intentKey: randomUUID(),
        }),
      );
      const ruleRef = { id: lease.id, expectedRevision: lease.revision };
      const startLease = { ...connection, ...ruleRef, intentKey: randomUUID() };
      expect(use(await invoke<ForwardRun>("ssh.forwarding.runs.start", startLease)).listener?.port).toBe(fixed);
      const selectedHosts = saved.map(({ hostId }) => hostId);
      await set({ "ssh.hosts": selectedHosts });
      await set({ "ssh.management": [] });
      await expect
        .poll(async () => {
          try {
            (await dial(fixed)).destroy();
            return false;
          } catch (error) {
            return (error as NodeJS.ErrnoException).code === "ECONNREFUSED";
          }
        })
        .toBe(true);
      expect(await invoke("ssh.forwarding.runs.start", startLease)).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      });
      expect(use(await desktop("gateway.get"))).toMatchObject({
        toolAccess: {
          resources: {
            "ssh.hosts": expect.arrayContaining(selectedHosts),
            "knowledge.scopes": [scope.scopeId],
            "ssh.management": [],
          },
        },
      });
      expect(await invoke("ssh.resources.host.get", { hostId: route.hostId })).toMatchObject({ ok: true });
      use(await invoke("ssh.forwarding.rules.delete", { ...ruleRef, bindings: [route], intentKey: randomUUID() }));
      use(await invoke("ssh.fileSessions.close", { fileSessionId, intentKey: randomUUID() }));
      use(await invoke("ssh.shells.close", { shellId, intentKey: randomUUID() }));
      use(await invoke("ssh.disconnect", connection));
      expect(await invoke("ssh.hosts.configure", create(topology.nodes[0]!))).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      });
    } finally {
      for (const socket of sockets) socket.destroy();
      await Promise.all([client.close(), peer.close()]);
      await engine.shutdown();
      await topology.close();
      await Promise.all([closeEcho(fromD), closeEcho(fromEngine)]);
      await rm(root, { recursive: true, force: true });
    }
  },
);
