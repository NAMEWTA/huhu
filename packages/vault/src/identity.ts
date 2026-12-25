import type { BigIntStats } from "node:fs";
import { realpathSync, statSync } from "node:fs";

/** 文件身份 `dev:ino`；文件系统不提供稳定 inode 时返回 null。 */
export function filesystemIdentity(stat: Pick<BigIntStats, "dev" | "ino">): string | null {
  if (stat.ino === 0n) return null;
  return `${stat.dev}:${stat.ino}`;
}

export function identityOfPath(abs: string): string | null {
  try {
    return filesystemIdentity(statSync(abs, { bigint: true }));
  } catch {
    return null;
  }
}

export function directoryInstance(abs: string): [identity: string, birthtime: string] | null {
  const stat = statSync(abs, { bigint: true });
  const identity = filesystemIdentity(stat);
  return stat.isDirectory() && identity && stat.birthtimeNs > 0n ? [identity, String(stat.birthtimeNs)] : null;
}

export class RootChanged extends Error {
  constructor() {
    super("无法核实只读资料库的原目录，请恢复原目录或重新打开资料库");
  }
}

/** 保留用户选择的入口，但只从打开时核实的目录实例采集。一次失配作废所有在途快照。 */
export class ReadOnlyRoot {
  readonly physical: string;
  readonly instance: readonly [string, string];
  private readonly listeners = new Set<() => void>();
  private lost = false;
  private epoch = 0;
  get revision() {
    return this.epoch;
  }

  constructor(private readonly entry: string) {
    this.physical = realpathSync.native(entry);
    const instance = directoryInstance(this.physical);
    if (!instance) throw new RootChanged();
    this.instance = instance;
  }

  onLost(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  current(): boolean {
    let valid = false;
    try {
      const actual = realpathSync.native(this.entry);
      const instance = actual === this.physical && directoryInstance(this.physical);
      valid = !!instance && instance[0] === this.instance[0] && instance[1] === this.instance[1];
    } catch {
      // 目录不可读与身份缺失都不能按路径放行。
    }
    if (!valid && !this.lost) {
      this.lost = true;
      this.epoch++;
      for (const listener of this.listeners) listener();
    } else if (valid) this.lost = false;
    return valid;
  }

  assertCurrent(revision = this.epoch) {
    if (!this.current() || revision !== this.epoch) throw new RootChanged();
  }
}

/** Binds a loopback descriptor to one vault directory, including volumes without a usable inode. */
export function endpointRootBinding(root: string): string {
  const instance = directoryInstance(root);
  return instance ? JSON.stringify(["directory", ...instance]) : JSON.stringify(["path", realpathSync(root)]);
}
