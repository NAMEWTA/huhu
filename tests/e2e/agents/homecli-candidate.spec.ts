import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import path from "node:path";
import { _electron as electron, expect, test, type ElectronApplication } from "@playwright/test";
import type { NativeHistoryRow, NativeHistoryWindow } from "../../../packages/contracts/src/native-history.js";
import { HerdrClient } from "../../../packages/herdr-client/src/client.js";
import type { MachineStatus, MachineTerminalView } from "../../../plugins/homecli/src/shared/machines.js";
import type { Space } from "../../../plugins/homecli/src/shared/space.js";
import type { WorkspaceView } from "../../../plugins/homecli/src/shared/workspace-layout.js";
import { isolatedCore, localCoreRelay } from "../../../scripts/homecli-isolated-core.mjs";
import { withFixtureCleanup } from "../helpers/candidate-desktop.js";
import {
  candidateEnvironment,
  candidateHostHc,
  candidatePackage,
  confirmCandidate,
  disposeCandidate,
} from "../helpers/candidate-package.js";
import { openApp, rmTree, withPluginChoices } from "../helpers/launch.js";
import { engineReady } from "../knowledge/session-slow-bridge.js";
import { desktopCall } from "../ssh/workbench.js";

const names = ["box", "lab"] as const;
const nativeId = "019a7c31-2b9e-7c12-85fd-98abc0123500";
type Core = Awaited<ReturnType<typeof isolatedCore>>;
type Relay = Awaited<ReturnType<typeof localCoreRelay>>;

test.afterAll(disposeCandidate);

function seed(core: Core, name: string, cwd: string) {
  writeFileSync(
    path.join(core.bin, "codex"),
    [
      "#!/bin/sh",
      'if [ "$1" = --version ]; then echo "codex-cli 1.0.0"; exit; fi',
      'if [ "$1" = --help ]; then echo "Usage: codex"; exit; fi',
      "printf 'AGENT-" + name + "\\n'",
      'while IFS= read -r line; do printf "REPLY-' + name + ' %s\\n" "$line"; done',
    ].join("\n"),
    { mode: 0o700 },
  );
  const directory = path.join(core.home, ".codex/sessions");
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    path.join(directory, "rollout-2026-" + nativeId + ".jsonl"),
    [
      { type: "session_meta", payload: { id: nativeId, cwd } },
      {
        type: "response_item",
        id: "first-turn",
        payload: { type: "message", role: "user", content: [{ type: "input_text", text: "HISTORY-" + name }] },
      },
    ]
      .map((line) => JSON.stringify(line))
      .join("\n") + "\n",
  );
}

async function processIdentity(core: Core, address: string) {
  const client = new HerdrClient({ endpoint: core.endpoint });
  const signal = AbortSignal.timeout(8_000);
  try {
    await client.connect(signal);
    const { pid, created_ms, state } = await client.call<{ pid: number; created_ms: number; state: string }>(
      "terminal.get",
      { terminal: address.split("/").at(-1) },
      signal,
    );
    return { pid, created_ms, state };
  } finally {
    client.close();
  }
}

test("#19 11 停用 SSH 后用两台隔离 HC 启动 Agent，断流重挂并区分同名历史", async () => {
  test.skip(process.platform !== "linux", "Loopback HC fixture uses Unix sockets");
  test.setTimeout(120_000);
  const binary = await candidateHostHc();
  if (!binary) throw new Error("请为双机验收准备宿主官方 HC");
  const fixture = mkdtempSync("/tmp/hc19-e2e-");
  const project = path.join(fixture, "project");
  mkdirSync(project);
  const cores: Core[] = [];
  const relays: Relay[] = [];
  let local: Awaited<ReturnType<typeof openApp>> | undefined;
  let packaged: ElectronApplication | undefined;
  await withFixtureCleanup(async () => {
    const hub = await isolatedCore(path.join(fixture, "hub"), binary);
    cores.push(hub);
    await hub.start();
    const targets = [];
    for (const name of names) {
      const core = await isolatedCore(path.join(fixture, name), binary);
      cores.push(core);
      seed(core, name, project);
      await core.start();
      const relay = await localCoreRelay(path.join(fixture, name + ".sock"), core.endpoint);
      relays.push(relay);
      targets.push({ name, core, relay });
    }
    const overrides = {
      HUHU_HOMECLI_CORE_ENDPOINT: hub.endpoint,
      HUHU_HOMECLI_CORE_SESSION: hub.session,
      HUHU_HOMECLI_HC_BIN: binary,
    };
    if (process.env["HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT"]) {
      const vault = path.join(fixture, "vault");
      mkdirSync(vault);
      seedPluginPreferences(vault, { homecli: true, ssh: true });
      packaged = await electron.launch({
        executablePath: (await candidatePackage()).executablePath,
        args: ["--no-sandbox", "--user-data-dir=" + path.join(fixture, "desktop")],
        env: { ...candidateEnvironment(), ...overrides, HUHU_VAULT: vault },
      });
    } else local = await openApp(overrides, withPluginChoices({ homecli: true, ssh: true }));
    const page = local?.page ?? (await packaged!.firstWindow());
    await engineReady(page);
    if (packaged) await confirmCandidate(packaged, page);
    await desktopCall(page, "plugins.setEnabled", { id: "ssh", enabled: false });
    const rows = [];
    for (const target of targets) {
      const { core, name, relay } = target;
      await desktopCall(page, "homecli.machines.add", {
        target: { kind: "via", name, command: core.via(relay.endpoint), session: core.session },
        interactive: false,
        id: "hc-terminal-" + randomUUID(),
      });
      const machinesFor = () => desktopCall<{ machines: MachineStatus[] }>(page, "homecli.machines.list");
      await expect
        .poll(async () => (await machinesFor()).machines.find((item) => item.name === name)?.state)
        .toBe("connected");
      const { machines } = await machinesFor();
      const machine = machines.find((item) => item.name === name)!;
      expect(machine.state).toBe("connected");
      const space = await desktopCall<Space>(page, "homecli.workspaces.save", {
        name: name + " 项目",
        machineId: machine.id,
        directory: project,
      });
      const scope = { spaceId: space.id, spaceRevision: space.revision };
      const layout = await desktopCall<WorkspaceView>(page, "homecli.layout.get", scope);
      const { terminal } = await desktopCall<{ terminal: MachineTerminalView }>(page, "homecli.workspaces.launch", {
        ...scope,
        baseVersion: layout.version,
        target: { kind: "tab" },
        provider: "codex",
        id: "hc-terminal-" + randomUUID(),
      });
      expect(terminal.address.split("/")[0]).toBe(name);
      const identity = await processIdentity(core, terminal.address);
      expect(identity.state).toBe("live");
      rows.push({ ...target, machine, space, scope, terminal, identity });
    }
    const [box, lab] = rows;
    if (rows.length !== 2 || !box || !lab) throw new Error("双机夹具未得到完整的两个目标会话");
    expect(box.terminal.address.split("/")[1]).toBe(lab.terminal.address.split("/")[1]);
    expect(box.machine.id).not.toBe(lab.machine.id);
    await page.getByRole("button", { name: "HomeCLI", exact: true }).first().click();
    const open = async (name: string) => {
      const spaceName = name + " 项目";
      await page.getByTestId("homecli-space-item").filter({ hasText: spaceName }).click();
      const space = page.getByRole("region", { name: spaceName, exact: true });
      const label = "Agent · " + name;
      await space.getByRole("tab", { name: label, exact: true }).click();
      const terminal = space.getByRole("tabpanel", { name: label, exact: true }).getByTestId("terminal-view");
      await expect(terminal).toHaveAttribute("data-state", "open");
      return terminal;
    };
    const attached = await open(box.name);
    await expect(attached.locator(".xterm-screen")).toContainText("AGENT-box");
    box.relay.disconnect();
    await expect.poll(() => box.relay.connections).toBe(0);
    await expect(attached).not.toHaveAttribute("data-state", "open");
    expect(await processIdentity(box.core, box.terminal.address)).toEqual(box.identity);
    await expect((await open(lab.name)).locator(".xterm-screen")).toContainText("AGENT-lab");

    box.relay.reconnect();
    await desktopCall(page, "homecli.machines.connect", { id: box.machine.id, name: box.machine.name });
    await expect
      .poll(
        async () =>
          (await desktopCall<{ machines: MachineStatus[] }>(page, "homecli.machines.list")).machines.find(
            (item) => item.id === box.machine.id,
          )?.state,
      )
      .toBe("connected");
    const restored = await open(box.name);
    await expect(restored.locator(".xterm-screen")).toContainText("AGENT-box");
    await restored.locator(".xterm-helper-textarea").focus();
    await page.keyboard.type("after-reconnect");
    await page.keyboard.press("Enter");
    await expect(restored.locator(".xterm-screen")).toContainText("REPLY-box after-reconnect");
    expect(await processIdentity(box.core, box.terminal.address)).toEqual(box.identity);
    expect(await processIdentity(lab.core, lab.terminal.address)).toEqual(lab.identity);
    const evidence = [];
    for (const row of rows) {
      const { entries } = await desktopCall<{ entries: NativeHistoryRow[] }>(page, "homecli.history.list", {
        ...row.scope,
        machineId: row.machine.id,
        provider: "codex",
      });
      const match = entries.find((entry) => entry.nativeSessionId === nativeId)!;
      const { title, updatedAt, cwd, pinned, ...source } = match as NativeHistoryRow & { pinned: boolean };
      expect(cwd).toBe(project);
      const window = await desktopCall<NativeHistoryWindow>(page, "homecli.history.read", { source });
      expect(window.state).toBe("exact");
      expect(window.fragments.map(({ quote }) => quote)).toEqual(["HISTORY-" + row.name]);
      evidence.push({
        machine: row.machine.id,
        core: row.machine.name,
        nativeId,
        address: row.terminal.address,
        process: row.identity,
        sourceId: source.sourceId,
        title,
        updatedAt,
        pinned,
      });
    }
    const [boxEvidence, labEvidence] = evidence;
    if (evidence.length !== 2 || !boxEvidence || !labEvidence) throw new Error("双机历史证据不完整");
    expect(boxEvidence.sourceId).not.toBe(labEvidence.sourceId);
    await test
      .info()
      .attach("homecli-loopback-endpoints.json", { body: JSON.stringify(evidence), contentType: "application/json" });
  }, [
    ["关闭桌面", () => local?.close() ?? packaged?.close()],
    [
      "停止隔离 Core",
      async () => {
        for (const core of cores) await core.stop();
      },
    ],
    [
      "关闭 loopback relay",
      async () => {
        for (const relay of relays) await relay.close();
      },
    ],
    ["删除合成工作区", () => rmTree(fixture)],
  ]);
});
