import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { isMainThread } from "node:worker_threads";
import { isCanonicalLocalRoot } from "./paths.js";

// Keep Node's handling of devices, streams, virtual archives and malformed UTF-16.
const specialName = /(?:^|\\)(?:con|prn|aux|nul|conin\$|conout\$|clock\$|(?:com|lpt)[0-9¹²³]) *(?:\.|\\|$)/iu;
const specialPath = /[\p{Cc}\p{Cs}<>:"|?*]|(?:[. ]|\.asar)(?:\\|$)/iu;

function bindWindowsPath() {
  const koffi = createRequire(import.meta.url)("koffi") as typeof import("koffi");
  const kernel = koffi.load("kernel32.dll");
  const open = kernel.func(
    "void * __stdcall CreateFileW(str16, uint32_t, uint32_t, void *, uint32_t, uint32_t, void *)",
  );
  const finalName = kernel.func("uint32_t __stdcall GetFinalPathNameByHandleW(void *, void *, uint32_t, uint32_t)");
  const close = kernel.func("int __stdcall CloseHandle(void *)");
  const capacity = 65536; // WCHARs, including space for the terminator
  const buffer = Buffer.alloc(capacity * 2);
  return (absolute: string) => {
    // libuv 1.52.1 src/win/fs.c fs__realpath. Only omit the separate length query.
    const handle = open(path.toNamespacedPath(absolute), 0, 0, null, 3, 0x02000080, null);
    if (!handle || BigInt.asIntN(64, handle) === -1n) return;
    let length = 0;
    let closed = false;
    try {
      length = finalName(handle, buffer, capacity, 0); // FILE_NAME_NORMALIZED | VOLUME_NAME_DOS
    } finally {
      closed = Boolean(close(handle));
    }
    if (!Number.isInteger(length) || length <= 0 || length >= capacity) return;
    const name = buffer.toString("utf16le", 0, length * 2);
    buffer.fill(0, 0, length * 2);
    if (!closed || name.includes("\0") || /\p{Cs}/u.test(name)) return;
    if (name.startsWith("\\\\?\\UNC\\")) return "\\\\" + name.slice(8);
    if (/^\\\\\?\\[a-z]:\\/i.test(name)) return name.slice(4);
  };
}

let windowsPath: ReturnType<typeof bindWindowsPath> | null | undefined;

/** Every search identity visit resolves the file and its root separately, including after dynamic callbacks. */
export function resolveSearchIdentityPath(absolute: string): string {
  if (
    // A worker can be terminated between native calls, before JS closes the handle.
    !isMainThread ||
    process.platform !== "win32" ||
    (process.arch !== "x64" && process.arch !== "arm64") ||
    process.permission ||
    typeof absolute !== "string" ||
    !isCanonicalLocalRoot(absolute) ||
    specialPath.test(absolute.slice(3)) ||
    specialName.test(absolute)
  )
    return realpathSync.native(absolute);

  if (windowsPath === undefined) {
    try {
      windowsPath = bindWindowsPath();
    } catch {
      // Packaging or native module initialization failed before any path was observed.
      windowsPath = null;
    }
  }
  if (!windowsPath) return realpathSync.native(absolute);
  try {
    const current = windowsPath(absolute);
    if (current) return current;
  } catch {
    // Never retry an observed failure, or expose a native error containing the path.
  }
  throw new Error("无法核实检索路径");
}
