import { EventEmitter } from "node:events";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { HerdrCore } from "@huhu/herdr-client";
import { exportPackage, importPackage, machineId, Vault } from "@huhu/vault";
import type { CapabilityDefinition, HuhuApi } from "@huhu/kernel";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { HcMachines } from "../src/engine/hc-machines.js";
import { identifyCore, launchLabels, type LaunchReceipt } from "../src/engine/launch-binding.js";
import { createTerminalBridge, hasRemoteTerminalControl } from "../src/engine/terminal-bridge.js";
import { SpaceStore } from "../src/engine/spaces.js";
import { readAcceptedTargetLayout, TargetWorkspaces, targetDocument } from "../src/engine/target-workspaces.js";
import { LiveTerminalsSchema, WorkbenchAgentSchema, type LiveTerminals } from "../src/shared/workbench-agents.js";
import { terminalDirectory, directoryKey, containsTerminalDirectory } from "../src/engine/workbench-spaces.js";
import { registerWorkbenchAgents } from "../src/engine/workbench-agents.js";
import { registerWorkbenchTransfer } from "../src/engine/workbench-transfer.js";
import {
  readWorkspacePackage,
  workspacePackagePath,
  workspacePackageSnapshot,
} from "../src/engine/workspace-package.js";
import { leaves, sessionPlacement, type SpaceLayout } from "../src/shared/workspace-layout.js";
import { seedTargetRepositories, startHcTargetWorkspaces } from "./fixtures/hc-target-workspaces.js";

// Only share the immutable seed. Each machine gets a private checkout, index, refs and object database per test.
let repositorySeed: string;
beforeAll(async () => {
  repositorySeed = await mkdtemp(path.join(tmpdir(), "huhu-target-seed-"));
  seedTargetRepositories(repositorySeed);
});
afterAll(async () => {
  if (repositorySeed) await rm(repositorySeed, { recursive: true, force: true });
});

const requestId = (digit: number) => `hc-terminal-${String(digit).padStart(32, "0")}`;
const catalog = (root: string) => path.join(root, ".huhu", "homecli", "spaces");
const scope = (space: { id: string; revision: number }) => ({ spaceId: space.id, spaceRevision: space.revision });
const historyContext = () => ({
  caller: "desktop",
  subject: "fixture-desktop",
  requestId: "fixture-history",
  signal: new AbortController().signal,
});

class SocketView extends EventEmitter {
  readonly OPEN = 1;
  readyState = 1;
  bufferedAmount = 0;
  messages: { type: string; mode?: string; controlId?: string }[] = [];
  output: Buffer[] = [];
  send(frame: string | Buffer) {
    if (typeof frame === "string") this.messages.push(JSON.parse(frame));
    else this.output.push(frame);
  }
  close() {
    if (this.readyState === this.OPEN) {
      this.readyState = 3;
      this.emit("close");
    }
  }
  control() {
    return this.messages.find(({ mode }) => mode === "control")?.controlId;
  }
}

function capabilityFixture(files: Vault["files"], root: string, vaultId = "fixture-vault") {
  const capabilities = new Map<string, CapabilityDefinition>();
  const api = {
    vault: { files, stateDir: path.join(root, ".huhu"), vaultId },
    defineCapability: (def: CapabilityDefinition) => {
      capabilities.set(def.name, def);
    },
  } as unknown as HuhuApi;
  return { api, capabilities };
}

async function workspaceFixture(binding: "discover" | "existing" = "discover") {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-target-vault-"));
  const vault = await Vault.open(root, { create: true });
  const fake = await startHcTargetWorkspaces(undefined, repositorySeed);
  const deviceId = machineId();
  const core = new HerdrCore({
    bin: process.execPath,
    vaultId: vault.id,
    machineId: deviceId,
    runtimeDir: path.join(root, "core"),
    borrowedEndpoint: fake.endpoint,
  });
  const machines = new HcMachines(core, {
    vaultId: vault.id,
    deviceId,
    stateDir: path.join(root, "terminals"),
    signal: new AbortController().signal,
    readOnly: false,
  });
  const spaces = new SpaceStore(catalog(root), deviceId, undefined, { vaultRoot: root });
  const workspaces = new TargetWorkspaces(core, machines, spaces, vault.files, vault.id);
  const close = async () => {
    core.dispose();
    try {
      await fake.close();
    } finally {
      await vault.close();
      await rm(root, { recursive: true, force: true });
    }
  };
  try {
    await machines.add({ kind: "via", name: "box", command: "/fixture" }, requestId(1), false);
    await machines.add({ kind: "via", name: "lab", command: "/fixture" }, requestId(2), false);
    // History and placement operate on already-bound checkouts. Discovery has its own real Git cases.
    const bind = async (name: string) => {
      const machine = name.toLowerCase();
      const machineId = `host-${machine}`;
      if (binding === "discover") return workspaces.save({ name, machineId, directory: "/srv/app" });
      const platform = await machines.inspect({ id: machineId, name: machine });
      const coreId = (await identifyCore(await core.ensure())).id;
      return spaces.saveRemote({ name }, { machineId, coreId, root: "/srv/app", ...platform });
    };
    const box = await bind("Box");
    const lab = await bind("Lab");
    return { root, vault, core, fake, machines, spaces, workspaces, box, lab, deviceId, close };
  } catch (error) {
    await close();
    throw error;
  }
}

test("远端普通目录保存和重新打开后可读文件和启动 Shell，无需查询 Git 项目身份", async () => {
  const { fake, workspaces, box, close } = await workspaceFixture();
  try {
    fake.write("host-box", "temp/readme.txt", "普通目录");
    const before = fake.calls.length;
    const input = { machineId: box.machineId, name: "普通目录", directory: "/srv/temp" };
    const saved = await workspaces.save(input);
    expect(saved).toMatchObject({ machineId: box.machineId, root: "/srv/temp" });
    expect(saved).not.toHaveProperty("worktree");
    expect(await workspaces.save(input)).toEqual(saved);
    expect(await workspaces.file(scope(saved), "readme.txt")).toEqual({ kind: "text", text: "普通目录" });
    expect(
      await workspaces.launch({
        ...scope(saved),
        baseVersion: 0,
        target: { kind: "tab" },
        provider: "shell",
        id: requestId(105),
      }),
    ).toMatchObject({ receipt: { spaceId: saved.id, checkoutRoot: "/srv/temp" } });
    const git = fake.calls
      .slice(before)
      .filter(
        ({ method, params }) => method === "machine.exec" && Array.isArray(params.argv) && params.argv[0] === "git",
      );
    expect(git.map(({ params }) => (params.argv as string[]).slice(5))).toEqual([
      ["rev-parse", "--is-inside-work-tree"],
      ["rev-parse", "--is-inside-work-tree"],
    ]);
  } finally {
    await close();
  }
});

test("目标工作区同一选定检出的普通两页历史完整并且浏览不写仓库", async () => {
  const { fake, workspaces, box, close } = await workspaceFixture("existing");
  try {
    fake.runGit("host-box", ["commit", "--allow-empty", "-qm", "普通第二个提交"]);
    const refs = fake.runGit("host-box", ["show-ref"]);
    const index = fake.runGit("host-box", ["ls-files", "--stage"]);
    const read = (request: Parameters<typeof workspaces.gitHistory>[1]) =>
      workspaces.gitHistory(scope(box), request, historyContext());
    const first = await read({ kind: "history", ref: "@head", limit: 1 });
    if (first.kind !== "history") throw new Error("预期首批图谱");
    expect(first.commits).toHaveLength(1);
    expect(first.next).toEqual(expect.any(String));
    if (!first.next) throw new Error("预期续页");
    const second = await read({ kind: "history", ref: "@head", limit: 1, cursor: first.next });
    if (second.kind !== "history") throw new Error("预期后续图谱");
    expect(second.next).toBeNull();
    expect(second.head).toBe(first.head);
    expect(first.commits[0]!.parents).toEqual([second.commits[0]!.id]);
    expect(fake.runGit("host-box", ["show-ref"])).toBe(refs);
    expect(fake.runGit("host-box", ["ls-files", "--stage"])).toBe(index);
    expect(fake.terminals.size).toBe(0);
  } finally {
    await close();
  }
});

test("两个目标的同名检出保持独立提交历史，查询不创建终端或改写引用", async () => {
  const fixture = await workspaceFixture("existing");
  try {
    const { box, lab, fake, workspaces } = fixture;
    const references = () => [box, lab].map(({ machineId }) => fake.runGit(machineId, ["show-ref"]));
    const before = references();
    const read = async (space: typeof box) => {
      const history = await workspaces.gitHistory(
        scope(space),
        { kind: "history", ref: "*", limit: 10 },
        historyContext(),
      );
      if (history.kind !== "history" || !history.head) throw new Error("夹具应有初始提交");
      expect(history.refs).toContainEqual({
        id: "refs/remotes/origin/main",
        name: "origin/main",
        commit: history.head,
        kind: "remote",
      });
      expect(
        await workspaces.gitHistory(
          scope(space),
          {
            kind: "file",
            id: history.head,
            path: "readme.txt",
          },
          historyContext(),
        ),
      ).toEqual({
        kind: "file",
        id: history.head,
        parent: null,
        path: "readme.txt",
        oldPath: null,
        before: { kind: "absent" },
        after: { kind: "text", text: `${space.machineId} content\n` },
      });
      return history.head;
    };
    expect(await read(box)).not.toBe(await read(lab));
    expect(references()).toEqual(before);
    const queries = fake.calls.filter(
      ({ method, params }) =>
        method === "machine.exec" && Array.isArray(params.argv) && params.argv.includes("--no-replace-objects"),
    );
    expect(new Set(queries.map(({ params }) => params.on))).toEqual(new Set([box.machineId, lab.machineId]));
    for (const { params } of queries) expect(params.env).toEqual({ GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" });
    expect(fake.calls.some(({ method }) => method === "terminal.run")).toBe(false);
  } finally {
    await fixture.close();
  }
});

test("两个目标使用同名目录各自读取文件、探测 CLI、开启终端，断线不补跑", async () => {
  const fixture = await workspaceFixture();
  try {
    const { box, lab, fake, machines, spaces, workspaces } = fixture;
    expect(await machines.list(false)).toMatchObject({
      machines: [
        { id: "host-box", os: "linux", arch: "x86_64" },
        { id: "host-lab", os: "linux", arch: "aarch64" },
      ],
    });
    expect(() => spaces.get(box.id)).toThrow();
    expect(workspaces.list(box.machineId).map(({ id }) => id)).toEqual([box.id]);
    expect(await workspaces.filesList(scope(box), "")).toMatchObject({
      entries: expect.arrayContaining([{ path: "readme.txt", name: "readme.txt", directory: false }]),
    });
    expect(await workspaces.file(scope(box), "readme.txt")).toEqual({ kind: "text", text: "host-box content\n" });
    expect(await workspaces.file(scope(lab), "readme.txt")).toEqual({ kind: "text", text: "host-lab content\n" });
    await expect(workspaces.file(scope(box), "../readme.txt")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await workspaces.cli(scope(box)))[0]).toEqual({ provider: "codex", path: "/opt/box/codex" });
    expect((await workspaces.cli(scope(lab)))[0]).toEqual({ provider: "codex", path: null });
    expect(await workspaces.layout(scope(box))).toMatchObject({ version: 0, layout: { tabs: [] } });
    const shell = {
      ...scope(box),
      baseVersion: 0,
      target: { kind: "tab" } as const,
      provider: "shell" as const,
      id: requestId(3),
    };
    const launched = await workspaces.launch(shell);
    expect(launched).toMatchObject({ terminal: { address: "box/t3" }, workspace: { version: 1 } });
    expect(launched.workspace.layout.tabs.map(({ pane }) => leaves(pane).map(({ sessionId }) => sessionId))).toEqual([
      [launched.terminal.id],
    ]);
    expect(await workspaces.launch(shell)).toEqual(launched);
    expect(
      await workspaces.launch({
        ...scope(lab),
        baseVersion: 0,
        target: { kind: "tab" },
        provider: "claude",
        id: requestId(4),
      }),
    ).toMatchObject({ terminal: { address: "lab/t3" } });
    await expect(workspaces.launch({ ...shell, provider: "codex" })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(
      fake.calls
        .filter(({ method }) => method === "terminal.run")
        .map(({ params }) => ({ on: params.on, cwd: params.cwd, argv: params.argv })),
    ).toEqual([
      { on: "host-box", cwd: "/srv/app", argv: undefined },
      { on: "host-lab", cwd: "/srv/app", argv: ["/opt/lab/claude"] },
    ]);
    fake.machines.get("box")!.state = "unreachable";
    const point = fake.calls.length;
    await expect(workspaces.file(scope(box), "readme.txt")).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    await expect(workspaces.launch({ ...shell, id: requestId(5) })).rejects.toMatchObject({
      code: "HERDR_UNAVAILABLE",
    });
    expect(await workspaces.layout(scope(box))).toMatchObject({ version: 1, writable: false });
    expect(fake.calls.slice(point).map(({ method }) => method)).not.toEqual(expect.arrayContaining(["machine.exec"]));
    expect(fake.calls.slice(point).some(({ method }) => method === "terminal.run" || method === "file.read")).toBe(
      false,
    );
  } finally {
    await fixture.close();
  }
});

test("目标历史启动先核对分栏和版本，按拖放方向放置且重试不重复启动", async () => {
  const { box, fake, workspaces, close } = await workspaceFixture();
  try {
    const shell = await workspaces.launch({
      ...scope(box),
      baseVersion: 0,
      target: { kind: "tab" },
      provider: "shell",
      id: requestId(201),
    });
    const basis = { ...scope(box), baseVersion: shell.workspace.version };
    const position = {
      kind: "leaf" as const,
      ...sessionPlacement(shell.workspace.layout, shell.terminal.id)!,
      direction: "left" as const,
    };
    const program = { argv: ["/opt/box/codex", "resume", "fixture"] };
    const signal = new AbortController().signal;
    const id = requestId(202);
    const runs = () => fake.calls.filter(({ method }) => method === "terminal.run");
    await expect(
      workspaces.launchHistory(basis, id, box.root, program, { ...position, leaf: "gone" }, signal),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(
      workspaces.launchHistory({ ...basis, baseVersion: 0 }, id, box.root, program, position, signal),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(runs()).toHaveLength(1);
    const result = await workspaces.launchHistory(basis, id, box.root, program, position, signal);
    expect(result.workspace.layout.tabs).toMatchObject([
      {
        id: position.tab,
        pane: { axis: "columns", first: { sessionId: id }, second: { sessionId: shell.terminal.id } },
      },
    ]);
    expect((await workspaces.launchHistory(basis, id, box.root, program, position, signal)).workspace).toEqual(
      result.workspace,
    );
    await expect(workspaces.launchHistory(basis, id, box.root, program, { kind: "tab" }, signal)).rejects.toMatchObject(
      { code: "VERSION_CONFLICT" },
    );
    expect(runs()).toHaveLength(2);
    expect(runs()[1]?.params).toMatchObject({ on: "host-box", cwd: box.root, argv: program.argv });
  } finally {
    await close();
  }
});

test("同一启动请求并发和布局冲突取回原回执，保留检出和机器归属", async () => {
  const fixture = await workspaceFixture();
  try {
    const { box, lab, fake, machines, workspaces } = fixture;
    fake.runGit("host-box", ["worktree", "add", "-b", "feat/review", "../review"]);
    const shell = {
      ...scope(box),
      baseVersion: 0,
      provider: "shell" as const,
      target: { kind: "tab" } as const,
      id: requestId(101),
    };
    const first = await workspaces.launch(shell);
    expect(first.receipt).toMatchObject({
      machineId: "host-box",
      coreId: "fixture-engine-core",
      address: "box/t3",
      spaceId: box.id,
      checkoutRoot: "/srv/app",
      processGeneration: expect.any(String),
    });
    const input = {
      ...shell,
      id: requestId(102),
      baseVersion: first.workspace.version,
      checkoutRoot: "/srv/review",
      provider: "codex" as const,
      name: "Review",
      options: { args: ["--fixture", "two words"] },
    };
    fake.faults.conflictOnLayout = true;
    const [launch, duplicate] = await Promise.all([workspaces.launch(input), workspaces.launch(input)]);
    expect(duplicate).toEqual(launch);
    expect(launch.receipt).toMatchObject({
      machineId: "host-box",
      coreId: "fixture-engine-core",
      address: "box/t4",
      spaceId: box.id,
      checkoutRoot: "/srv/review",
    });
    expect(launch.receipt.processGeneration).not.toBe(first.receipt.processGeneration);
    expect(sessionPlacement(launch.workspace.layout, input.id)).toBeNull();
    expect(await workspaces.parked(scope(box))).toContainEqual({
      ...launch.terminal,
      cwd: "/srv/review",
      generation: launch.receipt.processGeneration,
    });
    expect(await workspaces.parked(scope(lab))).toEqual([]);
    expect(fake.terminals.get("box/t4")).toMatchObject({
      cwd: "/srv/review",
      argv: ["/opt/box/codex", "--fixture", "two words"],
      labels: { "huhu.space": box.id },
    });
    fake.runGit("host-box", ["worktree", "remove", "../review"]);
    await machines.change("rename", { id: "host-box", name: "box" }, "renamed");
    const replay = await workspaces.launch(input);
    expect(replay.receipt).toEqual({ ...launch.receipt, address: "renamed/t4" });
    await expect(workspaces.launch({ ...input, ...scope(lab) })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(workspaces.launch({ ...input, baseVersion: replay.workspace.version })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(fake.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(2);
  } finally {
    await fixture.close();
  }
});

test("补放只保存一次布局，保留结果未知按原代次和权限回读、重试，丢回执不重发", async () => {
  const { workspaces, core, machines, box, fake, close } = await workspaceFixture("existing");
  try {
    createTerminalBridge({ core, machines, sessions: { list: () => [] } as never });
    const input = scope(box);
    const id = requestId(104);
    fake.faults.conflictOnLayout = true;
    const launch = await workspaces.launch({
      ...input,
      id,
      baseVersion: 0,
      provider: "shell",
      target: { kind: "tab" },
    });
    const terminal = fake.terminals.get(launch.terminal.address)!;
    terminal.keep = false;
    const placement = {
      ...input,
      sessionId: id,
      baseVersion: launch.workspace.version,
      generation: launch.receipt.processGeneration,
      placementId: id,
    };
    const before = fake.calls.length;
    const writes = (method: string) => fake.calls.slice(before).filter((call) => call.method === method);
    fake.faults.keep = "ignored";
    await expect(workspaces.place(placement)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
    const saved = await workspaces.layout(input);
    expect(sessionPlacement(saved.layout, id)).toEqual({ tab: `tab-${id}`, leaf: `pane-${id}` });
    expect((await workspaces.terminals(input)).terminals).toMatchObject([{ id, keep: false }]);
    await expect(workspaces.place({ ...placement, generation: "replaced" })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    await expect(workspaces.place({ ...placement, controlId: "unverified" })).rejects.toMatchObject({
      code: "PERMISSION_DENIED",
    });
    expect(writes("terminal.keep")).toHaveLength(1);
    fake.faults.keep = "lost-reply";
    await expect(workspaces.place(placement)).resolves.toEqual(saved);
    expect((await workspaces.terminals(input)).terminals).toMatchObject([
      { id, keep: true, generation: placement.generation },
    ]);
    await expect(workspaces.place(placement)).resolves.toEqual(saved);
    expect(writes("terminal.keep")).toHaveLength(2);
    expect(writes("doc.set")).toHaveLength(1);
    expect(writes("terminal.run")).toHaveLength(0);
  } finally {
    await close();
  }
});

test("超时后只核对原终端，无法查证时不重复 run", async () => {
  const fixture = await workspaceFixture();
  try {
    const { root, vault, core, box, fake, machines, spaces, workspaces } = fixture;
    const input = {
      ...scope(box),
      baseVersion: 0,
      provider: "shell" as const,
      target: { kind: "tab" } as const,
      id: requestId(103),
    };
    fake.faults.loseRunReply = true;
    fake.faults.terminalUnavailable = true;
    await expect(workspaces.launch(input)).rejects.toMatchObject({
      code: "RUN_UNKNOWN",
      message: expect.stringContaining("待核对"),
    });
    await expect(workspaces.launch(input)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
    const reopened = new TargetWorkspaces(core, machines, spaces, vault.files, vault.id);
    fake.faults.terminalUnavailable = false;
    const verified = await reopened.launch(input);
    expect(verified.receipt).toMatchObject({ address: "box/t3", checkoutRoot: "/srv/app", spaceId: box.id });
    expect(sessionPlacement(verified.workspace.layout, input.id)).toBeTruthy();
    expect(JSON.parse(await readFile(path.join(root, "terminals", `${input.id}.json`), "utf8"))).toMatchObject({
      spaceId: box.id,
      checkoutRoot: "/srv/app",
    });
    fake.terminals.get("box/t3")!.pid += 1;
    await expect(reopened.launch(input)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
    expect(fake.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(1);
  } finally {
    await fixture.close();
  }
});

test("目标机模板与缺失程序、目录使用选中 Space 的启动检查", async () => {
  const fixture = await workspaceFixture();
  try {
    const { box, lab, fake, workspaces } = fixture;
    const input = { ...scope(lab), baseVersion: 0, target: { kind: "tab" } as const, id: requestId(104) };
    await expect(workspaces.launch({ ...input, provider: "codex" })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: expect.stringContaining("Codex"),
    });
    await expect(workspaces.launch({ ...input, provider: "shell", checkoutRoot: "/srv/absent" })).rejects.toMatchObject(
      { message: expect.stringContaining("工作树") },
    );
    await expect(workspaces.launch({ ...input, provider: "template", template: "absent" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(fake.terminals.size).toBe(0);
    const result = await workspaces.launch({ ...input, provider: "template", template: "fixture-review" });
    expect(await workspaces.launch({ ...input, provider: "template", template: "fixture-review" })).toEqual(result);
    expect(result.receipt).toMatchObject({ address: "lab/t3", spaceId: lab.id, checkoutRoot: "/srv/app" });
    expect(await workspaces.parked(scope(box))).toEqual([]);
    expect(fake.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(1);
  } finally {
    await fixture.close();
  }
});

test("同名仓库只提交选定文件，worktree 删除前核对目标脏文件和未推送提交", { timeout: 20_000 }, async () => {
  const fixture = await workspaceFixture();
  try {
    const { box, lab, fake, workspaces } = fixture;
    fake.write("host-box", "app/add.txt", "new on box\n");
    fake.write("host-box", "app/staged.txt", "kept staged\n");
    fake.runGit("host-box", ["add", "--", "staged.txt"]);
    const status = await workspaces.changes(scope(box));
    expect(status.files).toEqual(
      expect.arrayContaining([
        { state: "??", path: "add.txt" },
        { state: "M ", path: "staged.txt" },
      ]),
    );
    expect(await workspaces.diff(scope(box), "add.txt", status.revision)).toContain("+new on box");
    await expect(workspaces.commit(scope(lab), ["add.txt"], "should fail", status.revision)).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    fake.write("host-box", "app/add.txt", "changed!box\n");
    await expect(workspaces.commit(scope(box), ["add.txt"], "stale content", status.revision)).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    fake.write("host-box", "app/add.txt", "new on box\n");
    await workspaces.commit(scope(box), ["add.txt"], "only add", status.revision);
    expect(fake.runGit("host-box", ["show", "--pretty=format:", "--name-only", "HEAD"]).trim()).toBe("add.txt");
    expect(fake.runGit("host-box", ["diff", "--cached", "--name-only"]).trim()).toBe("staged.txt");
    expect(fake.runGit("host-lab", ["log", "-1", "--format=%s"]).trim()).toBe("initial");
    const created = await workspaces.createWorktree(scope(box), "/srv/linked", "topic");
    expect(created).toMatchObject({
      ...scope(box),
      worktree: { root: "/srv/linked", branch: "topic", primary: false },
    });
    expect(await workspaces.openWorktree(scope(box), "/srv/linked")).toEqual(created);
    fake.write("host-box", "linked/dirty.txt", "keep until confirm\n");
    const preview = await workspaces.removePreview(scope(box), "/srv/linked");
    expect(preview).toMatchObject({ dirty: ["dirty.txt"], unpushed: [expect.stringContaining("only add")] });
    fake.write("host-box", "linked/dirty.txt", "changed same path\n");
    await expect(workspaces.removeWorktree(scope(box), preview.root, preview.revision)).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect((await workspaces.removePreview(scope(box), preview.root)).dirty).toEqual(preview.dirty);
    fake.write("host-box", "linked/later.txt", "new impact\n");
    await expect(workspaces.removeWorktree(scope(box), preview.root, preview.revision)).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    const current = await workspaces.removePreview(scope(box), preview.root);
    await expect(workspaces.removeWorktree(scope(box), current.root, current.revision)).resolves.toEqual({
      removed: true,
    });
    expect((await workspaces.worktrees(scope(box))).worktrees).toEqual([
      expect.objectContaining({ root: "/srv/app", branch: "main", primary: true }),
    ]);
    expect(workspaces.list("host-box").map(({ id }) => id)).toEqual([box.id]);
  } finally {
    await fixture.close();
  }
});

test("布局 CAS 按 Vault、主机和 Core 区分，冷数据包只带采纳修订和可移植布局", async () => {
  const fixture = await workspaceFixture();
  const external = await mkdtemp(path.join(tmpdir(), "huhu-target-export-"));
  const peek = vi.spyOn(fixture.core, "peek");
  try {
    const { box, lab, fake, vault, workspaces, deviceId, core } = fixture;
    const accepted: SpaceLayout = {
      tabs: [{ id: "private-tab", pane: { kind: "leaf", id: "private-pane", sessionId: requestId(6) } }],
    };
    const launched = await workspaces.launch({
      ...scope(box),
      baseVersion: 0,
      target: { kind: "tab" },
      provider: "shell",
      id: requestId(6),
    });
    const noStart = vi.spyOn(core, "ensure").mockRejectedValue(new Error("cold export started Core"));
    try {
      await expect(workspaces.writeLayout(scope(lab), 0, accepted)).rejects.toMatchObject({ code: "INVALID_INPUT" });
      const published = await Promise.allSettled([
        workspaces.writeLayout(scope(box), launched.workspace.version, accepted),
        workspaces.writeLayout(scope(box), launched.workspace.version, { tabs: [] }),
      ]);
      expect(published.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      const rejected = published.find((result) => result.status === "rejected");
      expect(rejected).toMatchObject({ reason: { code: "VERSION_CONFLICT" } });
      const current = await workspaces.layout(scope(box));
      const next = await workspaces.writeLayout(scope(box), current.version, accepted);
      expect(next.version).toBe(3);
      const key = targetDocument(vault.id, box.machineId, "fixture-engine-core", box.id);
      expect(key).toMatch(/^[a-z0-9][a-z0-9.-]{31}$/u);
      expect(key).not.toBe(targetDocument(vault.id, lab.machineId, "fixture-engine-core", box.id));
      expect(key).not.toBe(targetDocument(vault.id, box.machineId, "different-core", box.id));
      expect(key).not.toBe(targetDocument("other-vault", box.machineId, "fixture-engine-core", box.id));
      expect(readAcceptedTargetLayout(vault.files, deviceId, key)).toMatchObject({ revision: 3, layout: accepted });
      expect(fake.documents.get(key)).toEqual({ version: 3, value: accepted });
      const live = await workspacePackageSnapshot(vault, new AbortController().signal, core);
      expect(live?.bytes.toString()).toContain(box.id);
      peek.mockResolvedValue("absent");
      expect(await workspaces.layout(scope(box))).toMatchObject({ version: 3, writable: false });
      const snapshot = await workspacePackageSnapshot(vault, new AbortController().signal, core);
      expect(snapshot?.bytes).toEqual(live?.bytes);
      expect(snapshot?.bytes.toString()).not.toMatch(/private-|host-box|\/srv\/app|fixture-engine-core/u);
      const zip = path.join(external, "out.zip");
      const destination = path.join(external, "restored");
      const exported = await exportPackage(vault.files.root, zip, {
        computedFiles: new Map([[workspacePackagePath, snapshot!.bytes]]),
      });
      expect(exported.files.some((file) => file.path.startsWith(".huhu/runtime/"))).toBe(false);
      importPackage(zip, destination);
      const restored = await Vault.open(destination);
      try {
        const clean = new SpaceStore(catalog(destination), deviceId, undefined, { vaultRoot: destination });
        expect(clean.listRemote().find(({ id }) => id === box.id)).toMatchObject({
          root: "",
          binding: { status: "needs-binding" },
        });
        const layout = readWorkspacePackage(restored.files)?.[box.id];
        expect(leaves(layout!.tabs[0]!.pane)).toEqual([
          { kind: "leaf", id: "restored-pane-1", sessionId: null, unbound: true },
        ]);
        expect(await readFile(path.join(catalog(destination), `${box.id}.json`), "utf8")).not.toMatch(
          /host-box|\/srv\/app|fixture-engine-core/u,
        );
      } finally {
        await restored.close();
      }
      expect(noStart).not.toHaveBeenCalled();
    } finally {
      noStart.mockRestore();
    }
  } finally {
    peek.mockRestore();
    await fixture.close();
    await rm(external, { recursive: true, force: true });
  }
});

test("远端分栏按原进程保留，观察者无法借用控制证明，批量关闭只提交一次", async () => {
  const fixture = await workspaceFixture();
  const sockets: SocketView[] = [];
  try {
    const { workspaces, core, machines, box, fake } = fixture;
    const input = scope(box);
    const bridge = createTerminalBridge({ core, machines, sessions: { list: () => [] } as never });
    async function attach(id: string, observe = false) {
      const socket = new SocketView();
      sockets.push(socket);
      await bridge(id, socket as never, { cols: 80, rows: 24, observe });
      return socket;
    }
    const first = await workspaces.launch({
      ...input,
      baseVersion: 0,
      id: requestId(7),
      provider: "shell",
      target: { kind: "tab" },
    });
    const location = sessionPlacement(first.workspace.layout, first.terminal.id)!;
    const secondIntent = {
      ...input,
      id: requestId(8),
      provider: "shell" as const,
      target: { kind: "leaf", ...location, direction: "down" } as const,
    };
    await expect(workspaces.launch({ ...secondIntent, baseVersion: 0 })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(fake.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(1);
    const second = await workspaces.launch({ ...secondIntent, baseVersion: first.workspace.version });
    expect(second.workspace.layout.tabs.find(({ id }) => id === location.tab)?.pane).toMatchObject({
      kind: "split",
      axis: "rows",
    });
    const third = await workspaces.launch({
      ...input,
      baseVersion: second.workspace.version,
      id: requestId(9),
      provider: "shell",
      target: { kind: "tab" },
    });

    const row = fake.terminals.get(second.terminal.address)!;
    row.status = { state: "blocked" };
    row.status_ms = 1796024001000;
    expect((await workspaces.terminals(input)).terminals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ...second.terminal, connection: "live", attention: "blocked:1796024001000" }),
      ]),
    );
    const firstWs = await attach(first.terminal.id);
    const observer = await attach(first.terminal.id, true);
    const proof = firstWs.control();
    expect(proof).toEqual(expect.any(String));
    expect(observer.control()).toBeUndefined();
    const original = await machines.terminal(first.terminal.id);
    expect(hasRemoteTerminalControl(machines, original, proof)).toBe(true);
    expect(
      hasRemoteTerminalControl(
        machines,
        { ...original, identity: { ...original.identity, processGeneration: "replaced" } },
        proof,
      ),
    ).toBe(false);
    const existing = {
      ...input,
      baseVersion: third.workspace.version,
      sessionId: first.terminal.id,
      placementId: "same-generation",
      generation: first.receipt.processGeneration,
    };
    await expect(workspaces.place({ ...existing, generation: "replaced" })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    const kept = await workspaces.place(existing);
    expect(kept.layout).toEqual(third.workspace.layout);

    const secondWs = await attach(second.terminal.id);
    const thirdWs = await attach(third.terminal.id, true);
    expect(thirdWs.control()).toBeUndefined();
    const request = {
      ...input,
      baseVersion: kept.version,
      selection: { kind: "tabs" as const, ids: kept.layout.tabs.map(({ id }) => id) },
      observers: [third.terminal.id],
      controls: { [first.terminal.id]: proof!, [second.terminal.id]: secondWs.control()! },
    };
    const foreignChild = "box/t9";
    fake.terminals.set(foreignChild, {
      ...row,
      address: foreignChild,
      pid: 4344,
      labels: { "huhu.vault": "external-vault" },
      parent: second.terminal.address,
      die_with_parent: true,
    });
    expect((await workspaces.previewClose(request)).terminals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ address: second.terminal.address, action: "blocked" }),
        expect.objectContaining({ address: foreignChild, action: "blocked", parent: second.terminal.address }),
      ]),
    );
    fake.terminals.delete(foreignChild);
    const initialPreview = await workspaces.previewClose(request);
    expect(initialPreview.terminals.map(({ action }) => action)).toEqual(["terminate", "terminate", "blocked"]);
    firstWs.close();
    expect(hasRemoteTerminalControl(machines, original, proof)).toBe(false);
    const baseline = fake.calls.length;
    await expect(workspaces.close({ ...request, confirmation: initialPreview.confirmation })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(
      fake.calls.slice(baseline).filter(({ method }) => method === "doc.set" || method === "terminal.kill"),
    ).toEqual([]);
    const currentPreview = await workspaces.previewClose(request);
    expect(currentPreview.terminals.map(({ action }) => action)).toEqual(["blocked", "terminate", "blocked"]);
    const point = fake.calls.length;
    await expect(workspaces.close({ ...request, confirmation: currentPreview.confirmation })).rejects.toMatchObject({
      code: "PERMISSION_DENIED",
    });
    expect(fake.calls.slice(point).filter(({ method }) => ["doc.set", "terminal.kill"].includes(method))).toEqual([]);
    const one = { ...request, selection: { kind: "session" as const, id: second.terminal.id } };
    const impact = await workspaces.previewClose(one);
    const closed = await workspaces.close({ ...one, confirmation: impact.confirmation });
    expect(closed).toMatchObject({
      version: kept.version + 1,
      results: [{ address: second.terminal.address, state: "ended" }],
    });
    expect(sessionPlacement(closed.layout, first.terminal.id)).not.toBeNull();
    expect(sessionPlacement(closed.layout, second.terminal.id)).toBeNull();
    expect(
      fake.calls
        .slice(point)
        .filter(({ method }) => method === "doc.set" || method === "terminal.kill")
        .map(({ method, params }) => [method, params.terminal]),
    ).toEqual([
      ["terminal.kill", second.terminal.address],
      ["doc.set", undefined],
    ]);
    expect([...fake.terminals.values()].map(({ state }) => state)).toEqual(["live", "finished", "live"]);
    expect(fake.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(3);
  } finally {
    for (const socket of sockets) socket.close();
    await fixture.close();
  }
});

test("远端断线保留原布局与地址并撤销旧租约，核对同一代后才重附着", async () => {
  const fixture = await workspaceFixture();
  try {
    const { box, workspaces, machines, core, fake } = fixture;
    const input = scope(box);
    const original = await workspaces.launch({
      ...input,
      baseVersion: 0,
      provider: "shell",
      id: requestId(189),
      target: { kind: "tab" },
    });
    const id = original.terminal.id;
    const bridge = createTerminalBridge({ machines, core, sessions: {} as never });
    const old = new SocketView();
    await bridge(id, old as never, { cols: 80, rows: 24, observe: false });
    const oldProof = old.control();
    expect(oldProof).toEqual(expect.any(String));
    const address = original.terminal.address;
    const machine = fake.machines.get("box")!;
    machine.state = "unreachable";
    await machines.list(false);
    expect(old.readyState).not.toBe(old.OPEN);
    old.emit("message", Buffer.from("during-offline"), true);
    expect(await workspaces.layout(input)).toMatchObject({
      layout: original.workspace.layout,
      version: original.workspace.version,
      writable: false,
    });
    expect(await workspaces.terminals(input)).toMatchObject({
      ready: false,
      terminals: [{ id, address, connection: "unknown" }],
    });
    const runCount = fake.calls.filter(({ method }) => method === "terminal.run").length;
    await expect(
      workspaces.launch({
        ...input,
        baseVersion: original.workspace.version,
        provider: "shell",
        id: requestId(190),
        target: { kind: "tab" },
      }),
    ).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    await expect(
      workspaces.writeLayout(input, original.workspace.version, original.workspace.layout),
    ).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    await expect(workspaces.file(input, "readme.txt")).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    await expect(workspaces.commit(input, ["readme.txt"], "offline", "old")).rejects.toMatchObject({
      code: "HERDR_UNAVAILABLE",
    });
    const target = { id: box.machineId, name: "box" };
    const connection = machines.connect(target);
    expect(machines.connect(target)).toBe(connection);
    expect(await connection).toMatchObject({ state: "connected" });
    expect(await workspaces.terminals(input)).toMatchObject({
      ready: true,
      terminals: [{ id, address, connection: "live", generation: original.receipt.processGeneration }],
    });
    const fresh = new SocketView();
    await bridge(id, fresh as never, { cols: 90, rows: 30, observe: false });
    expect(fresh.control()).toEqual(expect.any(String));
    expect(fresh.control()).not.toBe(oldProof);
    old.emit("message", Buffer.from("stale-lease"), true);
    fresh.emit("message", Buffer.from("verified-input"), true);
    await expect.poll(() => Buffer.concat(fake.input).toString()).toContain("verified-input");
    expect(Buffer.concat(fake.input).toString()).not.toMatch(/during-offline|stale-lease/);

    await machines.change("rename", target, "renamed");
    expect(fresh.readyState).not.toBe(fresh.OPEN);
    const renamedAddress = address.replace("box/", "renamed/");
    expect(await workspaces.terminals(input)).toMatchObject({
      ready: true,
      terminals: [{ id, address: renamedAddress, connection: "live", generation: original.receipt.processGeneration }],
    });
    const previous = fake.terminals.get(renamedAddress)!;
    fake.terminals.set(renamedAddress, {
      ...previous,
      created_ms: previous.created_ms + 1,
      pid: previous.pid + 1,
      labels: {},
    });
    const rejected = await workspaces.terminals(input);
    expect(rejected).toMatchObject({
      ready: true,
      terminals: [{ id, address: renamedAddress, connection: "invalid" }],
    });
    expect(rejected.terminals[0]).not.toHaveProperty("generation");
    await expect(bridge(id, new SocketView() as never, { cols: 80, rows: 24, observe: false })).rejects.toBeDefined();
    expect(fake.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(runCount);
  } finally {
    await fixture.close();
  }
});

test("远端传入失败清理部分写入，断线后从原机器继续清理", async () => {
  const fixture = await workspaceFixture();
  const socket = new SocketView();
  try {
    const { workspaces, core, machines, box, fake, vault, spaces } = fixture;
    const input = scope(box);
    const launched = await workspaces.launch({
      ...input,
      id: requestId(16),
      baseVersion: 0,
      target: { kind: "tab" },
      provider: "shell",
    });
    const bridge = createTerminalBridge({ core, machines, sessions: { list: () => [] } as never });
    await bridge(launched.terminal.id, socket as never, { cols: 80, rows: 24, observe: false });
    const client = await core.ensure();
    const originalCall = client.call.bind(client);
    const { api, capabilities } = capabilityFixture(vault.files, fixture.root);
    const staging = registerWorkbenchTransfer(api, {} as never, spaces, core, machines, workspaces);
    const transfer = capabilities.get("homecli.workspaces.local.terminalFile")!;
    const payload = Buffer.from([0, 32, 255, 13]);
    const request = {
      ...input,
      sessionId: launched.terminal.id,
      controlId: socket.control(),
      name: "proof.txt",
      data: payload.toString("base64"),
    };
    const deliver = (signal: AbortSignal) => transfer.handler({ signal } as never, request);
    const machine = fake.machines.get("box")!;
    for (const offline of [false, true]) {
      const cancel = new AbortController();
      const interrupted = vi.spyOn(client, "call").mockImplementation(async (method, params, signal) => {
        const reply = await originalCall(method, params, signal);
        const args = (params as { argv?: string[] } | undefined)?.argv;
        if (method === "machine.exec" && args?.[2]?.includes("base64")) {
          if (offline) machine.state = "unreachable";
          cancel.abort();
        }
        return reply;
      });
      try {
        await expect(deliver(cancel.signal)).rejects.toThrow();
      } finally {
        interrupted.mockRestore();
      }
      const leftovers = await readdir(fake.temp("host-box"));
      if (offline) {
        expect(leftovers).toHaveLength(1);
        machine.state = "connected";
        const restarted = registerWorkbenchTransfer(api, {} as never, spaces, core, machines, workspaces);
        await restarted.drain(new AbortController().signal);
      } else expect(leftovers).toEqual([]);
      expect(await readdir(fake.temp("host-box"))).toEqual([]);
      const late = fake.calls.findLast(
        ({ method, params }) =>
          method === "machine.exec" && (params.argv as string[] | undefined)?.[2]?.includes("base64"),
      );
      const lateReply = await originalCall<{ code: number }>("machine.exec", late!.params);
      expect(lateReply.code).not.toBe(0);
      expect(await readdir(fake.temp("host-box"))).toEqual([]);
    }
    const saved = (await deliver(new AbortController().signal)) as { path: string };
    expect(fake.readTransfer("host-box", saved.path)).toEqual(payload);
    await staging.drain(new AbortController().signal);
    expect(fake.readTransfer("host-box", saved.path)).toEqual(payload);
    const successful = await readdir(fake.temp("host-box"));
    const demoted = vi.spyOn(client, "call").mockImplementation(async (method, params, signal) => {
      const reply = await originalCall(method, params, signal);
      if (method === "machine.exec" && (params as { argv?: string[] } | undefined)?.argv?.[2]?.includes("base64"))
        socket.close();
      return reply;
    });
    try {
      await expect(deliver(new AbortController().signal)).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
      expect(await readdir(fake.temp("host-box"))).toEqual(successful);
    } finally {
      demoted.mockRestore();
    }
  } finally {
    socket.close();
    await fixture.close();
  }
});

test("远端候选索引与已确认内容不同会拒绝发布且保留其他暂存", { timeout: 20_000 }, async () => {
  const fixture = await workspaceFixture();
  try {
    const { box, fake, core, workspaces } = fixture;
    const input = scope(box);
    fake.write("host-box", "app/readme.txt", "first version\n");
    fake.write("host-box", "app/staged.txt", "keep staged\n");
    fake.runGit("host-box", ["add", "--", "staged.txt"]);
    const reviewed = await workspaces.changes(input);
    const before = fake.runGit("host-box", ["rev-parse", "HEAD"]);
    const client = await core.ensure();
    const original = client.call.bind(client);
    const racing = vi.spyOn(client, "call").mockImplementation((method, params, signal) => {
      const args = (params as { argv?: string[] } | undefined)?.argv;
      if (method === "machine.exec" && args?.includes("huhu-reviewed-commit")) {
        fake.write("host-box", "app/readme.txt", "raced version\n");
      }
      return original(method, params, signal);
    });
    try {
      await expect(workspaces.commit(input, ["readme.txt"], "reviewed", reviewed.revision)).rejects.toMatchObject({
        code: "VERSION_CONFLICT",
      });
    } finally {
      racing.mockRestore();
    }
    expect(fake.runGit("host-box", ["rev-parse", "HEAD"])).toBe(before);
    expect(fake.runGit("host-box", ["diff", "--cached", "--name-only"]).trim()).toBe("staged.txt");
    expect(fake.runGit("host-box", ["show", ":staged.txt"])).toBe("keep staged\n");
    await expect(workspaces.diff(input, "readme.txt", reviewed.revision)).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
  } finally {
    await fixture.close();
  }
});

test("target paths preserve roots, use Windows separators and case, and match whole POSIX segments", () => {
  expect(terminalDirectory("linux", "/srv/app///")).toBe("/srv/app");
  expect(terminalDirectory("linux", "/")).toBe("/");
  expect(terminalDirectory("linux", "relative")).toBeNull();
  expect(containsTerminalDirectory("linux", "/srv/app", "/srv/apple")).toBe(false);
  expect(containsTerminalDirectory("linux", "/srv/app", "/srv/APP")).toBe(false);
  expect(containsTerminalDirectory("linux", "/", "/srv/app")).toBe(true);
  const win = terminalDirectory("win32", "C:/Users/Huhu/");
  expect(win).toBe(String.raw`C:\Users\Huhu`);
  expect(directoryKey("win32", win!)).toBe(String.raw`c:\users\huhu`);
  expect(terminalDirectory("win32", "C:/")).toBe("C:\\");
  expect(terminalDirectory("win32", "//Host/Share")).toBe("\\\\Host\\Share\\");
  expect(containsTerminalDirectory("win32", "c:/Users/HUHU", "C:/users/huhu/project")).toBe(true);
  expect(terminalDirectory("win32", "\\unknown-volume")).toBeNull();
});

test("会话行只投影与原进程代次匹配的受控归属", async () => {
  const fixture = await workspaceFixture();
  try {
    const { root, vault, core, fake, machines, spaces, workspaces, box, deviceId } = fixture;
    const local = spaces.save({ name: "本机", root }, true);
    const identity = await identifyCore(await core.ensure());
    const remote = await machines.launchProgram({ id: box.machineId, name: "box" }, box.root, requestId(201), {
      argv: ["/bin/sh"],
      controlled: true,
    });
    const manual = await workspaces.launch({
      ...scope(box),
      baseVersion: 0,
      target: { kind: "tab" },
      provider: "shell",
      id: requestId(202),
    });
    const rootFacts = { state: "live", finished_ms: null, exit_code: null, pid: 7120, created_ms: 1_796_024_000_000 };
    const localRows = [{ controlled: "codex" as const }, { dispatchOwned: true as const }].map((origin, i) => {
      const address = `t${8 + i}`;
      const launchReceipt: LaunchReceipt = {
        vaultId: vault.id,
        machineId: deviceId,
        intentHash: "intent",
        executionHash: "execution",
        argvHash: null,
        attempt: {
          id: `attempt-${i}`,
          core: identity,
          binding: { address, pid: rootFacts.pid, createdMs: rootFacts.created_ms },
        },
      };
      const record = {
        id: `sess-local-${i}`,
        name: address,
        provider: "codex",
        requestId: `request-${i}`,
        spaceId: local.id,
        state: "running",
        launchReceipt,
        ...origin,
      };
      const terminal = { ...rootFacts, address, cwd: root, labels: launchLabels(vault.id, record) };
      fake.terminals.set(address, terminal);
      return { record, terminal };
    });
    const { api, capabilities } = capabilityFixture(vault.files, root, vault.id);
    const sessions = {
      find: (id: string) => localRows.find(({ record }) => record.id === id)?.record,
      workspaceTerminalFacts: async () => ({
        roots: new Map(localRows.map((row) => [row.record.id, row])),
        terminals: new Map(localRows.map(({ terminal }) => [terminal.address, terminal])),
      }),
    };
    registerWorkbenchAgents(api, sessions as never, spaces, core, machines, workspaces);
    const caller = { caller: "desktop", signal: new AbortController().signal } as never;
    const read = async () =>
      LiveTerminalsSchema.parse(await capabilities.get("homecli.sessions.live")!.handler(caller, {})).agents;
    fake.terminals.set("box/t9", {
      ...rootFacts,
      address: "box/t9",
      cwd: box.root,
      parent: remote.address,
      die_with_parent: true,
      labels: {},
    });

    const before = await read();
    expect(
      before
        .filter(({ controlled }) => controlled)
        .map(({ address }) => address)
        .sort(),
    ).toEqual([remote.address, "t8", "t9"].sort());
    expect(before.find(({ address }) => address === manual.terminal.address)).toMatchObject({ external: false });
    expect(before.find(({ address }) => address === "box/t9")).toMatchObject({
      parentId: before.find(({ address }) => address === remote.address)?.id,
      external: true,
    });
    const scoped = WorkbenchAgentSchema.array().parse(
      await capabilities.get("homecli.sessions.agents")!.handler(caller, scope(local)),
    );
    expect(scoped.map(({ controlled }) => controlled)).toEqual([true, true]);

    const child = fake.terminals.get("box/t9")!;
    const childId = before.find(({ address }) => address === child.address)!.id;
    child.status = { state: "done", app: "pi" };
    child.status_ms = child.created_ms + 1;
    expect((await read()).find(({ id }) => id === childId)).toMatchObject({
      activity: "done",
      completedAt: child.status_ms,
    });
    child.status_ms++;
    expect((await read()).find(({ id }) => id === childId)?.completedAt).toBe(child.status_ms);
    child.status = { state: "idle", app: "pi" };
    const standby = (await read()).find(({ id }) => id === childId);
    expect(standby?.activity).toBe("waiting");
    expect(standby).not.toHaveProperty("completedAt");
    child.status = { state: "blocked", app: "pi" };
    expect((await read()).find(({ id }) => id === childId)?.activity).toBe("action");

    fake.terminals.get(remote.address)!.created_ms++;
    fake.terminals.set("t8", { ...localRows[0]!.terminal, pid: rootFacts.pid + 1 });
    const after = await read();
    expect(after.find(({ address }) => address === remote.address)).not.toHaveProperty("controlled");
    expect(after.find(({ address }) => address === "t8")).not.toHaveProperty("controlled");
    expect(after.find(({ address }) => address === "t9")?.controlled).toBe(true);
  } finally {
    await fixture.close();
  }
});

test("live discovery groups every process by same-machine longest root and saves only on confirmation", async () => {
  const f = await workspaceFixture();
  try {
    const { workspaces, spaces, core, machines, fake, vault, box, lab } = f;
    for (const host of ["host-box", "host-lab"]) fake.makeDirectory(host, "app/.git/deep");
    const deep = await workspaces.save({ name: "Box nested", machineId: "host-box", directory: "/srv/app/.git" });
    const local = spaces.save({ name: "Local", root: f.root }, true);
    const { api, capabilities } = capabilityFixture(vault.files, f.root);
    const agents = registerWorkbenchAgents(api, { list: () => [] } as never, spaces, core, machines, workspaces);
    const signal = new AbortController().signal;
    const caller = { caller: "desktop", signal } as never;
    const live = () => capabilities.get("homecli.sessions.live")!.handler(caller, {}) as Promise<LiveTerminals>;
    const row = {
      pid: 7120,
      created_ms: 1_796_024_000_000,
      state: "live",
      labels: {},
      finished_ms: null,
      exit_code: null,
    };
    for (const [address, cwd] of Object.entries({
      t8: f.root,
      "box/t3": "/srv/app/",
      "box/t4": "/srv/app/.git/deep",
      "lab/t3": "/srv/app/.git/deep",
      "box/t5": "/srv/apple",
      "box/t6": "/srv/apple/",
      "box/t7": "/srv/apple/nested",
      "lab/t5": "/srv/apple",
      "box/t8": undefined,
      "box/t9": "/",
    })) {
      fake.terminals.set(address, { ...row, address, ...(cwd && { cwd }) });
    }
    fake.terminals.set("box/t10", { ...row, address: "box/t10", cwd: "/srv/ended", state: "finished", exit_code: 0 });
    fake.terminals.set("box/t11", { ...row, address: "box/t11", cwd: "/srv/temp" });
    const stored = await readdir(catalog(f.root));
    const snapshot = await live();
    const owner = (address: string) => snapshot.agents.find((agent) => agent.address === address)?.spaceId;
    expect(snapshot.agents).toHaveLength(11);
    expect(owner("t8")).toBe(local.id);
    await expect(agents.hasActiveSpace(local.id, signal)).resolves.toBe(true);
    fake.terminals.get("t8")!.state = "finished";
    await expect(agents.hasActiveSpace(local.id, signal)).resolves.toBe(false);
    expect(owner("box/t3")).toBe(box.id);
    expect(owner("box/t4")).toBe(deep.id);
    expect(owner("lab/t3")).not.toBe(lab.id); // Git 的内部目录不是 Lab 工作树的可核实子目录。
    expect(owner("box/t5")).toBe(owner("box/t6"));
    expect(owner("box/t5")).not.toBe(owner("box/t7"));
    expect(owner("box/t5")).not.toBe(owner("lab/t5"));
    expect(snapshot.spaces).toContainEqual({ id: owner("box/t8"), name: "box", root: null, machineId: "host-box" });
    expect(snapshot.spaces).toContainEqual({ id: owner("box/t9"), name: "/", root: "/", machineId: "host-box" });
    expect(await readdir(catalog(f.root))).toEqual(stored);

    const save = (input: unknown) => capabilities.get("homecli.workspaces.saveDiscovered")!.handler(caller, input);
    const agentId = (address: string) => snapshot.agents.find((agent) => agent.address === address)?.id;
    const unknown = { id: owner("box/t8"), agentId: agentId("box/t8"), name: "Without cwd" };
    await expect(save(unknown)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const saved = await save({ ...unknown, name: "Selected", directory: "/srv/app/.git" });
    expect(saved).toMatchObject({ id: deep.id });
    expect((await live()).agents.find(({ address }) => address === "box/t8")?.spaceId).toBe(deep.id);
    const beforeSave = (await readdir(catalog(f.root))).length;
    const discoveredInput = { id: owner("box/t11"), agentId: agentId("box/t11"), name: "常用 Space" };
    const writes = await Promise.all([save(discoveredInput), save(discoveredInput)]);
    expect(writes[0]).toEqual(writes[1]);
    expect(await readdir(catalog(f.root))).toHaveLength(beforeSave + 1);
    expect((await live()).agents.find(({ address }) => address === "box/t11")?.spaceId).toBe(
      (writes[0] as { id: string }).id,
    );
    fake.terminals.get("box/t11")!.state = "finished";
    expect((await live()).agents.some(({ address }) => address === "box/t11")).toBe(false);
    expect(spaces.listRemote("host-box")).toContainEqual(writes[0]);
    // 回执丢失后前端按原参数重试：进程已结束、派生记录已清理，也幂等返回同一个持久 Space，不再要求重新确认目录。
    expect(await save(discoveredInput)).toEqual(writes[0]);
    expect(await readdir(catalog(f.root))).toHaveLength(beforeSave + 1);
    const derived = snapshot.spaces.find(({ id }) => id === owner("box/t5"))!;
    fake.terminals.get("box/t5")!.state = "finished";
    expect((await live()).spaces.some(({ id }) => id === derived.id)).toBe(true);
    fake.machines.get("box")!.state = "unreachable";
    expect((await live()).agents.find(({ address }) => address === "box/t6")?.offline).toBe(true);
    fake.terminals.get("box/t6")!.state = "finished";
    expect((await live()).spaces.some(({ id }) => id === derived.id)).toBe(true);
    fake.machines.get("box")!.state = "connected";
    expect((await live()).spaces.some(({ id }) => id === derived.id)).toBe(false);
    expect(fake.calls.some(({ method, params }) => method.startsWith("doc.") && params.name === "herdr-app")).toBe(
      false,
    );
  } finally {
    await f.close();
  }
});

test("同一代次内改为其他 Vault 的远端进程在缺失复核后立即移除", async () => {
  const f = await workspaceFixture();
  try {
    const { workspaces, spaces, core, machines, fake, vault } = f;
    const { api, capabilities } = capabilityFixture(vault.files, f.root);
    registerWorkbenchAgents(api, { list: () => [] } as never, spaces, core, machines, workspaces);
    const caller = { caller: "desktop", signal: new AbortController().signal } as never;
    const live = () => capabilities.get("homecli.sessions.live")!.handler(caller, {}) as Promise<LiveTerminals>;
    const row = {
      pid: 7120,
      created_ms: 1_796_024_000_000,
      state: "live",
      labels: {},
      finished_ms: null,
      exit_code: null,
      cwd: "/srv/handover",
    };
    fake.terminals.set("box/t40", { ...row, address: "box/t40", title: "交接前的私密标题" });
    const first = await live();
    expect(first.agents.some(({ address }) => address === "box/t40")).toBe(true);
    const shown = first.spaces.some(({ root }) => root === "/srv/handover");
    expect(shown).toBe(true);
    // 同一进程代次内归属改为其他 Vault：列表初筛已排除它，terminal.get 复核取回的最新事实也必须通过归属校验。
    fake.terminals.get("box/t40")!.labels = { "huhu.vault": "other-vault", "huhu.session": "handover" };
    const after = await live();
    expect(
      after.agents.some(
        ({ address, title, cwd }) => address === "box/t40" || title.includes("私密") || cwd === "/srv/handover",
      ),
    ).toBe(false);
    expect(after.spaces.some(({ root }) => root === "/srv/handover")).toBe(false);
    expect(JSON.stringify(await live())).not.toContain("handover");
  } finally {
    await f.close();
  }
});

test("外部终端只读观察不取得控制权也不改变进程", async () => {
  const f = await workspaceFixture();
  try {
    const { workspaces, spaces, core, machines, fake, vault } = f;
    const { api, capabilities } = capabilityFixture(vault.files, f.root);
    const sessions = { list: () => [] } as never;
    registerWorkbenchAgents(api, sessions, spaces, core, machines, workspaces);
    const row = {
      pid: 7120,
      created_ms: 1_796_024_000_000,
      state: "live",
      labels: {},
      finished_ms: null,
      exit_code: null,
      cwd: "/srv/app",
    };
    fake.terminals.set("t8", { ...row, address: "t8", argv: ["bash"] });
    fake.terminals.set("box/t23z", {
      ...row,
      address: "box/t23z",
      title: "外部 Pi",
      status: { app: "pi", state: "blocked" },
    });
    fake.terminals.set("box/t99", {
      ...row,
      address: "box/t99",
      cwd: "/srv/secret",
      title: "其他 Vault 的私密会话",
      labels: { "huhu.vault": "other-vault", "huhu.session": "foreign-session" },
    });
    fake.terminals.set("t97", {
      ...row,
      address: "t97",
      cwd: "/srv/foreign-local",
      title: "其他 Vault 的本机会话",
      argv: ["bash"],
      labels: { "huhu.vault": "other-vault", "huhu.session": "foreign-local" },
    });
    fake.terminals.set("box/t98", { ...row, address: "box/t98", labels: { "huhu.vault": "fixture-vault" } });
    const caller = { caller: "desktop", signal: new AbortController().signal } as never;
    const live = (await capabilities.get("homecli.sessions.live")!.handler(caller, {})) as LiveTerminals;
    const attach = (agentId: string) =>
      capabilities.get("homecli.sessions.attach")!.handler(caller, { agentId }) as Promise<{ sessionId: string }>;
    const external = live.agents.find(({ address }) => address === "box/t23z")!;
    await expect(attach("box/t23z")).rejects.toBeDefined();
    // 其他 Vault 的受控终端不进入当前 Vault 的 Agent 列表，也不产生派生 Space（标题、地址、目录均不外泄）。
    expect(live.agents.map(({ address }) => address)).not.toEqual(expect.arrayContaining(["box/t99"]));
    expect(
      live.agents.some(
        ({ address, title, cwd }) =>
          ["box/t99", "t97"].includes(address ?? "") ||
          title.includes("其他 Vault") ||
          cwd === "/srv/secret" ||
          cwd === "/srv/foreign-local",
      ),
    ).toBe(false);
    expect(live.spaces.some(({ root }) => root === "/srv/secret" || root === "/srv/foreign-local")).toBe(false);
    // 当前 Vault 自己的受控终端仍被发现，但外部附着拒绝受控进程。
    await expect(attach(live.agents.find(({ address }) => address === "box/t98")!.id)).rejects.toMatchObject({
      code: "PERMISSION_DENIED",
    });
    const { sessionId } = await attach(external.id);
    expect(await attach(external.id)).toEqual({ sessionId });
    const local = await attach(live.agents.find(({ address }) => address === "t8")!.id);
    expect(local.sessionId).not.toBe(sessionId);
    expect(await machines.terminal(sessionId)).toMatchObject({
      view: { address: "box/t23z" },
      identity: { external: true },
    });
    const bridge = createTerminalBridge({ sessions, core, machines });
    const a = new SocketView();
    const b = new SocketView();
    const opts = { cols: 80, rows: 25, observe: false };
    await bridge(sessionId, a as never, opts);
    await bridge(sessionId, b as never, opts);
    expect(a.control()).toBeUndefined();
    expect(b.messages).toContainEqual({ type: "mode", mode: "observe" });
    expect(hasRemoteTerminalControl(machines, await machines.terminal(sessionId), a.control())).toBe(false);
    a.emit("message", Buffer.from("fixture-input"), true);
    b.emit("message", Buffer.from("not-controller"), true);
    a.close();
    expect(fake.input.map(String)).not.toContain("fixture-input");
    expect(b.control()).toBeUndefined();
    b.close();
    expect(fake.terminals.get("box/t23z")?.state).toBe("live");
    fake.terminals.get("box/t23z")!.pid++;
    await expect(machines.terminal(sessionId)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(attach(external.id)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    // 进程代次变化后的列表核对会回收旧的外部附着记录，旧会话 ID 不再能被桥接复用，必须重新附着。
    await expect(machines.terminal(sessionId)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
    expect(
      fake.calls.some(({ method }) =>
        ["terminal.run", "terminal.kill", "terminal.label", "terminal.keep"].includes(method),
      ),
    ).toBe(false);
  } finally {
    await f.close();
  }
});

test("仅允许在原机器和原 Space 显式接管外部根进程", async () => {
  const f = await workspaceFixture();
  try {
    const { vault, root, spaces, core, machines, workspaces, box, lab, fake } = f;
    const { api, capabilities } = capabilityFixture(vault.files, root, vault.id);
    registerWorkbenchAgents(api, { list: () => [] } as never, spaces, core, machines, workspaces);
    const address = "box/t23z";
    fake.terminals.set(address, {
      address,
      pid: 7120,
      created_ms: 1_796_024_000_000,
      state: "live",
      labels: {},
      finished_ms: null,
      exit_code: null,
      cwd: "/srv/app",
      argv: ["bash"],
    });
    const caller = { caller: "desktop", signal: new AbortController().signal } as never;
    const live = (await capabilities.get("homecli.sessions.live")!.handler(caller, {})) as LiveTerminals;
    const agent = live.agents.find((row) => row.address === address)!;
    expect(agent).toMatchObject({ external: true, spaceId: box.id });
    const take = (space: typeof box) =>
      capabilities
        .get("homecli.sessions.takeover")!
        .handler(caller, { agentId: agent.id, spaceId: space.id, spaceRevision: space.revision }) as Promise<{
        sessionId: string;
        generation: string;
      }>;
    await expect(take(lab)).rejects.toMatchObject({ code: "PERMISSION_DENIED" });
    const result = await take(box);
    expect(await machines.terminal(result.sessionId)).toMatchObject({
      view: { address },
      identity: { external: false, spaceId: box.id, processGeneration: result.generation },
    });
    expect(fake.calls.filter((row) => row.method === "terminal.label")).toHaveLength(1);
    expect(fake.calls.some((row) => row.method === "terminal.run" || row.method === "terminal.kill")).toBe(false);
  } finally {
    await f.close();
  }
});

test("目标 Space 重复创建打开原配置，编辑目录保留已生成的布局和进程，并阻止删除活动或待核对项", async () => {
  const fixture = await workspaceFixture();
  try {
    const { box, lab, workspaces, fake, spaces } = fixture;
    expect(box.colorSlot).not.toEqual(lab.colorSlot);
    expect(await workspaces.save({ machineId: box.machineId, name: "重复", directory: "/srv/app/." })).toEqual(box);
    await expect(
      workspaces.save({ machineId: box.machineId, name: "无效", directory: "/srv/absent" }),
    ).rejects.toThrow();
    expect(workspaces.list()).toEqual(expect.arrayContaining([box, lab]));
    expect(fake.terminals.size).toBe(0);

    const launched = await workspaces.launch({
      ...scope(box),
      baseVersion: 0,
      provider: "shell",
      id: requestId(95),
      target: { kind: "tab" },
    });
    const edited = await workspaces.save({
      id: box.id,
      revision: box.revision,
      machineId: box.machineId,
      name: "新名称",
      directory: "/srv/app/.git",
    });
    expect(edited).toMatchObject({
      id: box.id,
      root: "/srv/app/.git",
      colorSlot: box.colorSlot,
      revision: box.revision + 1,
    });
    expect((await workspaces.layout(scope(edited))).layout).toEqual(launched.workspace.layout);
    expect(fake.terminals.get(launched.terminal.address)?.cwd).toBe("/srv/app");
    await expect(workspaces.delete(scope(edited))).rejects.toThrow("还有运行中或待核实的会话");
    const current = await workspaces.layout(scope(edited));
    const inspect = { ...scope(edited), baseVersion: current.version, selection: { kind: "space" as const } };
    const { confirmation } = await workspaces.previewClose(inspect);
    await expect(workspaces.close({ ...inspect, confirmation, inspect: true })).resolves.toMatchObject({
      layout: current.layout,
    });
    await expect(workspaces.delete(scope(edited))).rejects.toThrow("还有运行中或待核实的会话");
    fake.machines.get("box")!.state = "unreachable";
    await expect(workspaces.delete(scope(edited))).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    fake.machines.get("box")!.state = "connected";
    const terminal = fake.terminals.get(launched.terminal.address)!;
    fake.terminals.delete(terminal.address);
    await expect(workspaces.delete(scope(edited))).rejects.toThrow("还有运行中或待核实的会话");
    fake.terminals.set(terminal.address, { ...terminal, state: "finished" });
    await expect(workspaces.delete(scope(edited))).resolves.toEqual({ ok: true });
    expect(spaces.listRemote()).toEqual([lab]);
    expect(fake.terminals.get(terminal.address)?.cwd).toBe("/srv/app");
    expect(fake.runGit("host-box", ["show", "HEAD:readme.txt"])).toContain("host-box content");
  } finally {
    await fixture.close();
  }
});

test("外部进程按同机检出与公共 Git 目录归属，单项指定随代次且保留附着身份", async () => {
  const fixture = await workspaceFixture();
  try {
    const { core, machines, spaces, workspaces, box, lab, fake, vault, root } = fixture;
    fake.makeDirectory("host-box", "linked");
    fake.runGit("host-box", ["worktree", "add", "-b", "review", "../linked"]);
    fake.makeDirectory("host-box", "linked/src");
    fake.makeDirectory("host-box", "app/vendor");
    fake.runGit("host-box", ["init", "-b", "nested"], "app/vendor");
    fake.makeDirectory("host-box", "app2");
    fake.makeDirectory("host-lab", "linked/src");
    const { api, capabilities } = capabilityFixture(vault.files, root, vault.id);
    registerWorkbenchAgents(api, { find: () => undefined } as never, spaces, core, machines, workspaces);
    const caller = { caller: "desktop", signal: new AbortController().signal } as never;
    const live = () => capabilities.get("homecli.sessions.live")!.handler(caller, {}) as Promise<LiveTerminals>;
    const made = {
      pid: 7181,
      created_ms: 1_796_024_000_000,
      state: "live",
      labels: {},
      finished_ms: null,
      exit_code: null,
    };
    fake.terminals.set("box/t9", {
      ...made,
      address: "box/t9",
      cwd: "/srv/linked/src",
      foreground: { cwd: "/srv/temp" },
    });
    fake.terminals.set("box/t10", { ...made, address: "box/t10", cwd: "/srv/app/vendor" });
    fake.terminals.set("box/t11", { ...made, address: "box/t11", cwd: "/srv/app2" });
    fake.terminals.set("box/t12", { ...made, address: "box/t12", cwd: "/srv/app2" });
    fake.terminals.set("lab/t9", { ...made, address: "lab/t9", cwd: "/srv/linked/src" });
    const launched = await workspaces.launch({
      ...scope(box),
      baseVersion: 0,
      target: { kind: "tab" },
      provider: "shell",
      id: requestId(138),
      checkoutRoot: "/srv/linked",
    });
    fake.terminals.get(launched.terminal.address)!.foreground = { cwd: "/srv/app/vendor" };
    const initial = await live();
    const row = (snapshot: LiveTerminals, address: string) =>
      snapshot.agents.find((agent) => agent.address === address)!;
    expect(row(initial, "box/t9")).toMatchObject({
      spaceId: box.id,
      machineId: box.machineId,
      checkoutRoot: "/srv/linked",
      branch: "review",
      external: true,
      cwd: "/srv/linked/src",
      currentCwd: "/srv/temp",
    });
    expect(row(initial, launched.terminal.address)).toMatchObject({
      spaceId: box.id,
      checkoutRoot: "/srv/linked",
      external: false,
      currentCwd: "/srv/app/vendor",
    });
    for (const address of ["box/t10", "box/t11", "lab/t9"])
      expect(initial.spaces.some(({ id }) => id === row(initial, address).spaceId)).toBe(true);
    expect(row(initial, "box/t11").spaceId).toBe(row(initial, "box/t12").spaceId);
    const checkoutReads = () =>
      fake.calls.filter(
        ({ method, params }) =>
          method === "machine.exec" &&
          Array.isArray(params.argv) &&
          params.argv.includes("worktree") &&
          params.argv.includes("--porcelain"),
      ).length;
    const reads = checkoutReads();
    await live();
    expect(checkoutReads()).toBe(reads);
    const uncertain = fake.terminals.get("box/t12")!;
    Object.assign(uncertain, { pid: null, reason: "lost" });
    expect(row(await live(), "box/t12")).toMatchObject({ id: row(initial, "box/t12").id, offline: true });
    Object.assign(uncertain, { pid: made.pid, reason: null });
    expect(row(await live(), "box/t12").offline).toBeUndefined();

    const attach = (agentId: string) => capabilities.get("homecli.sessions.attach")!.handler(caller, { agentId });
    const assign = (agentId: string, space: typeof box) =>
      capabilities.get("homecli.sessions.assignSpace")!.handler(caller, { agentId, ...scope(space) });
    const original = row(initial, "box/t11");
    const attachment = await attach(original.id);
    await expect(assign(original.id, lab)).rejects.toBeDefined();
    await expect(assign(original.id, box)).resolves.toMatchObject({ id: box.id });
    expect(await attach(original.id)).toEqual(attachment);
    registerWorkbenchAgents(api, { find: () => undefined } as never, spaces, core, machines, workspaces);
    const moved = await live();
    expect(row(moved, "box/t11")).toMatchObject({ id: original.id, spaceId: box.id, cwd: "/srv/app2", external: true });
    expect(row(moved, "box/t12").spaceId).toBe(row(initial, "box/t12").spaceId);
    fake.terminals.get("box/t11")!.created_ms++;
    const replacement = row(await live(), "box/t11");
    expect(replacement.id).not.toBe(original.id);
    expect(replacement.spaceId).toBe(row(initial, "box/t12").spaceId);
    await expect(assign(original.id, box)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  } finally {
    await fixture.close();
  }
});

test(
  "同机独立 clone 与双机同路径的工作树分别归属，打开无启动副作用且终端使用所选检出",
  { timeout: 20_000 },
  async () => {
    const fixture = await workspaceFixture();
    try {
      const { box, lab, fake, workspaces } = fixture;
      fake.runGit("host-box", ["clone", "--quiet", ".", "../atlas"]);
      fake.runGit("host-box", ["worktree", "add", "-b", "feat/review", "../box-review"]);
      fake.runGit("host-box", ["worktree", "add", "-b", "feat/review", "../atlas-review"], "atlas");
      fake.runGit("host-lab", ["worktree", "add", "-b", "feat/review", "../box-review"]);
      const atlas = await workspaces.save({ machineId: box.machineId, name: "Atlas", directory: "/srv/atlas-review" });
      expect(atlas).toMatchObject({ root: "/srv/atlas", worktree: { root: "/srv/atlas-review" } });
      expect(atlas.id).not.toBe(box.id);
      const selected = await workspaces.save({
        machineId: box.machineId,
        name: "现有项目",
        directory: "/srv/box-review",
      });
      expect(selected).toMatchObject({
        id: box.id,
        root: box.root,
        worktree: { root: "/srv/box-review", branch: "feat/review" },
      });
      expect(
        await workspaces.save({ machineId: lab.machineId, name: "同路径", directory: "/srv/box-review" }),
      ).toMatchObject({ id: lab.id });
      expect(workspaces.list()).toHaveLength(3);
      expect((await workspaces.worktrees(scope(atlas))).worktrees.map(({ root }) => root)).toEqual([
        "/srv/atlas",
        "/srv/atlas-review",
      ]);
      await expect(workspaces.openWorktree(scope(box), "/srv/atlas-review")).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      const position = await workspaces.openWorktree(scope(box), "/srv/box-review");
      expect(position.spaceId).toBe(box.id);
      expect(fake.terminals.size).toBe(0);
      const cwd = position.worktree.root;
      fake.write("host-box", "box-review/readme.txt", "linked checkout");
      const checkout = { ...scope(box), checkoutRoot: cwd };
      expect(await workspaces.file(checkout, "readme.txt")).toEqual({ kind: "text", text: "linked checkout" });
      const { revision } = await workspaces.changes(checkout);
      await expect(workspaces.diff(checkout, "readme.txt", revision)).resolves.toContain("+linked checkout");
      await expect(workspaces.commit(scope(box), ["readme.txt"], "linked only", revision)).rejects.toMatchObject({
        code: "VERSION_CONFLICT",
      });
      await expect(
        workspaces.gitHistory(checkout, { kind: "history", ref: "@head", limit: 10 }, historyContext()),
      ).resolves.toMatchObject({ branch: "refs/heads/feat/review" });
      const run = await workspaces.launch({
        ...scope(box),
        checkoutRoot: cwd,
        baseVersion: 0,
        provider: "shell",
        id: requestId(96),
        target: { kind: "tab" },
      });
      expect(run.workspace.spaceId).toBe(box.id);
      expect(fake.terminals.get(run.terminal.address)?.cwd).toBe(cwd);
      fake.runGit("host-box", ["switch", "--detach", "HEAD"], "box-review");
      expect((await workspaces.worktrees(scope(box))).worktrees).toContainEqual(
        expect.objectContaining({ root: cwd, branch: null, head: expect.stringMatching(/^[a-f0-9]{40}$/u) }),
      );
      fake.runGit("host-box", ["worktree", "move", "../box-review", "../box-moved"]);
      await expect(workspaces.openWorktree(scope(box), cwd)).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(workspaces.changes(checkout)).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect((await workspaces.worktrees(scope(box))).worktrees.map(({ root }) => root)).toEqual([
        "/srv/app",
        "/srv/box-moved",
      ]);
    } finally {
      await fixture.close();
    }
  },
);
