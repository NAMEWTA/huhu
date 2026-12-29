import { mkdirSync, mkdtempDisposableSync, realpathSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.doUnmock("node:module");
  vi.doUnmock("node:path");
  vi.doUnmock("node:worker_threads");
  vi.resetModules();
});

test("真实长路径与中文代理对逐项等同 Node，改指联接后重新解析文件和根", async () => {
  const { resolveSearchIdentityPath: resolve } = await import("../src/search-identity-path.js");
  using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-search-path-"));
  const root = realpathSync.native(dir.path);
  const alias = path.join(root, "alias");
  const suffix = path.join(...Array<string>(4).fill("p".repeat(70)), "书📚.md");
  const native = vi.spyOn(realpathSync, "native");
  for (const folder of ["甲", "乙"]) {
    const target = path.join(root, folder);
    const file = path.join(target, suffix);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, folder);
    symlinkSync(target, alias, "junction");
    try {
      for (const input of [path.join(alias, suffix), alias]) {
        const expected = realpathSync.native(input);
        native.mockClear();
        expect(resolve(input)).toBe(expected);
        const win64 = process.platform === "win32" && ["x64", "arm64"].includes(process.arch);
        expect(native).toHaveBeenCalledTimes(win64 && !process.permission && /^[a-z]:\\/i.test(root) ? 0 : 1);
      }
    } finally {
      unlinkSync(alias);
    }
  }
});

const file = "C:\\私有\\记录📚.md";
const extended = "\\\\?\\" + file;
const encode = (value: string) => (_handle: bigint, buffer: Buffer, _capacity: number, _mode: number) =>
  buffer.write(value, "utf16le") / 2;

async function bindings(main = true) {
  vi.doMock("node:worker_threads", async (original) => ({
    ...(await original<typeof import("node:worker_threads")>()),
    isMainThread: main,
  }));
  const open = vi.fn<(...args: unknown[]) => bigint | null>(() => 42n);
  const query = vi.fn(encode(extended));
  const close = vi.fn((_handle: bigint) => 1);
  const load = vi.fn(() => ({
    func(signature: string) {
      if (signature.includes("CreateFileW")) return open;
      if (signature.includes("GetFinalPathNameByHandleW")) return query;
      if (signature.includes("CloseHandle")) return close;
      throw new Error("未知接口");
    },
  }));
  vi.doMock("node:module", async (original) => {
    const module = await original<typeof import("node:module")>();
    return {
      ...module,
      createRequire(url: string | URL) {
        const require = module.createRequire(url);
        return Object.assign((id: string) => (id === "koffi" ? { load } : require(id)), require);
      },
    };
  });
  vi.doMock("node:path", () => ({ ...path, default: path.win32 }));
  const { resolveSearchIdentityPath: resolve } = await import("../src/search-identity-path.js");
  vi.stubGlobal(
    "process",
    Object.create(process, { platform: { value: "win32" }, arch: { value: "x64" }, permission: { value: undefined } }),
  );
  const node = vi.spyOn(realpathSync, "native").mockReturnValue("node");
  return { resolve, node, load, open, query, close };
}

test("可强停的工作线程使用单次 Node 调用，不在 JS 中持有裸目录句柄", async () => {
  const { resolve, node, load } = await bindings(false);
  expect(resolve(file)).toBe("node");
  expect(node).toHaveBeenCalledExactlyOnceWith(file);
  expect(load).not.toHaveBeenCalled();
});

test("每次按 libuv 参数打开，直接取名再关闭，映射盘返回 UNC 时保留服务器与共享名", async () => {
  const { resolve, open, query, close, node } = await bindings();
  expect(resolve(file)).toBe(file);
  query.mockImplementationOnce(encode("\\\\?\\UNC\\server\\share\\短"));
  expect(resolve(file)).toBe("\\\\server\\share\\短");
  expect(open.mock.calls).toEqual(Array(2).fill([extended, 0, 0, null, 3, 0x02000080, null]));
  expect(query).toHaveBeenCalledTimes(2);
  expect(query).toHaveBeenCalledWith(42n, expect.any(Buffer), 65536, 0);
  expect(close.mock.calls).toEqual([[42n], [42n]]);
  expect(node).not.toHaveBeenCalled();
});

test("权限模型、设备路径、非规范拼写和非法输入原样交给 Node，不载入原生模块", async () => {
  const { resolve, node, load } = await bindings();
  const paths = [
    "",
    ".",
    "C:\\",
    "C:relative",
    "C:\\a\\..\\b",
    "C:/a",
    "C:\\a\\\\b",
    "\\\\host\\share",
    "\\\\.\\C:",
    extended,
    "C:\\a\0b",
    "C:\\a\ud800",
    "C:\\a\udfff",
    "C:\\AUX.md",
    "C:\\COM¹.txt",
    "C:\\b:ads",
    "C:\\b.\\c",
    "C:\\app.asar\\main",
    "C:\\a?b",
    "C:\\a\\",
  ];
  for (const input of paths) expect(resolve(input)).toBe("node");
  vi.stubGlobal("process", Object.create(process, { permission: { value: {} } }));
  expect(resolve(file)).toBe("node");
  expect(node.mock.calls).toEqual([...paths, file].map((input) => [input]));
  expect(load).not.toHaveBeenCalled();
});

test("原生模块无法初始化时逐次保留 Node 调用和原始错误", async () => {
  const { resolve, node, load, open } = await bindings();
  load.mockImplementationOnce(() => {
    throw new Error("无法加载");
  });
  expect(resolve(file)).toBe("node");
  const error = new Error("EACCES");
  node.mockImplementationOnce(() => {
    throw error;
  });
  expect(() => resolve(file)).toThrow(error);
  expect(open).not.toHaveBeenCalled();
  expect(node).toHaveBeenCalledTimes(2);
});

test("首个失败当次拒绝，已开句柄恰好关闭一次，不回退或泄露路径", async () => {
  const { resolve, node, open, query, close } = await bindings();
  open.mockReturnValueOnce(null).mockReturnValueOnce(0xffffffffffffffffn);
  query
    .mockReturnValueOnce(0)
    .mockReturnValueOnce(65536)
    .mockReturnValueOnce(65537)
    .mockImplementationOnce(encode("unrecognized"))
    .mockImplementationOnce(encode(extended + "\ud800"))
    .mockImplementationOnce(() => {
      throw new Error(file);
    });
  for (let i = 0; i < 8; i++) {
    expect(() => resolve(file)).toThrow(/^无法核实检索路径$/);
    expect(open).toHaveBeenCalledTimes(i + 1);
    expect(query).toHaveBeenCalledTimes(Math.max(0, i - 1));
    expect(close).toHaveBeenCalledTimes(Math.max(0, i - 1));
  }
  close.mockReturnValueOnce(0);
  expect(() => resolve(file)).toThrow(/^无法核实检索路径$/);
  expect(resolve(file)).toBe(file);
  expect(close).toHaveBeenCalledTimes(8);
  expect(node).not.toHaveBeenCalled();
});
