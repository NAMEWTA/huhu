import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);

export function platformRename() {
  const koffi = require("koffi") as typeof import("koffi");
  if (process.platform === "win32") {
    const kernel = koffi.load("kernel32.dll");
    const move = kernel.func("int __stdcall MoveFileExW(str16, str16, uint32_t)");
    const lastError = kernel.func("uint32_t __stdcall GetLastError()");
    return (from: string, to: string) =>
      move(path.toNamespacedPath(from), path.toNamespacedPath(to), 0) ? 0 : lastError();
  }
  if (process.platform === "darwin") {
    const rename = koffi.load("/usr/lib/libSystem.B.dylib").func("int renamex_np(str, str, unsigned int)");
    return (from: string, to: string) => (rename(from, to, 0x04 /* RENAME_EXCL */) === 0 ? 0 : koffi.errno());
  }
  if (process.platform === "linux") {
    const rename = koffi.load(null).func("int renameat2(int, str, int, str, unsigned int)");
    const atCwd = -100; // AT_FDCWD
    return (from: string, to: string) =>
      rename(atCwd, from, atCwd, to, 1 /* RENAME_NOREPLACE */) === 0 ? 0 : koffi.errno();
  }
  throw new Error("此操作系统没有受支持的独占移动接口");
}
