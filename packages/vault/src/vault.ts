import { createHash, randomUUID } from "node:crypto";
import { accessSync, chmodSync, constants as fsConstants, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { HuhuError, newVaultId, errors } from "@huhu/contracts";
import lockfile from "proper-lockfile";
import { z } from "zod";
import { ReceiptLog } from "./receipts.js";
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
  return new HuhuError("READ_ONLY_VAULT", `无法写入此目录：${root}（没有写权限），可以只读打开`, { recovery: [{ action: "open-readonly", label: "只读打开" }] });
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
  if (!st.isDirectory() || st.isSymbolicLink() || (uid !== undefined && st.uid !== uid)) throw errors.invalidInput(`临时状态目录不可信：${base}`);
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

/** 锁文件的持有者已确认死亡（pid 不存在）。pid 存活或记录缺失时保守地返回 false。 */
function ownerIsDead(root: string): boolean {
  try {
    const pid = Number(readFileSync(ownerFile(root), "utf8").trim());
    if (!Number.isInteger(pid) || pid <= 0) return false;
    process.kill(pid, 0);
    return false;
  } catch (e) {
    return (e as { code?: string }).code === "ESRCH";
  }
}

/** 锁最近仍被刷新（持有者刚刚存活过）。 */
function lockIsFresh(lockPath: string, ms: number): boolean {
  try {
    return Date.now() - statSync(lockPath).mtimeMs < ms;
  } catch {
    return false;
  }
}

// PID alone cannot distinguish two opens in the same process.
function instance(file: string) {
  const stat = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  return stat && [stat.dev, stat.ino, stat.birthtimeNs].join(":");
}

function publishOwner(root: string, lock: string, unlock: () => Promise<void>) {
  const file = ownerFile(root);
  const tmp = file + "." + randomUUID() + ".tmp";
  const acquired = instance(lock);
  if (!acquired) throw new Error("写者锁已丢失");
  try {
    writeFileSync(tmp, String(process.pid), { flag: "wx", mode: 0o600 });
    if (instance(lock) !== acquired) throw new Error("写者锁已更换");
    const owner = instance(tmp);
    renameSync(tmp, file);
    return async () => {
      let owned = true;
      try {
        owned = instance(lock) === acquired;
        if (!owned) return;
        if (owner && instance(file) === owner && readFileSync(file, "utf8") === String(process.pid)) rmSync(file, { force: true });
      } finally {
        if (owned) await unlock();
      }
    };
  } finally {
    rmSync(tmp, { force: true });
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
    if (this.readOnly) throw errors.readOnlyVault();
  }

  private readDisk(): VaultJson | null {
    try {
      const parsed = VaultJsonSchema.safeParse(JSON.parse(readFileSync(path.join(this.root, HUHU_DIR, "vault.json"), "utf8")));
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
    const metaPath = path.join(real, HUHU_DIR, "vault.json");
    let info: VaultJson;
    let stateDir: string | undefined;
    if (existsSync(metaPath)) {
      const parsed = VaultJsonSchema.safeParse(JSON.parse(readFileSync(metaPath, "utf8")));
      if (!parsed.success) throw errors.invalidInput("vault.json 格式不正确", parsed.error.issues);
      if (parsed.data.formatVersion > FORMAT_VERSION && !opts.readOnly) throw new HuhuError("READ_ONLY_VAULT", "该 Vault 由更新版本的 HUHU 创建，只能只读打开");
      info = parsed.data;
      // 只读打开一个 .huhu 不可写的 Vault：运行状态改放临时目录
      if (opts.readOnly && !isWritableDir(path.join(real, HUHU_DIR))) stateDir = scratchStateDir(real);
    } else if (opts.create) {
      if (opts.readOnly) throw errors.readOnlyVault();
      try {
        mkdirSync(path.join(real, HUHU_DIR), { recursive: true });
        info = { kind: "huhu-vault", id: newVaultId(), name: opts.name ?? path.basename(real), description: "", formatVersion: FORMAT_VERSION, createdAt: new Date().toISOString() };
        writeFileSync(metaPath, JSON.stringify(info, null, 2) + "\n");
      } catch (e) {
        throw notWritable(e, real) ?? e;
      }
    } else if (opts.readOnly) {
      // 只读浏览一个普通文件夹（比如没有写权限）：不创建 .huhu；Vault 身份由路径派生，运行状态放临时目录
      info = { kind: "huhu-vault", id: `vault-${createHash("sha1").update(real).digest("hex").slice(0, 12)}`, name: path.basename(real), description: "", formatVersion: FORMAT_VERSION, createdAt: new Date(0).toISOString() };
      stateDir = scratchStateDir(real);
    } else {
      throw errors.notFound(`不是 HUHU Vault：${real}`);
    }

    let release: (() => Promise<void>) | null = null;
    if (!opts.readOnly) {
      try {
        mkdirSync(path.join(real, HUHU_DIR), { recursive: true });
      } catch (e) {
        throw notWritable(e, real) ?? e;
      }
      const lockOpts = { lockfilePath: path.join(real, HUHU_DIR, "writer.lock"), stale: 15_000, update: 5_000, realpath: false };
      const acquire = () => lockfile.lock(path.join(real, HUHU_DIR), lockOpts);
      try {
        try {
          release = await acquire();
        } catch (e) {
          // 持锁的 Engine 已崩溃（pid 不存在）：回收陈旧锁，而不是等 15 秒。
          // 锁刚被刷新过时先等待（最多 3 秒），避免与"刚刚获取锁、尚未写 pid 文件"的新写者竞争。
          if ((e as { code?: string }).code !== "ELOCKED" || !ownerIsDead(real)) throw e;
          const stale = instance(lockOpts.lockfilePath);
          const deadline = Date.now() + 3_000;
          while (lockIsFresh(lockOpts.lockfilePath, 2_000) && Date.now() < deadline) await sleep(200);
          if (!stale || stale !== instance(lockOpts.lockfilePath) || !ownerIsDead(real)) throw e;
          rmSync(lockOpts.lockfilePath, { recursive: true, force: true });
          release = await acquire();
        }
        release = publishOwner(real, lockOpts.lockfilePath, release);
      } catch (e) {
        await release?.();
        if ((e as { code?: string }).code === "ELOCKED") {
          throw new HuhuError("READ_ONLY_VAULT", "Vault 正被另一个 HUHU 实例使用，可以只读打开", { recovery: [{ action: "open-readonly", label: "只读打开" }] });
        }
        throw notWritable(e, real) ?? e;
      }
    }
    return new Vault(real, info, opts.readOnly === true, new VaultFiles(real, new ReceiptLog(), opts.readOnly === true), release, stateDir);
  }

  private closing?: Promise<void>;
  close(): Promise<void> {
    // The owner record must be removed while the writer lock is still held.
    return (this.closing ??= this.release?.() ?? Promise.resolve());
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
