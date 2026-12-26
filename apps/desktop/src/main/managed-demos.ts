import { HUHU_DIR, VaultJsonSchema } from "@huhu/vault";
import { randomUUID } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
} from "node:fs";
import path from "node:path";
import { saveStartupVault } from "./startup-vault.js";
import { checkEmptyTarget, copyDemoVault } from "./vault-session.js";

export function vaultIdentity(root: string) {
  try {
    const data = path.join(root, HUHU_DIR);
    const file = path.join(data, "vault.json");
    if (!lstatSync(root).isDirectory() || !lstatSync(data).isDirectory() || !lstatSync(file).isFile()) return;
    return VaultJsonSchema.parse(JSON.parse(readFileSync(file, "utf8"))).id;
  } catch {
    return;
  }
}

const title = "HUHU 示例资料库";
const numbered = /^HUHU 示例资料库(?: ([1-9]\d*))?$/u;
type Owner = { session: object; sender: object; vaultId: string };
type Pending = Owner & { target: string; source: string; directoryId: string };
function directoryId(dir: string) {
  const stat = lstatSync(dir, { bigint: true });
  if (!stat.isDirectory() || stat.ino === 0n) throw new Error("无法确认临时目录身份。");
  return [stat.dev, stat.ino, stat.birthtimeNs].join("/");
}

/** Keep one managed selection independently of the app's startup target. Never persist the recent list. */
export class ManagedDemos {
  private readonly root: string;
  private readonly pending = new Map<string, Pending>();
  constructor(private readonly profile: string) {
    this.root = path.join(profile, "demos");
  }

  private owns(folder: string) {
    return (
      path.dirname(folder) === this.root &&
      numbered.test(path.basename(folder)) &&
      lstatSync(this.root, { throwIfNoEntry: false })?.isDirectory() === true
    );
  }

  async remember(folder: string, vaultId: string) {
    if (this.owns(folder) && vaultIdentity(folder) === vaultId)
      await saveStartupVault(this.root, { path: folder, vaultId, readOnly: false });
  }

  private selection() {
    try {
      const file = path.join(this.root, "last-vault.json");
      if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return;
      const saved: unknown = JSON.parse(readFileSync(file, "utf8"));
      if (
        saved &&
        typeof saved === "object" &&
        "path" in saved &&
        typeof saved.path === "string" &&
        this.owns(saved.path) &&
        "vaultId" in saved &&
        typeof saved.vaultId === "string" &&
        vaultIdentity(saved.path) === saved.vaultId
      )
        return { path: saved.path, vaultId: saved.vaultId };
    } catch {
      // A replaced or unavailable folder is never initialized as a new vault on resume.
    }
  }

  describe(current: string | null) {
    const parent = lstatSync(this.root, { throwIfNoEntry: false });
    if (parent && !parent.isDirectory()) throw new Error("示例目录不可用，请检查应用数据目录。");
    let highest = 0;
    for (const name of parent ? readdirSync(this.root) : []) {
      const match = numbered.exec(name);
      if (!match) continue;
      const index = Number(match[1] ?? "1");
      if (Number.isSafeInteger(index)) highest = Math.max(highest, index);
    }
    const saved = parent ? this.selection() : undefined;
    return {
      next: path.join(this.root, highest ? title + " " + (highest + 1) : title),
      last: saved?.path ?? null,
      current: !!current && saved?.path === current,
    };
  }

  resume(expected: string) {
    const saved = this.selection();
    if (!saved || saved.path !== expected) throw new Error("示例资料库已变化，请重新选择。");
    return saved.vaultId;
  }

  create(bundled: string, expected: string) {
    const { next } = this.describe(null);
    if (expected !== next) throw new Error("示例路径已变化，请重新确认。");
    mkdirSync(this.root, { recursive: true, mode: 0o700 });
    mkdirSync(next, { mode: 0o700 });
    const error = copyDemoVault(bundled, next);
    if (error) throw new Error(error.message);
  }

  reserve(source: string, target: string, owner: Owner) {
    if (this.resume(source) !== owner.vaultId) throw new Error("示例身份已变化。");
    const failure = checkEmptyTarget(target);
    if (failure) throw new Error(failure.message);
    const dir = lstatSync(target, { throwIfNoEntry: false });
    if (dir && !dir.isDirectory()) throw new Error("请选择空文件夹，不能使用链接。");
    const actual = dir ? realpathSync(target) : path.join(realpathSync(path.dirname(target)), path.basename(target));
    const rel = path.relative(realpathSync(this.root), actual);
    if (!(path.isAbsolute(rel) || rel === ".." || rel.startsWith(".." + path.sep)))
      throw new Error("请选择受管示例目录之外的空文件夹。");
    const directory = mkdtempSync(path.join(this.profile, "save-demo-"));
    const archive = path.join(directory, randomUUID() + ".zip");
    this.pending.set(archive, { source, target, ...owner, directoryId: directoryId(directory) });
    return archive;
  }

  private release(archive: string, request: Pending) {
    const directory = path.dirname(archive);
    if (directoryId(directory) !== request.directoryId) throw new Error("临时目录已变化，保留其中的文件。");
    const file = lstatSync(archive, { throwIfNoEntry: false });
    if (file) {
      if (!file.isFile() || file.nlink !== 1) throw new Error("临时数据包已变化。");
      unlinkSync(archive);
    }
    rmdirSync(directory);
    this.pending.delete(archive);
  }

  dispose(sender?: object) {
    for (const [archive, request] of this.pending) {
      if (sender && sender !== request.sender) continue;
      try {
        this.release(archive, request);
      } catch {
        console.warn("示例临时目录仍在使用或已变化，未继续清理。");
      }
    }
  }

  finish(archive: string, owner: Owner, importedId?: string) {
    const request = this.pending.get(archive);
    if (
      !request ||
      request.sender !== owner.sender ||
      request.session !== owner.session ||
      owner.vaultId !== request.vaultId
    )
      throw new Error("另存请求已失效。");
    this.release(archive, request);
    if (importedId === undefined) return;
    if (
      this.resume(request.source) !== request.vaultId ||
      importedId === request.vaultId ||
      vaultIdentity(request.target) !== importedId
    )
      throw new Error("另存结果无法确认，仍保留当前示例。请核对目标文件夹。");
    return request.target;
  }
}
