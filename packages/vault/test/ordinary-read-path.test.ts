import {
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempDisposableSync,
  readSync,
  realpathSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { ReadOnlyRoot, RootChanged } from "../src/identity.js";
import { VaultFiles, versionOf } from "../src/write.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return {
    ...fs,
    lstatSync: vi.fn(fs.lstatSync),
    readSync: vi.fn(fs.readSync),
    realpathSync: Object.assign(vi.fn(fs.realpathSync), { native: vi.fn(fs.realpathSync.native) }),
  };
});

const native = vi.mocked(realpathSync.native);
const js = vi.mocked(realpathSync);

function fixture(dir: string) {
  const root = realpathSync.native(dir);
  const files = new VaultFiles(root);
  mkdirSync(path.join(root, "Notes"));
  const rel = "Notes/预算 2026.md";
  const file = path.join(root, rel);
  writeFileSync(file, "original");
  vi.clearAllMocks();
  return { root, files, file, rel };
}

test("普通文件每次读取独立确认文件和库根，写目标解析仍走通用路径", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-ordinary-"));
  const { root, files, rel, file } = fixture(dir.path);
  const before = files.read(rel, "sha256");
  writeFileSync(file, "replaced");
  const after = files.read(rel);
  expect(before?.bytes.toString()).toBe("original");
  expect(after).toEqual({ bytes: Buffer.from("replaced"), version: versionOf(Buffer.from("replaced")) });
  const checks = [[root], [file], [root], [file]];
  expect(native.mock.calls).toEqual(process.platform === "win32" ? checks : []);
  expect(js.mock.calls).toEqual(process.platform === "win32" ? [] : [[root], [file], [root], [file]]);
  vi.clearAllMocks();
  expect(files.abs(rel)).toBe(file);
  expect(js.mock.calls).toEqual([[root], [file]]);
  expect(native).not.toHaveBeenCalled();
});

test("读取中的目录重定向不能沿用之前的文件或库根", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-parent-"));
  using outside = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-other-"));
  const { root, files, rel, file } = fixture(dir.path);
  expect(files.read(rel)?.bytes.toString()).toBe("original");
  renameSync(path.dirname(file), path.join(root, "Moved"));
  writeFileSync(path.join(outside.path, path.basename(file)), "different");
  symlinkSync(outside.path, path.dirname(file), process.platform === "win32" ? "junction" : "dir");
  expect(() => files.read(rel)).toThrow(/路径越界/);
  expect(() => files.read("Notes/missing.md")).toThrow(/路径越界/);
  expect(() => files.read("../outside.md")).toThrow();
});

test("非标准库根、受保护段和多链接文件使用原解析，缺失仍返回空", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-fallback-"));
  const { root, files, rel, file } = fixture(dir.path);
  const alt = new VaultFiles(root + path.sep);
  expect(alt.read(rel)?.bytes.toString()).toBe("original");
  mkdirSync(path.join(root, ".huhu"));
  const meta = path.join(root, ".huhu", "record.json");
  writeFileSync(meta, "{}");
  expect(files.read(".huhu/record.json")?.bytes.toString()).toBe("{}");
  expect(native).not.toHaveBeenCalled();
  linkSync(file, path.join(root, "duplicate.md"));
  vi.clearAllMocks();
  expect(files.read(rel)?.bytes.toString()).toBe("original");
  expect(js.mock.calls).toEqual(process.platform === "win32" ? [[file]] : [[root], [file]]);
  expect(files.read("Notes/missing.md")).toBeNull();
});

test("文件状态观察的 I/O 异常不能被当成缺失或通过第二次观察掩盖", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-error-"));
  const { files, rel } = fixture(dir.path);
  const failure = Object.assign(new Error("unreadable"), { code: "EIO" });
  vi.mocked(lstatSync).mockImplementationOnce(() => {
    throw failure;
  });
  expect(() => files.read(rel)).toThrow(failure);
  expect(lstatSync).toHaveBeenCalledOnce();
});

test("目录在状态检查中改变时，最后一次真实文件解析仍拦住库外文件", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-check-"));
  using outside = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-check-alt-"));
  const { root, files, file, rel } = fixture(dir.path);
  const info = lstatSync(file);
  const bigInfo = lstatSync(file, { bigint: true });
  writeFileSync(path.join(outside.path, path.basename(file)), "different");
  vi.mocked(lstatSync).mockImplementationOnce((_name, options) => {
    renameSync(path.dirname(file), path.join(root, "Moved"));
    symlinkSync(outside.path, path.dirname(file), process.platform === "win32" ? "junction" : "dir");
    return options?.bigint ? bigInfo : info;
  });
  expect(() => files.read(rel)).toThrow(/路径越界/);
  expect(() => files.currentVersion(rel)).toThrow(/路径越界/);
});

test("读后仍检查文件名，即使打开的句柄继续指向原来的普通文件", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-read-snapshot-"));
  const { root, files, rel, file } = fixture(dir.path);
  const other = path.join(root, "moved.md");
  writeFileSync(other, "switched");
  const expected = lstatSync(file, { bigint: true });
  const replacement = lstatSync(other, { bigint: true });
  const read = vi.mocked(readSync);
  const original = read.getMockImplementation()!;
  read.mockImplementationOnce((...args) => {
    const length = original(...args);
    // A parent can be replaced without changing the open file's link count or timestamps.
    vi.mocked(lstatSync).mockReturnValueOnce(replacement);
    return length;
  });
  try {
    expect(() => files.read(rel, "sha256", { expected, changed: () => new Error("changed") })).toThrow("changed");
    expect(files.read(rel)?.bytes.toString()).toBe("original");
  } finally {
    vi.mocked(lstatSync).mockReset();
    read.mockReset();
  }
});

test("文件消失不能授权，磁盘故障保持原错误，只读根失效仍通知监听者", () => {
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-live-errors-"));
  const { root, rel, file } = fixture(dir.path);
  const binding = new ReadOnlyRoot(root);
  const lost = vi.fn();
  binding.onLost(lost);
  const files = new VaultFiles(root, undefined, true, binding);
  const expected = lstatSync(file, { bigint: true });
  const check = () => files.read(rel, "sha256", { expected, changed: () => new Error("changed") });
  const fail = (code: string) => Object.assign(new Error(code), { code });
  const io = fail("EIO");
  vi.mocked(readSync).mockImplementationOnce(() => {
    throw io;
  });
  expect(check).toThrow(io);
  vi.mocked(readSync).mockImplementationOnce(() => {
    throw fail("ENOENT");
  });
  expect(check).toThrow("changed");
  expect(lost).not.toHaveBeenCalled();
  vi.mocked(readSync).mockImplementationOnce(() => {
    native.mockImplementationOnce(() => {
      throw fail("ENOENT");
    });
    throw io;
  });
  expect(check).toThrow(RootChanged);
  expect(lost).toHaveBeenCalledOnce();
  expect(binding.revision).toBe(1);
});
