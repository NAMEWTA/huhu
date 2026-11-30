import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { sshCapabilityDescriptors as ssh } from "../src/engine/capabilities.js";
import { SshManager } from "../src/engine/manager.js";
import { externalSshOwner } from "../src/engine/public-resources.js";
import { routeForHost } from "../src/shared/route.js";
import { ownedHosts } from "./owned-hosts.js";
import { createHosts, createReceipt, keyboardQuestion, keyboardReply, trustQuestion, trustReply, uploadRequests, workbenchLimits } from "./workbench-contract.js";
import { startWorkbenchTopology } from "./workbench-topology.js";

test("the baseline schemas accept the create and challenge fixtures and enforce published byte limits", () => {
  const hosts = createHosts.map((host) => ssh.hostsConfigure.input.parse(host));
  expect(hosts.map(({ port, jumpHostIds }) => [port, jumpHostIds.length])).toEqual([
    [22, 0],
    [22, 1],
    [22, 1],
    [22, 1],
  ]);
  expect(ssh.hostsConfigure.input.safeParse({ ...hosts[0], jumpHostIds: ["first", "second"] }).success).toBe(false);
  expect(ssh.hostsConfigure.output.parse(createReceipt)).toEqual(createReceipt);
  const status = { hostId: trustReply.hostId, attemptId: trustReply.attemptId, routeRevision: trustReply.routeRevision };
  expect(ssh.resourcesConnectionGet.output.parse({ ...status, state: "waiting", prompt: { ...trustQuestion, promptRevision: trustReply.promptRevision } })).toMatchObject({ state: "waiting" });
  expect(ssh.resourcesTrustDecide.input.parse(trustReply)).toEqual(trustReply);
  expect(ssh.resourcesConnectionGet.output.parse({ ...status, state: "keyboard", keyboard: { ...keyboardQuestion, promptRevision: keyboardReply.promptRevision } })).toMatchObject({ state: "keyboard" });
  expect(ssh.keyboardRespond.input.parse(keyboardReply)).toEqual(keyboardReply);
  expect(ssh.keyboardRespond.input.safeParse({ ...keyboardReply, responses: ["x".repeat(workbenchLimits.keyboardAnswerChars + 1)] }).success).toBe(false);
  expect(ssh.keyboardRespond.input.safeParse({ ...keyboardReply, responses: Array.from({ length: workbenchLimits.keyboardQuestions + 1 }, () => "x") }).success).toBe(false);
  const file = { fileSessionId: uploadRequests.start.fileSessionId, remotePath: uploadRequests.start.remotePath, transferId: uploadRequests.chunk.transferId };
  const upload = { ...file, intentKey: uploadRequests.start.intentKey };
  expect(ssh.sftpUpload.input.safeParse({ ...upload, dataBase64: Buffer.alloc(workbenchLimits.fileChunkBytes).toString("base64") }).success).toBe(true);
  expect(ssh.sftpUpload.input.safeParse({ ...upload, dataBase64: Buffer.alloc(workbenchLimits.fileChunkBytes + 1).toString("base64") }).success).toBe(false);
  expect(ssh.sftpDownload.input.safeParse({ ...file, limit: workbenchLimits.fileChunkBytes }).success).toBe(true);
  expect(ssh.sftpDownload.input.safeParse({ ...file, limit: workbenchLimits.fileChunkBytes + 1 }).success).toBe(false);
});

test("SSH distinguishes workbench gates, tool opening and runtime owners", () => {
  expect(ssh.hostsConfigure).toMatchObject({ desktopOnly: true, exposable: true, defaultExposed: false, resourceGuarded: "ssh.hosts" });
  expect(ssh.connect).toMatchObject({ exposable: true, defaultExposed: false, resourceGuarded: "ssh.hosts" });
  expect(ssh.authenticationAnswer).toMatchObject({ exposable: false, defaultExposed: false });
  expect(ssh.forwardRulesSave).toMatchObject({ desktopOnly: true, exposable: true, defaultExposed: false, resourceGuarded: "ssh.hosts" });
  expect(ssh.forwardRunsStart.desktopOnly).toBeUndefined(); // Its handler, rather than this flag, rejects invited Web.

  const context = { signal: AbortSignal.timeout(1000), requestId: "baseline" };
  const first = externalSshOwner({ ...context, caller: "http", subject: "credential/session-one" });
  const second = externalSshOwner({ ...context, caller: "http", subject: "credential/session-two" });
  expect(first).not.toBe(second);
  expect(() => externalSshOwner({ ...context, caller: "http", subject: "http" })).toThrow();
  expect(() => externalSshOwner({ ...context, caller: "web:invited", subject: "web:invited" })).toThrow();
});

test("the route resolver accepts a four-node chain and rejects missing hops and cycles", () => {
  const nodes = new Map(
    Array.from({ length: workbenchLimits.routeNodes }, (_, index) => {
      const id = String(index);
      return [id, { id, jumpHostIds: index === 0 ? [] : [String(index - 1)] }] as const;
    }),
  );
  expect(routeForHost(nodes, "3").map(({ id }) => id)).toEqual(["0", "1", "2", "3"]);
  expect(() => routeForHost(nodes, "missing")).toThrow();
  nodes.get("0")?.jumpHostIds.push("3");
  expect(() => routeForHost(nodes, "3")).toThrow();
});

test.skipIf(process.platform === "win32")("four fake SSH services accept only the next hop and reclaim the chain", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-ssh-baseline-"));
  const topology = await startWorkbenchTopology({ D: { onExec: (command) => (command === "echo fixture-d" ? { stdout: "fixture-d\n" } : undefined) } }).catch(async (error: unknown) => {
    await rm(root, { recursive: true, force: true });
    throw error;
  });
  const hosts = ownedHosts();
  const passwords = new Map<string, string>();
  const manager = new SshManager({
    hosts,
    knownHostsFile: path.join(root, "known_hosts"),
    auditDir: path.join(root, "audit"),
    now: () => new Date(),
    withManagedAuth: async (host, connect) => {
      const password = passwords.get(host.id);
      if (password === undefined) throw new Error("Missing synthetic credential");
      await connect({ password });
    },
    publish: () => undefined,
  });
  try {
    const saved = topology.nodes.map(({ name, host, port, user, password }, index, nodes) => {
      const jump = nodes[index - 1];
      const record = hosts.save({ name, host, port, user, tags: [], jumpHostIds: jump ? ["host-" + jump.name] : [], id: "host-" + name, connectTimeoutSec: 5 });
      passwords.set(record.id, password);
      return record;
    });
    expect(topology.nodes.map(({ server }) => server.port > 0)).toEqual([true, false, false, false]);
    expect(new Set(topology.nodes.map(({ server }) => server.fingerprint)).size).toBe(workbenchLimits.routeNodes);

    const connect = async (hostId: string, names: string[]) => {
      const { attemptId } = manager.start(hostId);
      for (const [hop, name] of names.entries()) {
        const expected = topology.nodes.find((node) => node.name === name)?.server.fingerprint;
        let promptId = "";
        await expect
          .poll(() => {
            const status = manager.connectionStatuses().find((item) => item.attemptId === attemptId);
            if (status?.state !== "waiting") return undefined;
            promptId = status.prompt.promptId;
            return status.prompt;
          })
          .toMatchObject({ hop, fingerprint: expected });
        expect(manager.decide(attemptId, hop, true, promptId, false)).toBe(true);
      }
      return attemptId;
    };
    const d = saved.at(-1)!;
    await connect(d.id, ["A", "B", "C", "D"]);
    await expect.poll(() => manager.isConnected(d.id)).toBe(true);
    expect(await manager.exec(d.id, "echo fixture-d")).toMatchObject({ stdout: { text: "fixture-d\n" }, exitCode: 0 });
    expect(topology.forwards).toEqual(topology.nodes.slice(1).map(({ host }, index) => ({ from: topology.nodes[index]!.name, host, port: 22, allowed: true })));
    manager.disconnect(d.id);
    await expect.poll(() => topology.nodes.map(({ server }) => server.closed())).toEqual([1, 1, 1, 1]);

    const shortRoute = hosts.save({ ...d, id: "host-shortcut", jumpHostIds: [saved[0]!.id] });
    const attemptId = await connect(shortRoute.id, ["A"]);
    await expect.poll(() => manager.connectionStatuses().find((status) => status.attemptId === attemptId)?.state).toBe("failed");
    expect(topology.forwards.at(-1)).toEqual({ from: "A", host: d.host, port: 22, allowed: false });
    expect(topology.nodes.map(({ server }) => server.conns.length)).toEqual([2, 1, 1, 1]);
  } finally {
    manager.disposeAll();
    await topology.close();
    await rm(root, { recursive: true, force: true });
  }
});
