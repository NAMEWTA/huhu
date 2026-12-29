import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { EventEmitter } from "node:events";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Client } from "ssh2";
import { expect, test, vi } from "vitest";
import { sshCapabilityDescriptors as ssh } from "../src/engine/capabilities.js";
import { FileSessions } from "../src/engine/file-sessions.js";
import { SshManager } from "../src/engine/manager.js";
import { KnownHosts, knownHostRouteScope } from "../src/engine/known-hosts.js";
import { externalSshOwner } from "../src/engine/public-resources.js";
import { sshRequest } from "../src/engine/ssh-request.js";
import { workspaceTarget } from "../src/engine/workspace-target.js";
import { routeForHost } from "../src/shared/route.js";
import { ownedHosts } from "./owned-hosts.js";
import {
  createHosts,
  createReceipt,
  keyboardQuestion,
  keyboardReply,
  trustQuestion,
  trustReply,
  uploadRequests,
  workbenchLimits,
} from "./workbench-contract.js";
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
  const status = {
    hostId: trustReply.hostId,
    attemptId: trustReply.attemptId,
    routeRevision: trustReply.routeRevision,
  };
  expect(
    ssh.resourcesConnectionGet.output.parse({
      ...status,
      state: "waiting",
      prompt: { ...trustQuestion, promptRevision: trustReply.promptRevision },
    }),
  ).toMatchObject({ state: "waiting" });
  expect(ssh.resourcesTrustDecide.input.parse(trustReply)).toEqual(trustReply);
  expect(
    ssh.resourcesConnectionGet.output.parse({
      ...status,
      state: "keyboard",
      keyboard: { ...keyboardQuestion, promptRevision: keyboardReply.promptRevision },
    }),
  ).toMatchObject({ state: "keyboard" });
  expect(ssh.keyboardRespond.input.parse(keyboardReply)).toEqual(keyboardReply);
  expect(
    ssh.keyboardRespond.input.safeParse({
      ...keyboardReply,
      responses: ["x".repeat(workbenchLimits.keyboardAnswerChars + 1)],
    }).success,
  ).toBe(false);
  expect(
    ssh.keyboardRespond.input.safeParse({
      ...keyboardReply,
      responses: Array.from({ length: workbenchLimits.keyboardQuestions + 1 }, () => "x"),
    }).success,
  ).toBe(false);
  const file = {
    fileSessionId: uploadRequests.start.fileSessionId,
    remotePath: uploadRequests.start.remotePath,
    transferId: uploadRequests.chunk.transferId,
  };
  const upload = { ...file, intentKey: uploadRequests.start.intentKey };
  expect(
    ssh.sftpUpload.input.safeParse({
      ...upload,
      dataBase64: Buffer.alloc(workbenchLimits.fileChunkBytes).toString("base64"),
    }).success,
  ).toBe(true);
  expect(
    ssh.sftpUpload.input.safeParse({
      ...upload,
      dataBase64: Buffer.alloc(workbenchLimits.fileChunkBytes + 1).toString("base64"),
    }).success,
  ).toBe(false);
  expect(ssh.sftpDownload.input.safeParse({ ...file, limit: workbenchLimits.fileChunkBytes }).success).toBe(true);
  expect(ssh.sftpDownload.input.safeParse({ ...file, limit: workbenchLimits.fileChunkBytes + 1 }).success).toBe(false);
});

test("SSH recursive search and cancellation both require a search UUID", () => {
  const fileSessionId = uploadRequests.start.fileSessionId;
  const searchId = randomUUID();
  for (const [schema, fields] of [
    [ssh.fileSessionsSearch.input, { fileSessionId, path: "/home/test", query: "notes" }],
    [ssh.fileSessionsCancelSearch.input, { fileSessionId }],
  ] as const) {
    expect(schema.safeParse(fields).success).toBe(false);
    expect(schema.safeParse({ ...fields, searchId: "invalid" }).success).toBe(false);
    expect(schema.parse({ ...fields, searchId })).toEqual({ ...fields, searchId });
  }
});

test("SSH distinguishes workbench gates, tool opening and runtime owners", () => {
  expect(ssh.hostsConfigure).toMatchObject({
    desktopOnly: false,
    exposable: true,
    defaultExposed: false,
    resourceGuarded: "ssh.hosts",
  });
  expect(ssh.connect).toMatchObject({ exposable: true, defaultExposed: false, resourceGuarded: "ssh.hosts" });
  expect(ssh.authenticationAnswer).toMatchObject({ exposable: false, defaultExposed: false });
  expect(ssh.fileSessionsBindShell).toMatchObject({ desktopOnly: true, exposable: false, defaultExposed: false });
  expect(ssh.forwardRulesSave).toMatchObject({ exposable: true, defaultExposed: false, resourceGuarded: "ssh.hosts" });
  expect(ssh.forwardRulesSave.desktopOnly).toBeUndefined();
  expect(ssh.forwardRunsStart.desktopOnly).toBeUndefined();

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

test(
  "four fake SSH services verify each hop, stop on B failure and reclaim the chain after C cancellation",
  { timeout: 15000 },
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), "huhu-ssh-baseline-"));
    const topology = await startWorkbenchTopology({
      C: {
        keyboardRounds: [
          [
            { text: "Account", echo: true, answer: "fixture-c" },
            { text: "Recovery PIN", echo: false, answer: "543210" },
          ],
          [{ text: "OTP", echo: false, answer: "246810" }],
        ],
      },
      D: { onExec: (command) => (command === "echo fixture-d" ? { stdout: "fixture-d\n" } : undefined) },
    }).catch(async (error: unknown) => {
      await rm(root, { recursive: true, force: true });
      throw error;
    });
    const hosts = ownedHosts();
    const passwords = new Map<string, string>();
    const manager = new SshManager({
      hosts,
      knownHostsFile: path.join(root, "known_hosts"),
      auditDir: path.join(root, "audit"),
      decisionTimeoutMs: 1000,
      now: () => new Date(),
      withManagedAuth: async (host, connect) => {
        const password = passwords.get(host.id);
        if (password === undefined) throw new Error("Missing synthetic credential");
        await connect({ password });
      },
      publish: () => undefined,
    });
    const files = new FileSessions(manager);
    try {
      const saved = topology.nodes.map(({ name, host, port, user, password }, index, nodes) => {
        const jump = nodes[index - 1];
        const record = hosts.save({
          name,
          host,
          port,
          user,
          tags: [],
          jumpHostIds: jump ? ["host-" + jump.name] : [],
          id: "host-" + name,
          connectTimeoutSec: 5,
        });
        passwords.set(record.id, password);
        return record;
      });
      expect(topology.nodes.map(({ server }) => server.port > 0)).toEqual([true, false, false, false]);
      expect(new Set(topology.nodes.map(({ server }) => server.fingerprint)).size).toBe(workbenchLimits.routeNodes);

      const status = (id: string) => manager.connectionStatuses().find((item) => item.attemptId === id);
      const auth = async (attemptId: string, texts: string[]) => {
        await expect
          .poll(() => {
            const current = status(attemptId);
            return current?.state === "auth-waiting" && current.authPrompt.questions.map(({ text }) => text);
          })
          .toEqual(texts);
        const current = status(attemptId);
        if (current?.state !== "auth-waiting") throw new Error("Missing synthetic challenge");
        expect(current.authPrompt).toMatchObject({ hop: 2, server: { name: "C" } });
        return current.authPrompt;
      };
      const trust = async (attemptId: string, hop: number, name: string) => {
        const expected = topology.nodes.find((node) => node.name === name)?.server.fingerprint;
        let promptId = "";
        await expect
          .poll(() => {
            const current = status(attemptId);
            if (current?.state !== "waiting") return undefined;
            promptId = current.prompt.promptId;
            return current.prompt;
          })
          .toMatchObject({ hop, fingerprint: expected });
        expect(manager.decide(attemptId, hop, true, promptId)).toBe(true);
      };
      const d = saved.at(-1)!;
      const { attemptId: first } = manager.start(d.id);
      for (const [hop, name] of ["A", "B", "C"].entries()) await trust(first, hop, name);
      const round1 = await auth(first, ["Account", "Recovery PIN"]);
      expect(round1.questions.map(({ echo }) => echo)).toEqual([true, false]);
      expect(manager.decideAuthentication(first, 2, round1.promptId, ["fixture-c", "543210"])).toBe(true);
      const otp = await auth(first, ["OTP"]);
      expect(manager.decideAuthentication(first, 2, round1.promptId, ["fixture-c", "543210"])).toBe(false);
      expect(manager.decideAuthentication(first, 2, otp.promptId, ["246810"])).toBe(true);
      await trust(first, 3, "D");
      await expect.poll(() => manager.isConnected(d.id)).toBe(true);
      expect(await manager.exec(d.id, "echo fixture-d")).toMatchObject({
        stdout: { text: "fixture-d\n" },
        exitCode: 0,
      });
      expect(topology.forwards).toEqual(
        topology.nodes
          .slice(1)
          .map(({ host }, index) => ({ from: topology.nodes[index]!.name, host, port: 22, allowed: true })),
      );
      const terminal = await manager.openShell(d.id);
      const file = files.open({ hostId: d.id, shellId: terminal.id, attached: false });
      const lease = await manager.acquireForward(
        d.id,
        workspaceTarget(saved),
        new AbortController().signal,
        () => undefined,
      );
      expect(lease).toMatchObject({ id: file.connectionId, kind: "borrowed" });
      const closed = vi.fn();
      lease.client.once("close", closed);
      topology.nodes[1]!.server.conns[0]!.end();
      await expect.poll(() => topology.nodes.map(({ server }) => server.closed())).toEqual([1, 1, 1, 1]);
      expect(manager.shellInfo(terminal.id)?.state).toBe("ended");
      expect(files.get(file.fileSessionId).state).toBe("disconnected");
      expect(closed).toHaveBeenCalledOnce();
      lease.release();

      passwords.set(saved[1]!.id, "wrong fixture password");
      const { attemptId: wrong } = manager.start(d.id);
      await expect.poll(() => status(wrong)).toMatchObject({ state: "failed", hop: 1 });
      await expect.poll(() => topology.nodes.map(({ server }) => server.closed())).toEqual([2, 2, 1, 1]);
      expect(topology.nodes.map(({ server }) => server.conns.length)).toEqual([2, 2, 1, 1]);

      passwords.set(saved[1]!.id, topology.nodes[1]!.password);
      const { attemptId: cancelled } = manager.start(d.id);
      const unanswered = await auth(cancelled, ["Account", "Recovery PIN"]);
      expect(manager.decideAuthentication(cancelled, 2, unanswered.promptId, null, true)).toBe(true);
      expect(manager.decideAuthentication(cancelled, 2, unanswered.promptId, ["fixture-c", "543210"])).toBe(false);
      await expect.poll(() => topology.nodes.map(({ server }) => server.closed())).toEqual([3, 3, 2, 1]);
      expect(manager.isConnected(d.id)).toBe(false);

      const { attemptId: refused } = manager.start(d.id);
      const unwanted = await auth(refused, ["Account", "Recovery PIN"]);
      expect(manager.decideAuthentication(refused, 2, unwanted.promptId, null)).toBe(true);
      await expect.poll(() => status(refused)).toMatchObject({ state: "failed", hop: 2 });
      await expect.poll(() => topology.nodes.map(({ server }) => server.closed())).toEqual([4, 4, 3, 1]);

      const { attemptId: expired } = manager.start(d.id);
      const overdue = await auth(expired, ["Account", "Recovery PIN"]);
      await expect.poll(() => status(expired), { timeout: 3000 }).toMatchObject({ state: "failed", hop: 2 });
      expect(manager.decideAuthentication(expired, 2, overdue.promptId, ["fixture-c", "543210"])).toBe(false);
      await expect.poll(() => topology.nodes.map(({ server }) => server.closed())).toEqual([5, 5, 4, 1]);

      const shortRoute = hosts.save({ ...d, id: "host-shortcut", jumpHostIds: [saved[0]!.id] });
      const { attemptId } = manager.start(shortRoute.id);
      await expect.poll(() => status(attemptId)).toMatchObject({ state: "failed", hop: 1 });
      expect(topology.forwards.at(-1)).toEqual({ from: "A", host: d.host, port: 22, allowed: false });
      expect(topology.nodes.map(({ server }) => server.conns.length)).toEqual([6, 5, 4, 1]);
    } finally {
      files.dispose();
      manager.disposeAll();
      await topology.close();
      await rm(root, { recursive: true, force: true });
    }
  },
);

test("a forwarded stream that arrives after cancellation is destroyed", async () => {
  const wire = new EventEmitter() as Client;
  const cancel = new AbortController();
  const stream = { destroy: vi.fn() };
  let callback: ((error: Error | null, value: typeof stream) => void) | undefined;
  const result = sshRequest<typeof stream>(
    wire,
    cancel.signal,
    (done) => {
      callback = done;
    },
    (late) => late.destroy(),
  );
  cancel.abort();
  await expect(result).rejects.toMatchObject({ code: "SSH_TIMEOUT" });
  callback?.(null, stream);
  expect(stream.destroy).toHaveBeenCalledOnce();
  expect(wire.listenerCount("close")).toBe(0);
});

test("a private endpoint keeps independent host pins behind different jump routes", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-ssh-route-pins-"));
  try {
    const keys = new KnownHosts(path.join(root, "known_hosts"));
    const target = { id: "target", host: "internal.invalid", port: 22 };
    const first = knownHostRouteScope([{ id: "left", host: "left.invalid", port: 22 }, target], 1);
    const second = knownHostRouteScope([{ id: "right", host: "right.invalid", port: 22 }, target], 1);
    const leftKey = Buffer.from("synthetic left fingerprint");
    const rightKey = Buffer.from("synthetic right fingerprint");
    const keyType = "ssh-ed25519";
    const check = (key: Buffer, scope?: string) =>
      keys.check(target.host, target.port, keyType, key, new Date(), scope);
    const approve = (key: Buffer, scope?: string) =>
      keys.approve(target.host, target.port, keyType, key, true, new AbortController().signal, scope);
    await approve(leftKey, first);
    expect(check(rightKey, second).state).toBe("unknown");
    expect(check(rightKey, first)).toMatchObject({ state: "mismatch", recorded: [keys.list()[0]!.fingerprint] });
    await approve(rightKey, second);
    expect(check(leftKey, first).state).toBe("trusted");
    expect(check(rightKey, second).state).toBe("trusted");
    expect(check(rightKey).state).toBe("unknown");
    await keys.forget(keys.list().find(({ routeScope }) => routeScope === first)!);
    expect(check(leftKey, first).state).toBe("unknown");
    expect(check(rightKey, second).state).toBe("trusted");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
