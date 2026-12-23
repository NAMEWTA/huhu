import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { PlanRef, OwnedAutomationPlan } from "@huhu/contracts";
import { expect, test, vi } from "vitest";
import { boot } from "../../../apps/engine/src/boot.js";
import { TestProtection } from "../../../packages/kernel/test/fixtures/credentials.js";
import { EngineClient } from "../../../packages/workbench/src/engine-client/client.js";
import { LINUX_SAMPLE, PLATFORM_COMMAND, WINDOWS_SAMPLE } from "../src/engine/monitor-sample.js";
import { CONTAINER_LIST, IMAGE_LIST, PROCESS_LIST } from "../src/engine/monitor-tools.js";
import type {
  MonitorPanel,
  MonitorPanelRun,
  MonitorSession,
  MonitorTool,
  MonitorToolResult,
  SaveMonitorPanel,
} from "../src/shared/monitoring.js";
import type { ConnectionStatus, HostKeyPrompt } from "../src/shared/trust.js";
import { startFakeSsh, type FakeSshOptions } from "./fake-server.js";

const wait = { timeout: 7500, interval: 30 };
const opts = { write: true };
const windows = {
  cpu: 25,
  memory: { total: 8192, available: 2048 },
  disk: { mount: "C:", total: 40960, available: 12288 },
  network: { received: 35, sent: 12 },
  uptimeSec: 120,
};

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-monitor-fixture-"));
  const vaultPath = path.join(root, "vault");
  const desktopUserData = path.join(root, "desktop");
  await Promise.all([mkdir(vaultPath), mkdir(desktopUserData)]);
  const servers: Awaited<ReturnType<typeof startFakeSsh>>[] = [];
  seedPluginPreferences(vaultPath, { ssh: true });
  const open = (create: boolean) =>
    boot({ vaultPath, desktopUserData, moduleCredentialProtection: new TestProtection(desktopUserData), create });
  let engine = await open(true);
  const clientFor = () =>
    new EngineClient({
      baseUrl: `http://127.0.0.1:${engine.port}`,
      host: { kind: "desktop", token: engine.rendererToken },
      vaultId: engine.vault.id,
    });
  return {
    client: clientFor(),
    webCall: (capability: string, input: unknown = {}) =>
      engine.dispatcher.call("web:monitor-fixture", {
        capability,
        input,
        requestId: randomUUID(),
        idempotencyKey: randomUUID(),
      }),
    async host(
      name: string,
      platform: "linux" | "windows",
      tools?: FakeSshOptions["onExec"],
      interactive?: FakeSshOptions["onInteractiveExec"],
    ) {
      let reads = 0;
      let denied = false;
      const server = await startFakeSsh({
        ...(interactive && { onInteractiveExec: interactive }),
        onExec(command) {
          if (command === PLATFORM_COMMAND)
            return platform === "linux" ? { stdout: "Linux" } : { stderr: "command not found", code: 127 };
          const reply = tools?.(command);
          if (reply || command !== (platform === "linux" ? LINUX_SAMPLE : WINDOWS_SAMPLE)) return reply;
          reads++;
          if (denied) return { stdout: "denied" };
          const linux = `cpu ${readCount(25)} ${readCount(100)}\ncpu0 ${readCount(20)} ${readCount(40)}\ncpu1 100 ${readCount(60)}\niface eth0 ${readCount(80)} ${readCount(50)}\niface reset0 ${100 - reads} ${100 - reads}\nmemory 8192 4096\nuptime 3600\nload 1.25\nnet ${readCount(80)} ${readCount(50)}\ndisk 40960 20480\n`;
          return { stdout: platform === "linux" ? linux : JSON.stringify(windows) };
          function readCount(unit: number) {
            return (reads + 10) * unit;
          }
        },
      });
      servers.push(server);
      const saved = await clientFor().call<{ hostId: string }>(
        "ssh.hosts.configure",
        {
          name,
          host: "127.0.0.1",
          port: server.port,
          user: "fixture",
          authKind: "password",
          expectedRevision: null,
          vaultPassphrase: "ssh-fixture-wrap",
          credentials: [{ purpose: "password", action: "replace", value: "pw" }],
        },
        opts,
      );
      return {
        id: saved.hostId,
        server,
        reads: () => reads,
        deny: (value: boolean) => {
          denied = value;
        },
      };
    },
    async reopen() {
      await engine.shutdown();
      engine = await open(false);
      return clientFor();
    },
    async close() {
      await engine.shutdown();
      await Promise.all(servers.map((server) => server.close()));
      await rm(root, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}

async function approve(client: EngineClient, prompt: HostKeyPrompt) {
  const { attemptId, promptId, hop } = prompt;
  expect(
    await client.call("ssh.hostKey.decide", { attemptId, promptId, hop, accept: true, remember: true }, opts),
  ).toEqual({ applied: true });
}

async function shell(client: EngineClient, hostId: string, first = true) {
  await client.call("ssh.connect", { hostId, background: true }, opts);
  const read = async () =>
    (await client.call<ConnectionStatus[]>("ssh.connections.status")).find((value) => value.hostId === hostId);
  if (first) {
    const prompt = await vi.waitFor(async () => {
      const value = await read();
      expect(value?.state).toBe("waiting");
      return value?.state === "waiting" ? value.prompt : undefined;
    }, wait);
    await approve(client, prompt!);
  }
  await vi.waitFor(async () => expect((await read())?.state).toBe("connected"), wait);
  return (await client.call<{ id: string }>("ssh.shells.open", { hostId }, opts)).id;
}

const pane = (client: EngineClient, hostId: string, shellId: string) =>
  client.call<MonitorSession>("ssh.monitor.session.open", { hostId, shellId, interval: 1 }, opts);
const readPane = (client: EngineClient, id: string) => client.call<MonitorSession>("ssh.monitor.session.get", { id });
const paneAction = (client: EngineClient, id: string, action: "pause" | "continue" | "close" | "retry") =>
  client.call<MonitorSession>("ssh.monitor.session.change", { id, action }, opts);
const panel = (client: EngineClient, draft: SaveMonitorPanel) =>
  client.call<MonitorPanel>("ssh.monitor.panels.save", draft, opts);
const readPanel = (client: EngineClient, id: string) =>
  client.call<MonitorPanelRun | null>("ssh.monitor.panels.run", { id });
const change = (
  client: EngineClient,
  panel: MonitorPanel,
  action: "start" | "pause" | "continue" | "stop" | "retry",
  hostId?: string,
) =>
  client.call<MonitorPanelRun>(
    "ssh.monitor.panels.change",
    { id: panel.id, expectedRevision: panel.revision, action, ...(hostId && { hostId }) },
    opts,
  );
const monitorPlans = (client: EngineClient) =>
  client.call<{ plans: OwnedAutomationPlan["detail"][] }>("automations.plans.list", { limit: 100 });
async function updatePlan(
  client: EngineClient,
  { planId, revision }: PlanRef,
  operation: "pause" | "resume" | "update",
  every?: number,
) {
  const result = await client.call<{ outcome: string; plan: OwnedAutomationPlan["detail"] }>(
    `automations.plans.${operation}`,
    {
      planId,
      expectedRevision: revision,
      intentId: randomUUID(),
      ...(every !== undefined && { patch: { "trigger.every": every } }),
    },
    opts,
  );
  expect(result.outcome).toBe("completed");
  return result.plan;
}

test.skipIf(process.platform !== "linux")(
  "process list reports the kernel start ticks in the same stat record as the name",
  async () => {
    const rows = execFileSync("sh", ["-c", PROCESS_LIST], { encoding: "utf8" }).trimEnd().split("\n");
    const stat = await readFile("/proc/1/stat", "utf8");
    const nameEnd = stat.lastIndexOf(") ");
    const name = stat.slice(stat.indexOf("(") + 1, nameEnd);
    const start = stat.slice(nameEnd + 2).split(" ")[19];
    expect(rows).toContain(`1\t${start}\t${name}`);
    expect(rows.length).toBeLessThanOrEqual(64);
  },
);

test("tool actions and dashboard sudo stay on the selected original transport", { timeout: 20_000 }, async () => {
  const f = await fixture();
  try {
    const seenA: string[] = [];
    const seenB: string[] = [];
    const containerId = "abcdef123456";
    let startTicks = "101";
    let terminations = 0;
    const a = await f.host(
      "Action A",
      "linux",
      (command) => {
        seenA.push(command);
        if (command === PROCESS_LIST) return { stdout: `55\t${startTicks}\tfixture` };
        if (command.endsWith("kill -TERM 55")) {
          if (!command.includes(`[ "$name" = 'fixture' ] && [ "$start" = '${startTicks}' ]`)) return { code: 3 };
          terminations++;
          return { code: 0 };
        }
        if (command === `docker logs --tail 100 -- ${containerId}`)
          return { stdout: "from A", stderr: "stderr from A" };
        if (command === `docker exec ${containerId} sh -c :`) return { code: 0 };
        if (command.startsWith("sudo -n --")) return { stdout: "memory 8192 4096\n" };
      },
      (command, channel) => {
        if (command !== `docker exec -it ${containerId} sh`) return false;
        seenA.push(command);
        channel.write("container A ready");
        return true;
      },
    );
    const b = await f.host("Action B", "linux", (command) => {
      seenB.push(command);
      return undefined;
    });
    const { client } = f;
    const source = await shell(client, a.id);
    const other = await shell(client, b.id);
    const target = { hostId: a.id, shellId: source };
    const list = () => client.call<MonitorToolResult>("ssh.monitor.tools.read", { ...target, tool: "processes" }, opts);
    const [old] = (await list()).rows;
    expect(old).toEqual({ id: "55", name: "fixture", startTicks: "101" });
    const terminate = (name: string, startTicks: string | undefined) =>
      client.call("ssh.monitor.tools.process.terminate", { ...target, pid: 55, name, startTicks }, opts);
    startTicks = "102";
    await expect(terminate(old!.name, old!.startTicks)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    const [current] = (await list()).rows;
    await expect(terminate("stale name", current!.startTicks)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(terminations).toBe(0);
    expect(await terminate(current!.name, current!.startTicks)).toEqual({ ok: true });
    expect(terminations).toBe(1);
    expect(await client.call("ssh.monitor.tools.container.logs", { ...target, containerId })).toEqual({
      stdout: "from A",
      stderr: "stderr from A",
    });
    const child = await client.call<{ id: string }>(
      "ssh.monitor.tools.container.shell",
      { ...target, containerId },
      opts,
    );
    expect(a.server.conns).toHaveLength(1);
    expect(seenA).toContain(`docker exec -it ${containerId} sh`);
    expect(seenB).toEqual([]);
    const dashboard = await panel(client, {
      name: "scoped sudo",
      note: "",
      hostIds: [a.id, b.id],
      interval: 2,
      retention: 15,
    });
    await change(client, dashboard, "start");
    await expect
      .poll(async () => (await readPanel(client, dashboard.id))?.hosts.every(({ connectionId }) => connectionId))
      .toBe(true);
    const result = await client.call<MonitorPanelRun>(
      "ssh.monitor.panels.sudo",
      { id: dashboard.id, expectedRevision: dashboard.revision, hostId: a.id, sudo: true },
      opts,
    );
    expect(result.hosts.find(({ hostId }) => hostId === a.id)?.sudo).toBe(true);
    expect(result.hosts.find(({ hostId }) => hostId === b.id)?.sudo).toBeUndefined();
    await expect.poll(() => seenA.some((command) => command.startsWith("sudo -n --")), { timeout: 7500 }).toBe(true);
    expect(seenB.some((command) => command.startsWith("sudo -n --"))).toBe(false);
    expect(a.server.conns).toHaveLength(1);
    await client.call("ssh.shells.close", { id: source }, opts);
    expect(await client.call("ssh.shells.list")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: child.id, state: "ended" }),
        expect.objectContaining({ id: other, state: "running" }),
      ]),
    );
  } finally {
    await f.close();
  }
});

test("server tools use only read-only commands on the selected Pane", { timeout: 20_000 }, async () => {
  const f = await fixture();
  try {
    const { client } = f;
    const a = await f.host("Tool A", "linux", (command) => {
      if (command === PROCESS_LIST) return { stdout: "23\t101\ttool-a" };
      if (command === CONTAINER_LIST || command === IMAGE_LIST) return { stderr: "docker: not found", code: 127 };
    });
    let restricted = false;
    let imageReady = false;
    let imageClosed = false;
    let holdImages = false;
    const b = await f.host(
      "Tool B",
      "linux",
      (command) => {
        if (command === PROCESS_LIST) return { stdout: "31\t102\ttool-b" };
        if (command === CONTAINER_LIST)
          return restricted
            ? { stderr: "permission denied", code: 1 }
            : { stdout: "abcdef123456|fixture-b|fixture/image|running" };
        if (command === IMAGE_LIST)
          return {
            stdout: "abcdef123456|fixture/image:stable|10MB\nabcdef123456|fixture/image:latest|10MB\nmalformed row",
          };
      },
      (command, _channel, session) => {
        if (!holdImages || command !== IMAGE_LIST) return false;
        session.once("close", () => {
          imageClosed = true;
        });
        imageReady = true;
        return true;
      },
    );
    const left = await shell(client, a.id);
    const right = await shell(client, b.id);
    const read = (hostId: string, shellId: string, tool: MonitorTool) =>
      client.call<MonitorToolResult>("ssh.monitor.tools.read", { hostId, shellId, tool }, opts);
    const leftResult = await read(a.id, left, "processes");
    const rightResult = await read(b.id, right, "processes");
    expect(leftResult).toMatchObject({ state: "ready", rows: [{ id: "23", name: "tool-a" }] });
    expect(rightResult).toMatchObject({ state: "ready", rows: [{ id: "31", name: "tool-b" }] });
    expect(leftResult.connectionId).not.toBe(rightResult.connectionId);
    await expect(read(a.id, right, "processes")).rejects.toMatchObject({ code: "SSH_DISCONNECTED" });
    await expect(
      client.call("ssh.monitor.tools.read", {
        hostId: a.id,
        shellId: left,
        tool: "processes",
        command: "echo fixture",
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(await read(a.id, left, "containers")).toMatchObject({ state: "unsupported", rows: [] });
    expect(await read(b.id, right, "containers")).toMatchObject({
      state: "ready",
      rows: [{ id: "abcdef123456", name: "fixture-b", detail: "fixture/image · running" }],
    });
    expect(await read(a.id, left, "images")).toMatchObject({ state: "unsupported", rows: [] });
    expect(await read(b.id, right, "images")).toMatchObject({
      connectionId: rightResult.connectionId,
      state: "ready",
      rows: [
        { id: "abcdef123456", name: "fixture/image:stable", detail: "10MB" },
        { id: "abcdef123456", name: "fixture/image:latest", detail: "10MB" },
      ],
    });
    restricted = true;
    expect(await read(b.id, right, "containers")).toMatchObject({ state: "denied", rows: [] });
    holdImages = true;
    const request = new AbortController();
    const pending = client
      .call(
        "ssh.monitor.tools.read",
        { hostId: b.id, shellId: right, tool: "images" },
        { ...opts, signal: request.signal },
      )
      .catch((error: unknown) => error);
    await vi.waitFor(() => expect(imageReady).toBe(true));
    request.abort();
    expect(await pending).toMatchObject({ name: "AbortError" });
    await vi.waitFor(() => expect(imageClosed).toBe(true), { timeout: 3000 });
    expect(await read(a.id, left, "processes")).toMatchObject({ state: "ready" });
    await client.call("ssh.disconnect", { hostId: a.id }, opts);
    await expect(read(a.id, left, "processes")).rejects.toMatchObject({ code: "SSH_DISCONNECTED" });
    expect(await client.call("ssh.shells.list", { hostId: b.id })).toContainEqual(
      expect.objectContaining({ id: right, state: "running" }),
    );
  } finally {
    await f.close();
  }
});

test(
  "sudo sampling and sudo server tools select independent commands on the original transport",
  { timeout: 20_000 },
  async () => {
    const f = await fixture();
    try {
      const { client } = f;
      const commands: string[] = [];
      const host = await f.host("sudo scopes", "linux", (command) => {
        commands.push(command);
        if (command.startsWith("sudo -n -- ") && command.includes("huhu-monitor-linux-v1"))
          return { stdout: "memory 16384 4096\n" };
        if (command.startsWith("sudo -n -- ") && command.includes("read_process_stat"))
          return { stdout: "45\t101\televated-fixture" };
        if (command === PROCESS_LIST) return { stdout: "23\t101\tnormal-fixture" };
      });
      const shellId = await shell(client, host.id);
      const binding = { hostId: host.id, shellId };
      const basic = await client.call<MonitorSession>("ssh.monitor.session.open", { ...binding, interval: 2 }, opts);
      const elevated = await client.call<MonitorSession>(
        "ssh.monitor.session.open",
        { ...binding, interval: 2, sudo: true },
        opts,
      );
      const get = (id: string) => client.call<MonitorSession>("ssh.monitor.session.get", { id });
      await expect.poll(async () => (await get(basic.id)).host.latest?.sample?.memory?.total).toBe(8192);
      await expect.poll(async () => (await get(elevated.id)).host.latest?.sample?.memory?.total).toBe(16384);
      expect((await get(elevated.id)).host).toMatchObject({
        connectionId: (await get(basic.id)).host.connectionId,
        subscribers: 1,
      });
      const query = (sudo: boolean) =>
        client.call<MonitorToolResult>("ssh.monitor.tools.read", { ...binding, tool: "processes", sudo }, opts);
      expect(await query(false)).toMatchObject({ state: "ready", rows: [{ id: "23", name: "normal-fixture" }] });
      expect(await query(true)).toMatchObject({ state: "ready", rows: [{ id: "45", name: "elevated-fixture" }] });
      expect(
        commands.some((command) => command.startsWith("sudo -n -- ") && command.includes("read_process_stat")),
      ).toBe(true);
      expect(host.server.conns).toHaveLength(1);
    } finally {
      await f.close();
    }
  },
);

test(
  "Pane monitor binds the original shell and separates Linux counters, Windows readings, and reconnect history",
  { timeout: 25_000 },
  async () => {
    const f = await fixture();
    try {
      const { client } = f;
      const linux = await f.host("Linux fixture", "linux");
      const win = await f.host("Windows fixture", "windows");
      const left = await shell(client, linux.id);
      const right = await shell(client, win.id);
      await expect(pane(client, linux.id, right)).rejects.toMatchObject({ code: "SSH_DISCONNECTED" });
      const a = await pane(client, linux.id, left);
      const b = await pane(client, win.id, right);
      expect(a.host.connectionId).not.toBe(b.host.connectionId);
      await vi.waitFor(async () => {
        expect((await readPane(client, a.id)).host).toMatchObject({
          state: "running",
          platform: "linux",
          latest: {
            sample: {
              cpu: 25,
              cores: [
                { index: 0, percent: 50 },
                { index: 1, percent: 0 },
              ],
              memory: { total: 8192, available: 4096 },
              network: { received: expect.any(Number), sent: expect.any(Number) },
              interfaces: [{ name: "eth0", received: expect.any(Number), sent: expect.any(Number) }],
            },
          },
        });
        expect((await readPane(client, b.id)).host).toMatchObject({
          state: "running",
          platform: "windows",
          latest: { sample: windows },
        });
      }, wait);
      for (const { sample } of (await readPane(client, a.id)).host.history) {
        expect(sample).not.toHaveProperty("cores");
        expect(sample).not.toHaveProperty("interfaces");
      }
      expect((await paneAction(client, a.id, "pause")).host).toMatchObject({
        state: "paused",
        history: expect.arrayContaining([{ at: expect.any(Number), sample: null }]),
      });
      const before = linux.reads();
      await delay(1150);
      expect(linux.reads()).toBe(before);
      expect(win.reads()).toBeGreaterThan(1);
      await paneAction(client, a.id, "continue");
      await vi.waitFor(() => expect(linux.reads()).toBeGreaterThan(before), wait);
      await client.call("ssh.disconnect", { hostId: linux.id }, opts);
      await vi.waitFor(async () => expect((await readPane(client, a.id)).host.state).toBe("disconnected"), wait);
      await expect(paneAction(client, a.id, "retry")).rejects.toMatchObject({ code: "SSH_DISCONNECTED" });
      const reconnected = await shell(client, linux.id, false);
      const next = await pane(client, linux.id, reconnected);
      expect(next.host).toMatchObject({ state: "sampling", history: [] });
      expect(next.host.connectionId).not.toBe(a.host.connectionId);
      await paneAction(client, b.id, "close");
      expect(await client.call("ssh.shells.list", { hostId: win.id })).toContainEqual(
        expect.objectContaining({ id: right, state: "running" }),
      );
      await expect(readPane(client, b.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    } finally {
      await f.close();
    }
  },
);

test.skipIf(process.platform !== "linux")(
  "Pane monitor parses the native Linux procfs probe over an original SSH connection",
  { timeout: 20_000 },
  async () => {
    const f = await fixture();
    try {
      const { client } = f;
      const { id } = await f.host("Linux procfs fixture", "linux", (command) => {
        if (command === LINUX_SAMPLE)
          return { stdout: execFileSync("/bin/sh", ["-c", LINUX_SAMPLE], { encoding: "utf8", timeout: 3000 }) };
      });
      const session = await pane(client, id, await shell(client, id));
      await vi.waitFor(async () => {
        const latest = (await readPane(client, session.id)).host.latest?.sample;
        expect(latest?.cpu).toBeGreaterThanOrEqual(0);
        expect(latest?.cores).toContainEqual({ index: 0, percent: expect.any(Number) });
        expect(latest?.memory?.total).toBeGreaterThan(0);
        expect(latest?.disk?.mount).toBe("/");
      }, wait);
    } finally {
      await f.close();
    }
  },
);

test(
  "dashboards share fastest sampling, allow browser reads and keep configuration across restart",
  { timeout: 35_000 },
  async () => {
    const f = await fixture();
    try {
      const { client } = f;
      const linux = await f.host("Panel Linux", "linux");
      const win = await f.host("Panel Windows", "windows");
      win.deny(true);
      const fast = await panel(client, {
        name: "Fast",
        note: "two hosts",
        hostIds: [win.id, linux.id],
        interval: 2,
        retention: 15,
      });
      const slow = await panel(client, { name: "Slow", note: "", hostIds: [linux.id], interval: 5, retention: 1440 });
      expect(await readPanel(client, fast.id)).toBeNull();
      expect(
        (await monitorPlans(client)).plans
          .filter(({ actionId }) => actionId === "ssh.monitor.sample")
          .map(({ target }) => target.id)
          .sort(),
      ).toEqual([fast.id, slow.id].sort());
      expect(linux.server.conns).toHaveLength(0);
      const { plan: fastPlan } = await change(client, fast, "start");
      expect(fastPlan).toBeDefined();
      await change(client, slow, "start");
      for (const host of [linux, win]) {
        const prompt = await vi.waitFor(async () => {
          const current = (await readPanel(client, fast.id))?.hosts.find(({ hostId }) => hostId === host.id);
          expect(current?.state).toBe("trust");
          return current?.prompt;
        }, wait);
        await approve(client, prompt!);
      }
      await vi.waitFor(async () => {
        const a = await readPanel(client, fast.id);
        const b = await readPanel(client, slow.id);
        expect(a?.hosts).toMatchObject([
          { hostId: win.id, state: "denied" },
          { hostId: linux.id, state: "running", interval: 2, subscribers: 2 },
        ]);
        expect(b?.hosts).toMatchObject([
          { hostId: linux.id, state: "running", interval: 2, subscribers: 2, connectionId: a?.hosts[1]?.connectionId },
        ]);
      }, wait);
      expect(linux.server.conns).toHaveLength(1);
      expect(await client.call("ssh.connections.status")).toEqual([]);
      expect(await f.webCall("ssh.monitor.panels.list")).toMatchObject({
        ok: true,
        data: expect.arrayContaining([{ ...fast, plan: expect.objectContaining({ planId: fastPlan!.planId }) }]),
      });
      expect(await f.webCall("ssh.monitor.panels.run", { id: fast.id })).toMatchObject({
        ok: true,
        data: {
          id: fast.id,
          state: "running",
          hosts: [
            { hostId: win.id, state: "denied" },
            { hostId: linux.id, state: "running", latest: expect.any(Object) },
          ],
        },
      });
      expect(
        await f.webCall("ssh.monitor.panels.change", { id: fast.id, expectedRevision: fast.revision, action: "stop" }),
      ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
      expect(
        await f.webCall("ssh.monitor.panels.delete", { id: fast.id, expectedRevision: fast.revision }),
      ).toMatchObject({ ok: false, error: { code: "PERMISSION_DENIED" } });
      const earlier = linux.reads();
      await vi.waitFor(() => expect(linux.reads()).toBeGreaterThan(earlier), wait);
      win.deny(false);
      await change(client, fast, "retry", win.id);
      await vi.waitFor(
        async () =>
          expect((await readPanel(client, fast.id))?.hosts[0]).toMatchObject({
            state: "running",
            latest: { sample: windows },
          }),
        wait,
      );
      const paused = await updatePlan(client, fastPlan!, "pause");
      expect(await readPanel(client, fast.id)).toMatchObject({
        plan: { planId: paused.planId, revision: paused.revision },
        state: "paused",
      });
      expect((await readPanel(client, fast.id))?.hosts[1]).toMatchObject({
        state: "paused",
        history: expect.arrayContaining([{ sample: null, at: expect.any(Number) }]),
      });
      expect((await readPanel(client, slow.id))?.hosts[0]).toMatchObject({
        state: "running",
        interval: 5,
        subscribers: 2,
      });
      const activeSlow = (await readPanel(client, slow.id))!.plan!;
      const slower = await updatePlan(client, activeSlow, "update", 10);
      expect(await readPanel(client, slow.id)).toMatchObject({
        state: "running",
        plan: { planId: slower.planId, revision: slower.revision },
        hosts: [{ interval: 10, subscribers: 2 }],
      });
      expect(linux.server.conns).toHaveLength(1);
      await updatePlan(client, slower, "update", 5);
      await change(client, fast, "continue");
      await change(client, fast, "stop");
      await vi.waitFor(() => expect(win.server.closed()).toBe(1), wait);
      expect((await readPanel(client, slow.id))?.hosts[0]).toMatchObject({
        state: "running",
        subscribers: 1,
        interval: 5,
      });
      const lastConnection = (await readPanel(client, slow.id))?.hosts[0]?.connectionId;
      linux.server.conns[0]!.end();
      await vi.waitFor(
        async () =>
          expect((await readPanel(client, slow.id))?.hosts[0]).toMatchObject({
            state: "disconnected",
            history: expect.arrayContaining([{ sample: null, at: expect.any(Number) }]),
          }),
        wait,
      );
      await change(client, slow, "retry", linux.id);
      const recovered = await vi.waitFor(async () => {
        const source = (await readPanel(client, slow.id))?.hosts[0];
        expect(source?.state).toBe("running");
        return source!;
      }, wait);
      expect(recovered.connectionId).not.toBe(lastConnection);
      expect(recovered.history).toHaveLength(1);
      await change(client, slow, "stop");
      await vi.waitFor(() => expect(linux.server.closed()).toBe(2), wait);
      const stopped = (await readPanel(client, slow.id))!.plan!;
      expect(
        await client.call(
          "automations.plans.resume",
          {
            planId: stopped.planId,
            expectedRevision: stopped.revision,
            intentId: randomUUID(),
          },
          opts,
        ),
      ).toMatchObject({ outcome: "not-accepted" });
      const savedSlow = await panel(client, {
        previous: { id: slow.id, expectedRevision: slow.revision },
        expectedPlanRevision: stopped.revision,
        name: slow.name,
        note: slow.note,
        hostIds: slow.hostIds,
        interval: 10,
        retention: slow.retention,
      });
      const reopened = await f.reopen();
      expect(await reopened.call("ssh.monitor.panels.list")).toMatchObject([
        { ...fast, plan: { planId: fastPlan!.planId, intent: "paused" } },
        {
          ...savedSlow,
          interval: 10,
          plan: {
            planId: stopped.planId,
            revision: savedSlow.plan!.revision,
            intent: "paused",
            availability: { reason: "connection-unavailable" },
          },
        },
      ]);
      expect(await readPanel(reopened, slow.id)).toBeNull();
      expect(linux.server.conns).toHaveLength(2);
      await reopened.call("ssh.monitor.panels.delete", { id: fast.id, expectedRevision: fast.revision }, opts);
      expect(await reopened.call("ssh.monitor.panels.list")).toMatchObject([{ id: slow.id, interval: 10 }]);
    } finally {
      await f.close();
    }
  },
);

test(
  "pausing a saved plan preserves its history while a Pane on the same connection continues and cancels its final sample",
  { timeout: 25_000 },
  async () => {
    const f = await fixture();
    try {
      const { client } = f;
      let holdNext = false;
      let held = false;
      let released = false;
      const host = await f.host("Shared monitor", "linux", undefined, (command, _channel, session) => {
        if (command !== LINUX_SAMPLE || !holdNext) return false;
        holdNext = false;
        held = true;
        session.once("close", () => {
          released = true;
        });
        return true;
      });
      const shellId = await shell(client, host.id);
      const saved = await panel(client, {
        name: "Scheduled",
        note: "",
        hostIds: [host.id],
        interval: 2,
        retention: 15,
      });
      const { plan } = await change(client, saved, "start");
      expect(plan).toBeDefined();
      const history = async () =>
        (
          await client.call<{ occurrences: { occurrenceId: string }[] }>("automations.plans.history", {
            limit: 100,
            planId: plan!.planId,
          })
        ).occurrences.map(({ occurrenceId }) => occurrenceId);
      await vi.waitFor(async () => {
        expect((await readPanel(client, saved.id))?.hosts[0]).toMatchObject({
          state: "running",
          latest: expect.any(Object),
        });
        expect(await history()).not.toHaveLength(0);
      }, wait);

      const temporary = await pane(client, host.id, shellId);
      expect(temporary.host.connectionId).toBe((await readPanel(client, saved.id))?.hosts[0]?.connectionId);
      expect(host.server.conns).toHaveLength(1);
      const paused = await updatePlan(client, plan!, "pause");
      const persisted = await readPanel(client, saved.id);
      expect(persisted).toMatchObject({ state: "paused", plan: { planId: paused.planId, revision: paused.revision } });
      const occurrences = await history();
      const initialReads = host.reads();
      await vi.waitFor(async () => {
        expect((await readPane(client, temporary.id)).host).toMatchObject({
          state: "running",
          latest: expect.any(Object),
        });
      }, wait);
      await vi.waitFor(async () => {
        await readPane(client, temporary.id);
        expect(host.reads()).toBeGreaterThan(initialReads);
      }, wait);
      expect((await readPanel(client, saved.id))?.hosts[0]?.history).toEqual(persisted?.hosts[0]?.history);
      expect(await history()).toEqual(occurrences);

      holdNext = true;
      await vi.waitFor(async () => {
        await readPane(client, temporary.id);
        expect(held).toBe(true);
      }, wait);
      await paneAction(client, temporary.id, "close");
      await vi.waitFor(() => expect(released).toBe(true), wait);
      await expect(readPane(client, temporary.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(await client.call("ssh.shells.list", { hostId: host.id })).toContainEqual(
        expect.objectContaining({ id: shellId, state: "running" }),
      );
      expect(host.server.closed()).toBe(0);
      expect(await history()).toEqual(occurrences);
    } finally {
      await f.close();
    }
  },
);

test(
  "plugin disable reclaims the saved monitor transport and leaves its Automations plan and notes intact",
  { timeout: 20_000 },
  async () => {
    const f = await fixture();
    try {
      const { client } = f;
      const host = await f.host("Stopped monitor", "linux");
      const note = await client.call<{ id: string }>("notes.create", { name: "monitor fixture" }, opts);
      const saved = await panel(client, {
        name: "Scheduled",
        note: "",
        hostIds: [host.id],
        interval: 2,
        retention: 15,
      });
      const { plan } = await change(client, saved, "start");
      const first = await vi.waitFor(async () => {
        const active = (await readPanel(client, saved.id))?.hosts[0];
        expect(active?.state).toBe("trust");
        return active!.prompt!;
      }, wait);
      await approve(client, first);
      await vi.waitFor(() => expect(host.reads()).toBeGreaterThan(0), wait);

      await client.call("plugins.setEnabled", { id: "ssh", enabled: false }, opts);
      await vi.waitFor(() => expect(host.server.closed()).toBe(host.server.conns.length), wait);
      const stoppedReads = host.reads();
      await expect(readPanel(client, saved.id)).rejects.toMatchObject({ code: "PLUGIN_DISABLED" });
      expect((await monitorPlans(client)).plans).toContainEqual(
        expect.objectContaining({ planId: plan!.planId, source: expect.objectContaining({ plugin: "ssh" }) }),
      );
      expect(await client.call("notes.list", { filter: "all" })).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: note.id })]),
      );
      await delay(2200);
      expect(host.reads()).toBe(stoppedReads);

      await client.call("plugins.setEnabled", { id: "ssh", enabled: true }, opts);
      expect(await client.call("ssh.monitor.panels.list")).toMatchObject([
        { id: saved.id, plan: { planId: plan!.planId } },
      ]);
      expect(await readPanel(client, saved.id)).toBeNull();
      expect(host.server.conns).toHaveLength(1);
    } finally {
      await f.close();
    }
  },
);
