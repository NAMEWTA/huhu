import { closeSync, lstatSync, openSync, realpathSync, unlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

/** Hold one actual, already-existing ordinary synthetic test file using Windows
 * file sharing, not a SQLite transaction, a mock error or a real user location.
 * This helper accepts only dedicated disposable children of the system test temp. */
export async function withWindowsFileHold<T>(
  root: string,
  relative: string,
  mode: "no-share" | "deny-delete",
  run: (observedCode: "EBUSY" | "EPERM" | "EACCES") => Promise<T> | T,
): Promise<T> {
  if (process.platform !== "win32") throw new Error("actual Windows sharing hold requires Windows");
  const home = realpathSync.native(tmpdir());
  const directory = realpathSync.native(root);
  const child = path.relative(home, directory);
  if (!/^huhu-actual-lock-[^\\/]+$/.test(child)) throw new Error("not an exclusive synthetic lock fixture root");
  const target = path.resolve(directory, relative);
  const rel = path.relative(directory, target);
  if (!rel || rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel))
    throw new Error("synthetic sharing fixture path outside its root");
  const actual = realpathSync.native(target);
  const entry = lstatSync(target);
  if (path.relative(target, actual) !== "" || !entry.isFile() || entry.nlink !== 1)
    throw new Error("ordinary existing synthetic file required");
  // Establish that an ordinary Node handle succeeds BEFORE this hold; an
  // unrelated permission or missing-file error can never qualify as sharing.
  closeSync(openSync(actual, "r"));
  // Same dependency and native calling convention as Vault's real exclusive
  // move and writer-owner probes. OPEN_EXISTING never creates or truncates.
  const koffi = createRequire(import.meta.url)("koffi") as typeof import("koffi");
  const kernel = koffi.load("kernel32.dll");
  const create = kernel.func(
    "void * __stdcall CreateFileW(str16, uint32_t, uint32_t, void *, uint32_t, uint32_t, void *)",
  );
  const type = kernel.func("uint32_t __stdcall GetFileType(void *)");
  const close = kernel.func("int __stdcall CloseHandle(void *)");
  const handle = create(
    path.toNamespacedPath(actual),
    0x80000000 /* GENERIC_READ */,
    mode === "no-share" ? 0 : 3 /* FILE_SHARE_READ|FILE_SHARE_WRITE */,
    null,
    3 /* OPEN_EXISTING */,
    0x80,
    null,
  );
  if (type(handle) !== 1 /* FILE_TYPE_DISK */) throw new Error("actual synthetic file sharing handle unavailable");
  let settled: { ok: true; value: T } | { ok: false; error: unknown };
  try {
    let code: unknown;
    if (mode === "deny-delete") {
      // Read remains possible. The only delete probe is the disposable
      // synthetic cache file, which this actual sharing mode must protect.
      closeSync(openSync(actual, "r"));
      try {
        unlinkSync(actual);
      } catch (error) {
        code = (error as NodeJS.ErrnoException).code;
      }
    } else {
      let descriptor: number | undefined;
      try {
        descriptor = openSync(actual, "r");
      } catch (error) {
        code = (error as NodeJS.ErrnoException).code;
      }
      if (descriptor !== undefined) {
        closeSync(descriptor);
        throw new Error("the actual native sharing hold did not reject the open");
      }
    }
    if (code !== "EBUSY" && code !== "EPERM" && code !== "EACCES")
      throw new Error("actual Windows sharing conflict was not observed");
    settled = { ok: true, value: await run(code) };
  } catch (error) {
    settled = { ok: false, error };
  }
  if (!close(handle)) {
    const cleanup = new Error("failed to release actual synthetic file sharing hold");
    if (!settled.ok)
      throw new AggregateError([settled.error, cleanup], "synthetic file hold and cleanup failed", {
        cause: settled.error,
      });
    throw cleanup;
  }
  if (!settled.ok) throw settled.error;
  return settled.value;
}
