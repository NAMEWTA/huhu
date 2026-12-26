import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { createHash, randomUUID } from "node:crypto";
import {
  accessSync,
  chmodSync,
  constants as fsConstants,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
  statSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { HuhuError, newVaultId, errors } from "@huhu/contracts";
import { z } from "zod";
import { ReadOnlyRoot } from "./identity.js";
import { ReceiptLog } from "./receipts.js";
import { publishDirectory, stagedDirectory } from "./package/publish-directory.js";
import { VaultFiles } from "./write.js";

export const VaultJsonSchema = z.object({
  kind: z.literal("huhu-vault"),
  id: z.string().regex(/^vault-[0-9a-z]+$/),
  name: z.string().min(1),
  description: z.string().default(""),
  formatVersion: z.number().int(),
  createdAt: z.string(),
});
export type VaultJson = z.infer<typeof VaultJsonSchema>;

export const FORMAT_VERSION = 1;

/** 权限不足 / 只读文件系统 → “无法写入”，并提示可以只读打开；其他错误返回 null。 */
function notWritable(e: unknown, root: string): HuhuError | null {
  const code = (e as { code?: string }).code;
  if (code !== "EACCES" && code !== "EPERM" && code !== "EROFS") return null;
  return new HuhuError("READ_ONLY_VAULT", `无法写入此目录：${root}（没有写权限），可以只读打开`, {
    recovery: [{ action: "open-readonly", label: "只读打开" }],
  });
}

/** 是否含控制字符（allowNewline 时允许 \n 与 \t）。逐码判断，避免控制字符正则。 */
function hasControlChars(s: string, allowNewline: boolean): boolean {
  for (const ch of s) {
    const c = ch.codePointAt(0) as number;
    if (c === 0x7f || (c < 0x20 && !(allowNewline && (c === 0x0a || c === 0x09)))) return true;
  }
  return false;
}
export const HUHU_DIR = ".huhu";

/** 只读打开且磁盘不可写时的运行状态目录：按 Vault 路径固定在系统临时目录下，重复打开同一目录得到同一处。 */
function scratchStateDir(real: string): string {
  const base = path.join(os.tmpdir(), `huhu-readonly-${createHash("sha1").update(real).digest("hex").slice(0, 12)}`);
  const dir = path.join(base, HUHU_DIR);
  mkdirSync(base, { recursive: true, mode: 0o700 });
  // 临时目录是公共位置：只使用属于当前用户的真实目录（不是符号链接），且不对其他用户开放
  const st = lstatSync(base);
  const uid = process.getuid?.();
  if (!st.isDirectory() || st.isSymbolicLink() || (uid !== undefined && st.uid !== uid))
    throw errors.invalidInput(`临时状态目录不可信：${base}`);
  if (process.platform !== "win32") chmodSync(base, 0o700);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function isWritableDir(dir: string): boolean {
  try {
    accessSync(dir, fsConstants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** 本机标识：用于 runtime/<machineId>/ 目录名，同一台机器稳定。 */
export function machineId(): string {
  // A numeric container UID can own the Vault without an entry in /etc/passwd.
  const user = process.getuid?.() ?? os.userInfo().username;
  return createHash("sha256").update(`${os.hostname()}|${user}`).digest("hex").slice(0, 12);
}

/** 持锁进程的 pid 记录：获取锁之后立即写入，释放时删除。 */
function ownerFile(root: string): string {
  return path.join(root, HUHU_DIR, "writer.pid");
}

// Match the OS process incarnation, not just the recycled numeric PID. A
// failed probe is inconclusive and never authorizes stealing a live lease.
function windowsProcessStart() {
  const koffi = createRequire(import.meta.url)("koffi") as typeof import("koffi");
  const kernel = koffi.load("kernel32.dll");
  const open = kernel.func("void * __stdcall OpenProcess(uint32_t, int, uint32_t)");
  const times = kernel.func("int __stdcall GetProcessTimes(void *, void *, void *, void *, void *)");
  const close = kernel.func("int __stdcall CloseHandle(void *)");
  return (pid: number) => {
    const handle = open(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, 0, pid);
    if (!handle) throw new Error("无法查询写者进程");
    try {
      const created = Buffer.alloc(8);
      if (!times(handle, created, Buffer.alloc(8), Buffer.alloc(8), Buffer.alloc(8)))
        throw new Error("无法查询写者启动时间");
      return created.readBigUInt64LE().toString();
    } finally {
      close(handle);
    }
  };
}
let queryWindowsStart: ReturnType<typeof windowsProcessStart> | undefined;

function processStart(pid: number) {
  if (process.platform === "win32") return (queryWindowsStart ??= windowsProcessStart())(pid);
  if (process.platform === "linux") {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    const ticks = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
    if (!ticks) throw new Error("无法查询写者启动时间");
    return readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim() + ":" + ticks;
  }
  const started = execFileSync("/bin/ps", ["-p", String(pid), "-o", "lstart="], {
    encoding: "utf8",
    env: { LC_ALL: "C", TZ: "UTC" },
    timeout: 2000,
  }).trim();
  if (!started) throw new Error("无法查询写者启动时间");
  return started;
}

function ownerState(marker: string): "alive" | "dead" | "unknown" {
  try {
    const { pid, start } = JSON.parse(readFileSync(marker, "utf8")) as { pid: number; start: string };
    if (!Number.isSafeInteger(pid) || pid <= 0 || !start || typeof start !== "string") return "unknown";
    try {
      process.kill(pid, 0);
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "ESRCH" ? "dead" : "unknown";
    }
    return processStart(pid) === start ? "alive" : "dead";
  } catch {
    return "unknown";
  }
}

/** 锁最近仍被刷新（持有者刚刚存活过）。 */
function lockIsFresh(lockPath: string, ms: number): boolean {
  return Date.now() - statSync(lockPath).mtimeMs < ms;
}

// PID alone cannot distinguish two opens in the same process.
function instance(file: string) {
  const stat = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return stat && [stat.dev, stat.ino, stat.birthtimeNs].join(":");
}

// Publish a non-empty directory atomically. A stale owner can only unlink its
// own random marker. Even a racing rmdir cannot remove a new non-empty lock.
function retireLock(lock: string, acquired: string, marker: string | undefined) {
  if (instance(lock) !== acquired) return;
  if (marker) unlinkSync(marker);
  if (instance(lock) === acquired) rmdirSync(lock);
}

async function acquireWriter(root: string) {
  const lock = path.join(root, HUHU_DIR, "writer.lock");
  const busy = () =>
    new HuhuError("READ_ONLY_VAULT", "Vault 正被另一个 HUHU 实例使用，可以只读打开", {
      recovery: [{ action: "open-readonly", label: "只读打开" }],
    });
  const stale = instance(lock);
  if (stale) {
    if (!lstatSync(lock).isDirectory()) throw busy();
    const names = readdirSync(lock);
    if (names.length > 1 || names.some((name) => !/^lease-[0-9a-f-]{36}$/.test(name))) throw busy();
    const marker = names[0] && path.join(lock, names[0]);
    const heartbeat = marker || lock;
    const lease = marker && instance(marker);
    if (marker) {
      if (!lease || ownerState(marker) !== "dead") throw busy();
      const deadline = Date.now() + 3_000;
      while (lockIsFresh(heartbeat, 2_000) && Date.now() < deadline) await sleep(200);
    }
    if (instance(lock) !== stale || lockIsFresh(heartbeat, marker ? 2_000 : 15_000)) throw busy();
    if (marker && (instance(marker) !== lease || ownerState(marker) !== "dead")) throw busy();
    retireLock(lock, stale, marker);
  }

  const id = randomUUID();
  const stage = lock + "." + id + ".tmp";
  const name = "lease-" + id;
  const marker = path.join(lock, name);
  const pid = ownerFile(root);
  const tmp = pid + "." + id + ".tmp";
  const evidence = JSON.stringify({ pid: process.pid, start: processStart(process.pid) });
  mkdirSync(stage, { mode: 0o700 });
  const temporary = stagedDirectory(stage);
  let acquired: string;
  let lease: string;
  try {
    writeFileSync(path.join(stage, name), evidence, { flag: "wx", mode: 0o600 });
    const staged = instance(stage);
    const token = instance(path.join(stage, name));
    if (!staged || !token) throw new Error("写者锁暂存已丢失");
    acquired = staged;
    lease = token;
    const unchanged = () => {
      temporary.verify();
      if (instance(path.join(stage, name)) !== token) throw new Error("写者锁暂存已更换");
    };
    for (const delay of publishDirectory(stage, lock, "writer.lock", unchanged)) await sleep(delay);
  } catch (error) {
    temporary.cleanup();
    if (error instanceof HuhuError && error.code === "NAME_CONFLICT") throw busy();
    throw error;
  }
  let owner: string | undefined;
  let pidPublished = false;
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  let released = false;
  function stop() {
    stopped = true;
    clearInterval(timer);
    process.off("exit", onExit);
  }
  function owns() {
    let verified = false;
    try {
      verified = instance(lock) === acquired && instance(marker) === lease;
      return verified;
    } finally {
      if (!verified) stop();
    }
  }
  function release() {
    if (released) return;
    const protectedStop = stopped;
    stop();
    if (!owns()) return;
    const pidMatches = owner && instance(pid) === owner && readFileSync(pid, "utf8") === String(process.pid);
    // A stopped writer cannot resume writes. A later close may still retire
    // its own lease after independently verifying all three entries.
    if (protectedStop && pidPublished && !pidMatches) return;
    if (!owns()) return;
    try {
      if (pidMatches) {
        rmSync(pid, { force: true });
        pidPublished = false;
      }
    } finally {
      if (owns()) retireLock(lock, acquired, marker);
      released = true;
    }
  }
  function onExit() {
    if (stopped) return;
    try {
      release();
    } catch {
      console.error("[huhu] writer lock cleanup failed");
    }
  }
  try {
    try {
      writeFileSync(tmp, String(process.pid), { flag: "wx", mode: 0o600 });
      owner = instance(tmp);
      if (!owner || !owns()) throw new Error("写者锁已更换");
      renameSync(tmp, pid);
      pidPublished = true;
    } finally {
      rmSync(tmp, { force: true });
    }
    if (!owns()) throw new Error("写者锁已更换");
    process.once("exit", onExit);
    const files = new WriterFiles(root, {
      stop,
      assertHeld() {
        if (stopped || !owns()) throw errors.readOnlyVault();
      },
    });
    timer = setInterval(() => {
      try {
        if (!owns()) return files.invalidate(errors.readOnlyVault());
        const now = new Date();
        utimesSync(marker, now, now);
      } catch (cause) {
        files.invalidate(cause);
        console.error("[huhu] writer lock verification failed");
      }
    }, 5000).unref();
    return {
      files,
      close: async () => release(),
    };
  } catch (error) {
    try {
      release();
    } catch (cleanup) {
      throw new AggregateError([error, cleanup], "写者锁发布回滚失败", { cause: error });
    }
    throw error;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class WriterFiles extends VaultFiles {
  private sealed = false;
  constructor(
    root: string,
    private readonly writer: { assertHeld(): void; stop(): void },
  ) {
    super(root);
  }
  protected override get draining() {
    return this.sealed;
  }
  protected override verifyHeld() {
    this.writer.assertHeld();
  }
  override invalidate(cause: unknown) {
    super.invalidate(cause);
    this.writer.stop();
  }
  override assertWritable() {
    super.assertWritable();
    try {
      this.verifyHeld();
    } catch (cause) {
      this.invalidate(cause);
      throw cause;
    }
  }
  async shutdown(release: () => Promise<void>) {
    this.sealed = true;
    await this.drainWrites();
    await release();
  }
}

export interface OpenOptions {
  /** 目录不含 .huhu/vault.json 时创建它（只创建 .huhu，不动已有文件）。 */
  create?: boolean;
  name?: string;
  /** 只读打开：不取写者锁，对 Vault 文件的所有写入返回 READ_ONLY_VAULT（设置、通知等运行状态写在 `stateDir`，不属于 Vault 内容）。 */
  readOnly?: boolean;
}

/** 已打开的 Vault：持有写者锁，提供受守卫的文件访问。 */
export class Vault {
  private constructor(
    readonly root: string,
    readonly info: VaultJson,
    readonly readOnly: boolean,
    readonly files: VaultFiles,
    private readonly release: (() => Promise<void>) | null,
    /** 运行状态（设置、索引缓存、通知、会话记录…）的根目录：通常是 `<root>/.huhu`；目录不可写、只读打开时指向系统临时目录，磁盘上的 Vault 不被改动。 */
    readonly stateDir: string = path.join(root, HUHU_DIR),
  ) {}

  get id(): string {
    return this.info.id;
  }

  get runtimeDir(): string {
    return path.join(this.stateDir, "runtime", machineId());
  }

  assertWritable(): void {
    this.files.assertWritable();
  }

  private readDisk(): VaultJson | null {
    try {
      const parsed = VaultJsonSchema.safeParse(
        JSON.parse(readFileSync(path.join(this.root, HUHU_DIR, "vault.json"), "utf8")),
      );
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  /** 磁盘上最新的 vault.json（同步拉取或外部修改后与启动时读到的缓存可能不同）；读不了或格式不对时退回缓存。 */
  currentInfo(): VaultJson {
    const disk = this.readDisk();
    if (disk) Object.assign(this.info, disk);
    return disk ?? this.info;
  }

  /** 修改名称与描述（只写 vault.json 的这两个字段，不移动目录）。以磁盘上的最新内容为基础合并，原子替换；只读 Vault 拒绝。 */
  updateInfo(patch: { name?: string; description?: string }): VaultJson {
    this.assertWritable();
    const cur = this.readDisk();
    if (!cur) throw errors.invalidInput("vault.json 无法读取或格式不正确，没有改动；请先检查该文件");
    Object.assign(this.info, cur);
    const name = (patch.name ?? cur.name).trim();
    const description = (patch.description ?? cur.description).trim();
    if (!name || [...name].length > 80) throw errors.invalidInput("Vault 名称需要 1–80 个字");
    if (hasControlChars(name, false)) throw errors.invalidInput("Vault 名称不能包含换行或控制字符");
    if ([...description].length > 500) throw errors.invalidInput("描述最多 500 个字");
    if (hasControlChars(description, true)) throw errors.invalidInput("描述不能包含控制字符");
    const next: VaultJson = { ...cur, name, description };
    const file = path.join(this.root, HUHU_DIR, "vault.json");
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n");
    renameSync(tmp, file);
    Object.assign(this.info, next);
    return next;
  }

  static async open(root: string, opts: OpenOptions = {}): Promise<Vault> {
    if (!existsSync(root) || !statSync(root).isDirectory()) throw errors.notFound(`目录不存在：${root}`);
    const real = path.resolve(root);
    const readOnlyRoot = opts.readOnly ? new ReadOnlyRoot(real) : undefined;
    const metaPath = path.join(readOnlyRoot?.physical ?? real, HUHU_DIR, "vault.json");
    let info: VaultJson;
    let stateDir: string | undefined;
    if (existsSync(metaPath)) {
      const parsed = VaultJsonSchema.safeParse(JSON.parse(readFileSync(metaPath, "utf8")));
      if (!parsed.success) throw errors.invalidInput("vault.json 格式不正确", parsed.error.issues);
      if (parsed.data.formatVersion > FORMAT_VERSION && !opts.readOnly)
        throw new HuhuError("READ_ONLY_VAULT", "该 Vault 由更新版本的 HUHU 创建，只能只读打开");
      info = parsed.data;
      // 只读打开一个 .huhu 不可写的 Vault：运行状态改放临时目录
      if (opts.readOnly && !isWritableDir(path.join(real, HUHU_DIR))) stateDir = scratchStateDir(real);
    } else if (opts.create) {
      if (opts.readOnly) throw errors.readOnlyVault();
      try {
        mkdirSync(path.join(real, HUHU_DIR), { recursive: true });
        info = {
          kind: "huhu-vault",
          id: newVaultId(),
          name: opts.name ?? path.basename(real),
          description: "",
          formatVersion: FORMAT_VERSION,
          createdAt: new Date().toISOString(),
        };
        writeFileSync(metaPath, JSON.stringify(info, null, 2) + "\n");
      } catch (e) {
        throw notWritable(e, real) ?? e;
      }
    } else if (opts.readOnly) {
      // 只读浏览一个普通文件夹（比如没有写权限）：不创建 .huhu；Vault 身份由路径派生，运行状态放临时目录
      info = {
        kind: "huhu-vault",
        id: `vault-${createHash("sha1").update(real).digest("hex").slice(0, 12)}`,
        name: path.basename(real),
        description: "",
        formatVersion: FORMAT_VERSION,
        createdAt: new Date(0).toISOString(),
      };
      stateDir = scratchStateDir(real);
    } else {
      throw errors.notFound(`不是 HUHU Vault：${real}`);
    }

    let writer: Awaited<ReturnType<typeof acquireWriter>> | undefined;
    if (!opts.readOnly) {
      try {
        mkdirSync(path.join(real, HUHU_DIR), { recursive: true });
      } catch (e) {
        throw notWritable(e, real) ?? e;
      }
      try {
        writer = await acquireWriter(real);
      } catch (e) {
        throw notWritable(e, real) ?? e;
      }
    }
    if (!writer) {
      readOnlyRoot?.assertCurrent();
      return new Vault(real, info, true, new VaultFiles(real, new ReceiptLog(), true, readOnlyRoot), null, stateDir);
    }
    const { files } = writer;
    const release = writer.close;
    return new Vault(real, info, false, files, () => files.shutdown(release), stateDir);
  }

  private closing: Promise<void> | undefined;
  close(): Promise<void> {
    // The owner record must be removed while the writer lock is still held.
    return (this.closing ??=
      this.release?.().catch((error: unknown) => {
        this.closing = undefined;
        throw error;
      }) ?? Promise.resolve());
  }
}

/** 从目录向上查找含 .huhu/vault.json 的 Vault 根。 */
export function findVaultRoot(start: string): string | null {
  let dir = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(dir, HUHU_DIR, "vault.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** 顶层非隐藏条目数（启动页展示用）。 */
export function countEntries(root: string): number {
  return readdirSync(root).filter((n) => !n.startsWith(".")).length;
}
