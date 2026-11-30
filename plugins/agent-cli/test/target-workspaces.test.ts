import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { HerdrCore } from "@huhu/herdr-client";
import { exportPackage, importPackage, machineId, Vault } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { HcMachines } from "../src/engine/hc-machines.js";
import { SpaceStore } from "../src/engine/spaces.js";
import { readAcceptedTargetLayout, TargetWorkspaces, targetDocument } from "../src/engine/target-workspaces.js";
import { readWorkspacePackage, workspacePackagePath, workspacePackageSnapshot } from "../src/engine/workspace-package.js";
import { leaves, type SpaceLayout } from "../src/shared/workspace-layout.js";
import { startHcTargetWorkspaces } from "./fixtures/hc-target-workspaces.js";

const requestId = (digit: number) => `hc-terminal-${String(digit).padStart(32, "0")}`;
const catalog = (root: string) => path.join(root, ".huhu", "agent-cli", "spaces");
const scope = (space: { id: string; revision: number }) => ({ spaceId: space.id, spaceRevision: space.revision });

async function workspaceFixture() {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-target-vault-"));
  const vault = await Vault.open(root, { create: true });
  const fake = await startHcTargetWorkspaces();
  const deviceId = machineId();
  const core = new HerdrCore({
    bin: process.execPath, vaultId: vault.id, machineId: deviceId, runtimeDir: path.join(root, "core"), borrowedEndpoint: fake.endpoint,
  });
  const machines = new HcMachines(core, { vaultId: vault.id, deviceId, stateDir: path.join(root, "terminals"), signal: new AbortController().signal, readOnly: false });
  const spaces = new SpaceStore(catalog(root), deviceId, undefined, { vaultRoot: root });
  const workspaces = new TargetWorkspaces(core, machines, spaces, vault.files, vault.id);
  const close = async () => {
    core.dispose();
    try { await fake.close(); } finally { await vault.close(); await rm(root, { recursive: true, force: true }); }
  };
  try {
    await machines.add({ kind: "via", name: "box", command: "/fixture" }, requestId(1), false);
    await machines.add({ kind: "via", name: "lab", command: "/fixture" }, requestId(2), false);
    const box = await workspaces.save({ name: "Box", machineId: "host-box", directory: "/srv/app" });
    const lab = await workspaces.save({ name: "Lab", machineId: "host-lab", directory: "/srv/app" });
    return { root, vault, core, fake, machines, spaces, workspaces, box, lab, deviceId, close };
  } catch (error) {
    await close();
    throw error;
  }
}

test("两个目标使用同名目录各自读取文件、探测 CLI、开启终端，断线不补跑", async () => {
  const fixture = await workspaceFixture();
  try {
    const { box, lab, fake, machines, spaces, workspaces } = fixture;
    expect(await machines.list(false)).toMatchObject({ machines: [{ id: "host-box", os: "linux", arch: "x86_64" }, { id: "host-lab", os: "linux", arch: "aarch64" }] });
    expect(() => spaces.get(box.id)).toThrow();
    expect(workspaces.list(box.machineId).map(({ id }) => id)).toEqual([box.id]);
    expect(await workspaces.filesList(scope(box), "")).toMatchObject({ entries: expect.arrayContaining([{ path: "readme.txt", name: "readme.txt", directory: false }]) });
    expect(await workspaces.file(scope(box), "readme.txt")).toEqual({ kind: "text", text: "host-box content\n" });
    expect(await workspaces.file(scope(lab), "readme.txt")).toEqual({ kind: "text", text: "host-lab content\n" });
    await expect(workspaces.file(scope(box), "../readme.txt")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect((await workspaces.cli(scope(box)))[0]).toEqual({ provider: "codex", path: "/opt/box/codex" });
    expect((await workspaces.cli(scope(lab)))[0]).toEqual({ provider: "codex", path: null });
    const shell = { ...scope(box), provider: "shell" as const, id: requestId(3) };
    expect(await workspaces.launch(shell)).toMatchObject({ terminal: { address: "box/t3" }, workspace: { version: 1 } });
    expect(await workspaces.launch(shell)).toMatchObject({ terminal: { address: "box/t3" }, workspace: { version: 1 } });
    expect(await workspaces.launch({ ...scope(lab), provider: "claude", id: requestId(4) })).toMatchObject({ terminal: { address: "lab/t3" } });
    expect(fake.calls.filter(({ method }) => method === "terminal.run").map(({ params }) => ({ on: params.on, cwd: params.cwd, argv: params.argv })))
      .toEqual([{ on: "host-box", cwd: "/srv/app", argv: undefined }, { on: "host-lab", cwd: "/srv/app", argv: ["/opt/lab/claude"] }]);
    fake.machines.get("box")!.state = "unreachable";
    const point = fake.calls.length;
    await expect(workspaces.file(scope(box), "readme.txt")).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    await expect(workspaces.launch({ ...shell, id: requestId(5) })).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    expect(await workspaces.layout(scope(box))).toMatchObject({ version: 1, writable: false });
    expect(fake.calls.slice(point).map(({ method }) => method)).not.toEqual(expect.arrayContaining(["machine.exec"]));
    expect(fake.calls.slice(point).some(({ method }) => method === "terminal.run" || method === "file.read")).toBe(false);
  } finally { await fixture.close(); }
});

test("同名仓库只提交选定文件，worktree 删除前核对目标脏文件和未推送提交", async () => {
  const fixture = await workspaceFixture();
  try {
    const { box, lab, fake, workspaces } = fixture;
    fake.write("host-box", "app/add.txt", "new on box\n");
    fake.write("host-box", "app/staged.txt", "kept staged\n");
    fake.runGit("host-box", ["add", "--", "staged.txt"]);
    const status = await workspaces.changes(scope(box));
    expect(status.files).toEqual(expect.arrayContaining([{ state: "??", path: "add.txt" }, { state: "M ", path: "staged.txt" }]));
    expect(await workspaces.diff(scope(box), "add.txt")).toContain("+new on box");
    await expect(workspaces.commit(scope(lab), ["add.txt"], "should fail", status.revision)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await workspaces.commit(scope(box), ["add.txt"], "only add", status.revision);
    expect(fake.runGit("host-box", ["show", "--pretty=format:", "--name-only", "HEAD"]).trim()).toBe("add.txt");
    expect(fake.runGit("host-box", ["diff", "--cached", "--name-only"]).trim()).toBe("staged.txt");
    expect(fake.runGit("host-lab", ["log", "-1", "--format=%s"]).trim()).toBe("initial");
    const created = await workspaces.createWorktree(scope(box), "/srv/linked", "topic");
    expect(await workspaces.openWorktree(scope(box), "/srv/linked")).toMatchObject({ id: created.id, machineId: "host-box" });
    fake.write("host-box", "linked/dirty.txt", "keep until confirm\n");
    const preview = await workspaces.removePreview(scope(box), "/srv/linked");
    expect(preview).toMatchObject({ dirty: ["dirty.txt"], unpushed: [expect.stringContaining("only add")] });
    fake.write("host-box", "linked/later.txt", "new impact\n");
    await expect(workspaces.removeWorktree(scope(box), preview.root, preview.revision)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    const current = await workspaces.removePreview(scope(box), preview.root);
    await expect(workspaces.removeWorktree(scope(box), current.root, current.revision)).resolves.toEqual({ removed: true });
    expect(await workspaces.worktrees(scope(box))).toEqual([{ root: "/srv/app", branch: "main", primary: true }]);
    expect(workspaces.list("host-box").map(({ id }) => id)).toEqual([box.id]);
  } finally { await fixture.close(); }
});

test("布局 CAS 按 Vault、主机和 Core 区分，冷数据包只带采纳修订和可移植布局", async () => {
  const fixture = await workspaceFixture();
  const external = await mkdtemp(path.join(tmpdir(), "huhu-target-export-"));
  const peek = vi.spyOn(fixture.core, "peek");
  try {
    const { box, lab, fake, vault, workspaces, deviceId, core } = fixture;
    const accepted: SpaceLayout = { tabs: [{ id: "private-tab", pane: { kind: "leaf", id: "private-pane", sessionId: requestId(6) } }] };
    const launched = await workspaces.launch({ ...scope(box), provider: "shell", id: requestId(6) });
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
      const key = targetDocument(vault.id, box.machineId, "fixture-engine-core", box.id, box.root);
      expect(key).toMatch(/^[a-z0-9][a-z0-9.-]{31}$/u);
      expect(key).not.toBe(targetDocument(vault.id, lab.machineId, "fixture-engine-core", box.id, box.root));
      expect(key).not.toBe(targetDocument(vault.id, box.machineId, "different-core", box.id, box.root));
      expect(key).not.toBe(targetDocument("other-vault", box.machineId, "fixture-engine-core", box.id, box.root));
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
      const exported = await exportPackage(vault.files.root, zip, { computedFiles: new Map([[workspacePackagePath, snapshot!.bytes]]) });
      expect(exported.files.some((file) => file.path.startsWith(".huhu/runtime/"))).toBe(false);
      importPackage(zip, destination);
      const restored = await Vault.open(destination);
      try {
        const clean = new SpaceStore(catalog(destination), deviceId, undefined, { vaultRoot: destination });
        expect(clean.listRemote().find(({ id }) => id === box.id)).toMatchObject({ root: "", binding: { status: "needs-binding" } });
        const layout = readWorkspacePackage(restored.files)?.[box.id];
        expect(leaves(layout!.tabs[0]!.pane)).toEqual([{ kind: "leaf", id: "restored-pane-1", sessionId: null, unbound: true }]);
        expect(await readFile(path.join(catalog(destination), `${box.id}.json`), "utf8")).not.toMatch(/host-box|\/srv\/app|fixture-engine-core/u);
      } finally { await restored.close(); }
      expect(noStart).not.toHaveBeenCalled();
    } finally { noStart.mockRestore(); }
  } finally { peek.mockRestore(); await fixture.close(); await rm(external, { recursive: true, force: true }); }
});
