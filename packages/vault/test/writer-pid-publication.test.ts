import fs, { existsSync, mkdtempDisposableSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { Vault } from "../src/vault.js";

vi.mock("node:fs", async (original) => {
  const actual = await original<typeof import("node:fs")>();
  return { ...actual, renameSync: vi.fn(actual.renameSync) };
});

function identity(file: fs.PathLike) {
  const { dev, ino, birthtimeNs } = fs.lstatSync(file, { bigint: true });
  return { dev, ino, birthtimeNs };
}

test("覆盖残留 writer.pid 后核对真实发布身份并在关库时清理本次记录", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-pid-publication-"));
  const root = dir.path;
  await (await Vault.open(root, { create: true })).close();
  const pid = path.join(root, ".huhu/writer.pid");
  writeFileSync(pid, "123", { flag: "wx" });
  const previous = identity(pid);
  let staged: ReturnType<typeof identity> | undefined;
  vi.mocked(renameSync).mockImplementationOnce((from, to) => {
    staged = identity(from);
    fs.renameSync(from, to);
  });
  const reopened = await Vault.open(root);
  const published = identity(pid);
  const evidence = JSON.stringify({ previous, staged, published }, (_, value) =>
    typeof value === "bigint" ? String(value) : value,
  );
  try {
    expect(readFileSync(pid, "utf8")).toBe(String(process.pid));
    expect(published.dev, evidence).toBe(staged?.dev);
    expect(published.ino, evidence).toBe(staged?.ino);
    expect(published.ino, evidence).not.toBe(previous.ino);
  } finally {
    await reopened.close();
  }
  expect(existsSync(pid), evidence).toBe(false);
  expect(existsSync(path.join(root, ".huhu/writer.lock"))).toBe(false);
});

test("刚发布的 writer.pid 被同内容普通文件替换，拒绝认领和删除替身", async () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-pid-replaced-"));
  const root = dir.path;
  const pid = path.join(root, ".huhu/writer.pid");
  vi.mocked(renameSync).mockImplementationOnce((from, to) => {
    fs.renameSync(from, to);
    fs.renameSync(to, pid + ".aside");
    writeFileSync(pid, String(process.pid), { flag: "wx" });
  });
  const open = Vault.open(root, { create: true });
  try {
    await expect(open).rejects.toThrow();
  } finally {
    await (await open.catch(() => undefined))?.close();
  }
  expect(readFileSync(pid, "utf8")).toBe(String(process.pid));
  expect(existsSync(path.join(root, ".huhu/writer.lock"))).toBe(false);
});
