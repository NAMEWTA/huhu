import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Vault, exportPackage, importPackage } from "@huhu/vault";
import { afterEach, expect, test, vi } from "vitest";
import { SessionsService } from "../src/engine/sessions.js";
import { openWorkspaceSpaces } from "../src/engine/workspace-package.js";
import { SpaceStore } from "../src/engine/spaces.js";
import { SpaceSchema, spaceCanLaunch } from "../src/shared/space.js";

const parent = realpathSync(tmpdir());
const prefix = "huhu-space-package-";
const temporary: string[] = [];
afterEach(() => {
  for (const root of temporary.splice(0)) {
    if (path.dirname(root) !== parent || !path.basename(root).startsWith(prefix))
      throw new Error("Unexpected test directory");
    rmSync(root, { recursive: true, force: true });
  }
});

const catalog = (vaultRoot: string) => path.join(vaultRoot, ".huhu", "homecli", "spaces");
const store = (vaultRoot: string, machine = "m1", readOnly = false) => {
  const spaces = new SpaceStore(catalog(vaultRoot), machine, undefined, { vaultRoot, readOnly });
  spaces.setTaskVault("vault-test");
  return spaces;
};
const rowFile = (vaultRoot: string, id: string) => path.join(catalog(vaultRoot), `${id}.json`);
const runtime = (vaultRoot: string) => path.join(vaultRoot, ".huhu", "runtime");

async function fixture() {
  const base = mkdtempSync(path.join(parent, prefix));
  temporary.push(base);
  const source = path.join(base, "source");
  mkdirSync(source);
  const vault = await Vault.open(source, { create: true });
  await vault.close();
  return { base, source, target: path.join(base, "restored"), zip: path.join(base, "workspace.zip") };
}

function withFile(directory: string, file: string, contents: string) {
  mkdirSync(directory, { recursive: true });
  const target = path.join(directory, file);
  writeFileSync(target, contents);
  return target;
}

test("任务临时目录按真实路径复用本机 Space，私有授权不进入常用列表和包", async () => {
  const { base, source, target } = await fixture();
  const spaces = store(source);
  const known = spaces.save({ name: "库", root: source });
  expect(spaces.previewTaskDirectory(path.join(source, "."), null).id).toBe(known.id);
  const root = path.join(base, "work");
  const file = withFile(root, "keep.txt", "keep");
  const preview = spaces.previewTaskDirectory(root, null);
  expect(spaces.taskDirectory(preview.id, "first")).toBeUndefined();
  spaces.bindTaskDirectory(preview.id, "first", true);
  const reopened = store(source);
  expect(reopened.taskDirectory(preview.id, "first")).toEqual(preview);
  expect(reopened.list(true).map(({ id }) => id)).toEqual([known.id]);
  expect([...reopened.packageFiles().keys()].join()).not.toContain(preview.id);
  expect(reopened.taskDirectory(preview.id, "other")).toBeUndefined();
  mkdirSync(target);
  expect(store(target).taskDirectory(preview.id, "first")).toBeUndefined();
  const changedVault = store(source);
  changedVault.setTaskVault("vault-other");
  expect(changedVault.taskDirectory(preview.id, "first")).toBeUndefined();
  expect(store(source, "m2").taskDirectory(preview.id, "first")).toBeUndefined();
  const launch = () => reopened.validateForLaunch(preview.id, preview.revision);
  expect(launch).toThrow();
  expect(() => reopened.withTaskDirectory(preview.id, "other", false, launch)).toThrow();
  expect(
    await reopened.withTaskDirectory(preview.id, "first", false, async () => {
      await Promise.resolve();
      return launch();
    }),
  ).toEqual(preview);
  const record = path.join(runtime(source), "m1", "homecli", "space-bindings", preview.id + ".json");
  reopened.collectTaskDirectories(
    () => false,
    () => true,
  );
  expect(existsSync(record)).toBe(true);
  expect(reopened.taskDirectory(preview.id, "first")).toBeUndefined();
  reopened.collectTaskDirectories(
    () => false,
    () => false,
  );
  expect(existsSync(record)).toBe(false);
  expect(readFileSync(file, "utf8")).toBe("keep");
});

test("同路径替换目录后，原任务授权和未保存的选择均失效", async () => {
  const { base, source } = await fixture();
  const root = path.join(base, "work");
  mkdirSync(root);
  const spaces = store(source);
  const original = spaces.previewTaskDirectory(root, "task");
  spaces.bindTaskDirectory(original.id, "task", false);
  const next = spaces.previewTaskDirectory(root, "task");
  renameSync(root, path.join(base, "original"));
  mkdirSync(root);
  expect(spaces.taskDirectory(original.id, "task")).toBeUndefined();
  expect(() => spaces.bindTaskDirectory(next.id, "task", false)).toThrow();
});

test("ZIP 保留业务 Space、本地重开和原布局，按目的地复原并显式重绑外部目录", async () => {
  const { base, source, target, zip } = await fixture();
  const sourceWork = path.join(source, "Projects", "资料");
  withFile(sourceWork, "readme.md", "# work");
  const empty = path.join(source, "empty");
  const outside = path.join(base, "external");
  mkdirSync(empty);
  mkdirSync(outside);

  const original = store(source);
  const root = original.ensureDefault(source)!;
  const relative = original.save({ name: "资料", root: sourceWork });
  const external = original.save({ name: "外部", root: outside });
  const emptySpace = original.save({ name: "空目录", root: empty });
  const layout = withFile(path.join(runtime(source), "m1", "herdr"), "layout.json", "original-layout");
  const reopened = store(source);
  expect(reopened.ensureDefault(source)).toEqual(root);
  expect(reopened.get(relative.id)).toEqual(relative);
  expect(reopened.get(external.id)).toEqual(external);

  const { files } = await exportPackage(source, zip);
  const entries = files.map(({ path: entry }) => entry);
  expect(entries).toEqual(
    expect.arrayContaining([
      `.huhu/homecli/spaces/${root.id}.json`,
      ".huhu/homecli/spaces/.default-created",
      "Projects/资料/readme.md",
    ]),
  );
  expect(entries.some((entry) => entry.startsWith(".huhu/runtime/"))).toBe(false);
  importPackage(zip, target);
  for (const space of [root, relative, external, emptySpace]) {
    const record = JSON.parse(readFileSync(rowFile(target, space.id), "utf8"));
    expect(record).toMatchObject({ id: space.id, name: space.name, revision: space.revision, format: 3 });
    expect(record).not.toHaveProperty("root");
    expect(record).not.toHaveProperty("machineId");
    expect(JSON.stringify(record)).not.toContain(JSON.stringify(outside));
  }

  const restored = store(target);
  expect(restored.ensureDefault(target)).toMatchObject({ id: root.id, revision: root.revision, root: target });
  expect(restored.get(relative.id)).toMatchObject({
    revision: relative.revision,
    root: path.join(target, "Projects", "资料"),
  });
  expect(readFileSync(path.join(target, "Projects", "资料", "readme.md"), "utf8")).toBe("# work");
  expect(store(target, "m2").get(relative.id)).toMatchObject({
    machineId: "m2",
    root: path.join(target, "Projects", "资料"),
  });
  const pending = SpaceSchema.parse(restored.get(external.id));
  expect(pending).toMatchObject({ root: "", binding: { status: "needs-binding", reason: "external" } });
  expect(spaceCanLaunch(pending)).toBe(false);
  expect(spaceCanLaunch(restored.get(relative.id))).toBe(true);
  expect(restored.get(emptySpace.id)).toMatchObject({
    root: "",
    binding: { status: "needs-binding", reason: "missing" },
  });
  expect(existsSync(runtime(target))).toBe(false);

  const core = vi.fn(async () => {
    throw new Error("Core must not be started");
  });
  const sessions = new SessionsService({
    dir: path.join(target, ".huhu", "homecli", "sessions"),
    vaultId: "vault-test",
    spaces: restored,
    core,
    resolve: async () => {
      throw new Error("Unexpected agent resolution");
    },
    now: () => new Date(),
  });
  for (const space of [external, emptySpace]) {
    await expect(
      sessions.launch({
        spaceId: space.id,
        spaceRevision: space.revision,
        provider: "shell",
        requestId: `launch-${space.id}`,
      }),
    ).rejects.toMatchObject({ code: "SPACE_INVALID" });
  }
  expect(core).not.toHaveBeenCalled();

  const replacement = path.join(base, "replacement");
  mkdirSync(replacement);
  const rebound = restored.save({
    id: external.id,
    name: external.name,
    root: replacement,
    expectedRevision: external.revision,
  });
  expect(rebound).toMatchObject({
    id: external.id,
    revision: external.revision + 1,
    root: replacement,
    binding: { status: "bound" },
  });
  expect(store(target).validateForLaunch(rebound.id, rebound.revision)).toEqual(rebound);
  expect(() => restored.validateForLaunch(external.id, external.revision)).toThrowError(
    expect.objectContaining({ code: "SPACE_INVALID" }),
  );
  expect(store(target, "m2").get(external.id)).toMatchObject({ root: "", binding: { status: "needs-binding" } });
  expect(store(source).get(external.id)).toEqual(external);
  expect(readFileSync(layout, "utf8")).toBe("original-layout");

  renameSync(replacement, path.join(base, "former-replacement"));
  mkdirSync(replacement);
  expect(store(target).get(external.id)).toMatchObject({
    root: "",
    binding: { status: "needs-binding", reason: "unsafe" },
  });
  expect(() => store(target).validateForLaunch(rebound.id, rebound.revision)).toThrowError(
    expect.objectContaining({ code: "SPACE_INVALID" }),
  );
});

test("恢复后目录联接与相对路径穿越都不能指回仍存在的源 Vault", async () => {
  const { source, target, zip } = await fixture();
  withFile(path.join(source, "projects", "work"), "note.md", "fixture");
  const sourceStore = store(source);
  sourceStore.ensureDefault(source);
  const relative = sourceStore.save({ name: "资料", root: path.join(source, "projects", "work") });
  await exportPackage(source, zip);
  importPackage(zip, target);
  const restored = store(target);
  expect(restored.validateForLaunch(relative.id, relative.revision).root).toBe(path.join(target, "projects", "work"));

  renameSync(path.join(target, "projects"), path.join(target, "original-projects"));
  symlinkSync(
    path.join(source, "projects"),
    path.join(target, "projects"),
    process.platform === "win32" ? "junction" : "dir",
  );
  const unsafe = { root: "", binding: { status: "needs-binding", reason: "unsafe" } };
  expect(restored.get(relative.id)).toMatchObject(unsafe);
  expect(() => restored.validateForLaunch(relative.id, relative.revision)).toThrowError(
    expect.objectContaining({ code: "SPACE_INVALID" }),
  );
  expect(() => restored.save({ name: "联接", root: path.join(target, "projects", "work") })).toThrowError(
    expect.objectContaining({ code: "PATH_OUTSIDE_VAULT" }),
  );
  if (process.platform === "win32") {
    expect(() =>
      restored.save({ name: "联接", root: path.join(target.toUpperCase(), "projects", "work") }),
    ).toThrowError(expect.objectContaining({ code: "PATH_OUTSIDE_VAULT" }));
  }

  const file = rowFile(target, relative.id);
  const record = JSON.parse(readFileSync(file, "utf8"));
  for (const directory of [
    "../source/projects/work",
    "projects/../../source/projects/work",
    "C:/source/projects/work",
  ]) {
    writeFileSync(file, JSON.stringify({ ...record, directory: { kind: "relative", path: directory } }));
    expect(restored.get(relative.id)).toMatchObject(unsafe);
    expect(() => restored.validateForLaunch(relative.id, relative.revision)).toThrowError(
      expect.objectContaining({ code: "SPACE_INVALID" }),
    );
  }
  expect(sourceStore.validateForLaunch(relative.id, relative.revision).root).toBe(
    path.join(source, "projects", "work"),
  );
});

test("Vault 根目录经符号链接打开时，SpaceStore 接受 VaultFiles.abs 解析后的规范目录", async () => {
  const { base, source } = await fixture();
  const alias = path.join(base, "vault-alias");
  symlinkSync(source, alias, process.platform === "win32" ? "junction" : "dir");
  const vault = await Vault.open(alias, { create: false });
  try {
    const readOnlyStore = new SpaceStore(vault.files.abs(".huhu/homecli/spaces"), "m1", undefined, {
      vaultRoot: vault.files.root,
      readOnly: true,
    });
    expect(readOnlyStore.packageFiles().size).toBe(0);
  } finally {
    await vault.close();
  }
});

test("只读打开时从资料库读取已有 Space，并拒绝更新和默认目录标记写入", async () => {
  const { source } = await fixture();
  const original = store(source).save({ name: "已有 Space", root: source });
  const vault = await Vault.open(source, { readOnly: true });
  try {
    const spaces = openWorkspaceSpaces(vault.files);
    expect(spaces.ensureDefault(source)).toMatchObject({
      id: original.id,
      name: original.name,
      revision: original.revision,
    });
    expect(() => spaces.setHidden(original.id, original.revision, true)).toThrowError(
      expect.objectContaining({ code: "READ_ONLY_VAULT" }),
    );
    expect(existsSync(path.join(catalog(source), ".default-created"))).toBe(false);
  } finally {
    await vault.close();
  }
});

test("同一 Vault 按写入顺序跨机器分色，隐藏、改名、重绑及重开保留同一槽位", async () => {
  const { base, source } = await fixture();
  const external = path.join(base, "outside");
  mkdirSync(external);
  const local = store(source);
  const first = local.save({ name: "同名", root: external }, true);
  const remote = { machineId: "remote-a", coreId: "core", os: "linux", arch: "x64", root: external } as const;
  const second = local.saveRemote({ name: "同名" }, remote, true);
  expect([first.colorSlot, second.colorSlot]).toEqual([0, 1]);
  expect(local.save({ name: "重复", root: external }, true)).toEqual(first);
  expect(local.saveRemote({ name: "重复" }, remote, true)).toEqual(second);

  const hidden = local.setHidden(first.id, first.revision, true);
  expect(hidden).toMatchObject({ hidden: true, colorSlot: first.colorSlot, revision: first.revision + 1 });
  const others = await Promise.all(
    Array.from({ length: 9 }, (_, index) =>
      Promise.resolve().then(() =>
        store(source).saveRemote({ name: "同名" }, { ...remote, root: `/srv/project-${index}` }, true),
      ),
    ),
  );
  expect(new Set([first, second, ...others].map(({ colorSlot }) => colorSlot)).size).toBe(11);
  expect(others.map(({ colorSlot }) => colorSlot)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);

  const reopened = store(source);
  expect(reopened.list(true)).toEqual(expect.arrayContaining([hidden, second]));
  expect(() => reopened.setHidden(first.id, first.revision, false)).toThrowError(
    expect.objectContaining({ code: "VERSION_CONFLICT" }),
  );
  expect(() => store(source, "m1", true).setHidden(hidden.id, hidden.revision, false)).toThrowError(
    expect.objectContaining({ code: "READ_ONLY_VAULT" }),
  );
  const shown = reopened.setHidden(hidden.id, hidden.revision, false);
  expect(reopened.save({ id: shown.id, name: "新名称", root: source, expectedRevision: shown.revision })).toMatchObject(
    { id: first.id, name: "新名称", colorSlot: first.colorSlot, hidden: false },
  );
  expect(store(source, "other-device").listRemote()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: second.id,
        colorSlot: second.colorSlot,
        binding: { status: "needs-binding", reason: "external" },
      }),
    ]),
  );
});
