import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { ManagedDemos } from "../src/main/managed-demos.js";
import { saveStartupVault, startupVault } from "../src/main/startup-vault.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});
function fixture() {
  const profile = mkdtempSync(path.join(tmpdir(), "huhu-demo-"));
  roots.push(profile);
  const bundled = path.join(profile, "template");
  mkdirSync(bundled);
  writeFileSync(path.join(bundled, "欢迎.md"), "欢迎");
  const managed = new ManagedDemos(profile);
  const next = managed.describe(null, []).next;
  return { profile, bundled, managed, next };
}
function initialize(root: string, id: string) {
  mkdirSync(path.join(root, ".huhu"));
  writeFileSync(
    path.join(root, ".huhu/vault.json"),
    JSON.stringify({
      kind: "huhu-vault",
      id,
      name: "示例",
      description: "",
      formatVersion: 1,
      createdAt: new Date().toISOString(),
    }),
  );
}

test("A17 首次预览不落盘，编辑后重启重开同一身份，关库后显式继续或递增创建", async () => {
  const { profile, bundled, managed, next } = fixture();
  expect(readdirSync(profile)).toEqual(["template"]);
  expect(managed.describe(null, []).last).toBeNull();
  managed.create(bundled, next);
  initialize(next, "demo-one");
  const note = path.join(next, "欢迎.md");
  writeFileSync(note, "用户写入");
  await saveStartupVault(profile, { path: next, vaultId: "demo-one", readOnly: false });
  expect(await startupVault(profile, undefined)).toEqual({ path: next, create: false, readOnly: false });
  const restarted = new ManagedDemos(profile);
  expect(restarted.describe(next, []).current).toBe(true);
  await saveStartupVault(profile, null);
  expect(await startupVault(profile, undefined)).toBeNull();
  const again = restarted.describe(null, []);
  expect(again.last).toBe(next);
  expect(again.next).not.toBe(next);
  expect(() => restarted.create(bundled, next)).toThrow();
  restarted.create(bundled, again.next);
  initialize(again.next, "demo-two");
  expect(restarted.describe(null, []).last).toBe(again.next);
  expect(restarted.describe(null, [{ path: next }]).last).toBe(next);
  expect(readFileSync(note, "utf8")).toBe("用户写入");
  expect(readFileSync(path.join(again.next, "欢迎.md"), "utf8")).toBe("欢迎");
});

test("A17 保留占位和不完整副本，拒绝越界、链接以及指向其他库的冒名继续", () => {
  const { profile, bundled, managed, next } = fixture();
  mkdirSync(next, { recursive: true });
  expect(() => managed.create(bundled, next)).toThrow();
  expect(() => managed.create(bundled, path.join(profile, "other"))).toThrow();
  const next2 = managed.describe(null, []).next;
  symlinkSync(bundled, next2, "junction");
  expect(managed.describe(null, []).last).toBeNull();
  expect(managed.describe(next2, []).current).toBe(false);
  expect(managed.describe(null, []).next).not.toBe(next2);
  expect(readdirSync(bundled)).toEqual(["欢迎.md"]);
});

test("A17 另存失败保留原副本和非空目标，成功路径重新核对源和目标身份，临时数据包不进资料库", () => {
  const { profile, bundled, managed, next } = fixture();
  managed.create(bundled, next);
  initialize(next, "demo-one");
  const target = path.join(profile, "正式");
  mkdirSync(target);
  writeFileSync(path.join(target, "保留.md"), "不可覆盖");
  expect(() => managed.reserve(next, target)).toThrow(/空/);
  expect(() => managed.reserve(next, path.join(next, "inside"))).toThrow();
  expect(() => managed.reserve(bundled, path.join(profile, "any"))).toThrow();
  const empty = path.join(profile, "empty");
  mkdirSync(empty);
  const zip = managed.reserve(next, empty);
  writeFileSync(zip, "unpublished");
  expect(path.relative(next, zip).startsWith("..")).toBe(true);
  expect(() => managed.finish(zip, next, "wrong")).toThrow();
  expect(() => managed.finish(zip, next)).toThrow();
  expect(readdirSync(empty)).toEqual([]);
  const retry = managed.reserve(next, empty);
  writeFileSync(retry, "export");
  initialize(empty, "copy-one");
  expect(managed.finish(retry, next, "copy-one")).toBe(empty);
  expect(() => readFileSync(retry)).toThrow();
  expect(readFileSync(path.join(target, "保留.md"), "utf8")).toBe("不可覆盖");
  expect(readFileSync(path.join(next, "欢迎.md"), "utf8")).toBe("欢迎");
});
