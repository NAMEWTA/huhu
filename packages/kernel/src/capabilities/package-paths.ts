import { createHash } from "node:crypto";
import { createReadStream, lstatSync, mkdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { directoryInstance, type Vault } from "@huhu/vault";
import { z } from "zod";

export const within = (root: string, p: string): boolean => {
  const rel = path.relative(root, p);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};

/** 路径所在位置的真实路径（目标尚不存在时取最近的已存在祖先），用于判断是否落在 Vault 内。 */
export function realish(p: string): string {
  let cur = path.resolve(p);
  const rest: string[] = [];
  while (!lexists(cur)) {
    // lstat：悬空符号链接也算存在，不能当作“不存在”继续往上找
    rest.unshift(path.basename(cur));
    const up = path.dirname(cur);
    if (up === cur) break;
    cur = up;
  }
  try {
    return path.join(realpathSync(cur), ...rest);
  } catch {
    throw errors.invalidInput("路径里含有无法解析的符号链接");
  }
}

export function lexists(p: string): boolean {
  try {
    lstatSync(p);
    return true;
  } catch {
    return false;
  }
}

export function sha256File(file: string, signal: AbortSignal, onBytes?: (bytes: number) => void): Promise<string> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const h = createHash("sha256");
    let processed = 0;
    createReadStream(file, { signal })
      .on("data", (d) => {
        h.update(d);
        if (onBytes) {
          processed += d.length;
          onBytes(processed);
        }
      })
      .on("error", reject)
      .on("end", () => resolve(h.digest("hex")));
  });
}
export const packageId = z.uuidv4();
export const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
export const leaf = z
  .string()
  .trim()
  .min(1)
  .max(180)
  .refine(
    (name) =>
      !/[/\\:\p{Cc}]/u.test(name) && name !== "." && name !== ".." && !name.startsWith(".") && !name.endsWith("."),
    "请输入单个文件或目录名称",
  );
export const zipLeaf = leaf.refine((name) => name.toLowerCase().endsWith(".zip"), "请选择 ZIP 数据包");
export const maxUploadBytes = 1024 * 1024 * 1024;
export const browserPackage = { plugin: "kernel", exposable: false, defaultExposed: false, risk: "high" } as const;

function privateChild(parent: string, name: string, create: boolean): string {
  const child = path.join(parent, name);
  if (create) {
    try {
      mkdirSync(child, { mode: 0o700 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  const entry = lstatSync(child, { throwIfNoEntry: false });
  const uid = process.getuid?.();
  if (!entry?.isDirectory() || (uid !== undefined && (entry.uid !== uid || (entry.mode & 0o077) !== 0)))
    throw errors.invalidInput("数据包目录不存在或不可信");
  return child;
}
export function packageDirectory(vault: Vault, caller: string, subject: string | undefined, create: boolean): string {
  const root = realpathSync(vault.root);
  const parent = path.dirname(root);
  if (parent === root) throw errors.invalidInput("当前 Vault 没有可用的相邻数据包目录");
  const binding = createHash("sha256")
    .update(JSON.stringify([root, vault.id, directoryInstance(root)]))
    .digest("hex")
    .slice(0, 24);
  const owner = createHash("sha256")
    .update(JSON.stringify([caller, subject]))
    .digest("hex");
  return privateChild(privateChild(parent, `.huhu-packages-${binding}`, create), owner, create);
}
export function savedArchive(file: string) {
  const st = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  if (!st?.isFile() || st.nlink !== 1n) throw errors.notFound("服务器数据包");
  return { size: Number(st.size), version: [st.dev, st.ino, st.size, st.mtimeNs, st.ctimeNs].join(":") };
}
