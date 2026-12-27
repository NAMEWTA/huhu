import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { errors, PluginManifestSchema, PluginStatusSchema, type PluginManifest } from "@huhu/contracts";
import { unzipSync } from "fflate";
import { z } from "zod";
import type { PluginManager } from "../plugin-manager.js";
import { BUILTIN_ONLY_PERMISSIONS, PERMISSION_TABLE } from "../permissions.js";
import { externalCommandDescriptors } from "./command-descriptors.js";

const MAX_FILES = 300;
const MAX_BYTES = 8 * 1024 * 1024;

const installation = z.object({
  version: PluginManifestSchema.shape.version,
  installationId: PluginStatusSchema.shape.installationId.unwrap(),
  grants: z.array(z.string()),
});
const location = installation.pick({ version: true });
type Installation = z.infer<typeof installation> | { version: string; installationId: null; grants: [] };

/** 无效记录只留下能安全定位的目录。不能据此运行、授予权限或擦除数据。 */
export function installationRecords(records: Record<string, unknown>): Record<string, Installation> {
  const rows: [string, Installation][] = [];
  for (const [id, value] of Object.entries(records ?? {})) {
    if (!PluginManifestSchema.shape.id.safeParse(id).success) continue;
    const parsed = installation.safeParse(value);
    if (parsed.success) rows.push([id, parsed.data]);
    else {
      const dir = location.safeParse(value);
      if (dir.success) rows.push([id, { version: dir.data.version, installationId: null, grants: [] }]);
    }
  }
  return Object.fromEntries(rows);
}

export interface ExternalInfo {
  manifest: PluginManifest;
  main: string;
  contentDigest: string;
  publisher?: string;
  tags: string[];
  /** 来源目录（folder）或解压后的临时目录（zip）；安装后不再使用。 */
  dir: string;
  cleanup?: () => void;
}
export const reject = (msg: string): never => {
  throw errors.invalidInput(`扩展无效：${msg}`);
};

function walk(dir: string, out: string[] = []): string[] {
  if (!lstatSync(dir).isDirectory()) reject("包路径不是普通目录");
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) reject(`不允许符号链接：${e.name}`);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile()) out.push(p);
    else reject(`不支持的文件：${e.name}`);
  }
  return out;
}

export function packageDigest(dir: string, version: string): string {
  const h = createHash("sha256");
  for (const f of walk(dir).sort()) h.update(path.relative(dir, f)).update("\0").update(readFileSync(f)).update("\0");
  return `${version}:${h.digest("hex")}`;
}
/** 读取并校验清单；zip 先安全解压到临时目录。 */
export function inspectPackage(source: string, conflicts: (id: string) => boolean): ExternalInfo {
  if (!path.isAbsolute(source) || !existsSync(source)) throw errors.invalidInput("来源不存在");
  let dir = source;
  let cleanup: (() => void) | undefined;
  if (statSync(source).isFile()) {
    if (!/\.zip$/i.test(source)) reject("请选择文件夹或 .zip");
    const tmp = mkdtempSync(path.join(tmpdir(), "huhu-ext-"));
    cleanup = () => rmSync(tmp, { recursive: true, force: true });
    try {
      unzipTo(source, tmp);
    } catch (e) {
      cleanup();
      throw e;
    }
    const entries = readdirSync(tmp);
    dir =
      entries.length === 1 &&
      statSync(path.join(tmp, entries[0] as string)).isDirectory() &&
      !existsSync(path.join(tmp, "huhu-plugin.json"))
        ? path.join(tmp, entries[0] as string)
        : tmp;
  }
  try {
    const files = walk(dir);
    if (files.length > MAX_FILES) reject(`文件过多（最多 ${MAX_FILES} 个）`);
    if (files.reduce((n, f) => n + statSync(f).size, 0) > MAX_BYTES) reject("体积过大（最多 8 MB）");
    const manifestFile = path.join(dir, "huhu-plugin.json");
    if (!existsSync(manifestFile)) reject("缺少 huhu-plugin.json");
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(readFileSync(manifestFile, "utf8")) as Record<string, unknown>;
    } catch {
      return reject("huhu-plugin.json 不是合法 JSON");
    }
    const parsed = PluginManifestSchema.safeParse(raw);
    if (!parsed.success) return reject(parsed.error.issues.map((i) => `${i.path.join(".")}：${i.message}`).join("；"));
    const manifest = parsed.data;
    if (manifest.origin !== "external") reject("origin 必须是 external");
    externalCommandDescriptors(manifest, manifest.version);
    if (conflicts(manifest.id)) reject(`id 与内置插件冲突：${manifest.id}`);
    const bad = manifest.permissions.filter(
      (p) => !Object.hasOwn(PERMISSION_TABLE, p) || BUILTIN_ONLY_PERMISSIONS.has(p),
    );
    if (bad.length > 0) reject(`未知权限：${bad.join("、")}`);
    if (new Set(manifest.permissions).size !== manifest.permissions.length) reject("权限声明重复");
    const main = typeof raw["main"] === "string" ? (raw["main"] as string) : "main.mjs";
    const abs = path.resolve(dir, main);
    if (path.isAbsolute(main) || !abs.startsWith(path.resolve(dir) + path.sep) || !/\.(mjs|js)$/.test(main))
      reject("main 必须是包内的 .mjs / .js 文件");
    if (!existsSync(abs) || lstatSync(abs).isSymbolicLink()) reject(`main 文件不存在：${main}`);
    return {
      manifest,
      main,
      contentDigest: packageDigest(dir, manifest.version),
      ...(typeof raw["publisher"] === "string" ? { publisher: raw["publisher"] as string } : {}),
      tags: Array.isArray(raw["tags"])
        ? (raw["tags"] as unknown[]).filter((t): t is string => typeof t === "string")
        : [],
      dir,
      ...(cleanup ? { cleanup } : {}),
    };
  } catch (e) {
    cleanup?.();
    throw e;
  }
}

function unzipTo(zip: string, target: string): void {
  if (statSync(zip).size > MAX_BYTES) reject("zip 体积过大（最多 8 MB）");
  let entries: Record<string, Uint8Array>;
  try {
    // 在解压之前按声明的原始大小累计：文件数 / 总体积超限就不解压（防压缩炸弹）
    let files = 0;
    let declared = 0;
    entries = unzipSync(readFileSync(zip), {
      filter: (f) => {
        files += 1;
        declared += f.originalSize;
        if (files > MAX_FILES) reject(`文件过多（最多 ${MAX_FILES} 个）`);
        if (f.originalSize > MAX_BYTES || declared > MAX_BYTES) reject("体积过大（最多 8 MB）");
        return true;
      },
    });
  } catch (e) {
    if (e instanceof Error && e.name === "HuhuError") throw e;
    return reject("不是有效的 zip 文件");
  }
  let total = 0;
  const names = Object.keys(entries);
  if (names.length > MAX_FILES) reject(`文件过多（最多 ${MAX_FILES} 个）`);
  for (const name of names) {
    const norm = path.posix.normalize(name.replace(/\\/g, "/"));
    if (norm.startsWith("../") || norm === ".." || path.posix.isAbsolute(norm) || /^[A-Za-z]:/.test(norm))
      reject(`不安全的路径：${name}`);
    if (name.endsWith("/")) continue;
    const bytes = entries[name] as Uint8Array;
    total += bytes.byteLength;
    if (total > MAX_BYTES) reject("体积过大（最多 8 MB）");
    const out = path.join(target, norm);
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, bytes);
  }
}

/** 随应用提供的示例扩展（发现页）。 */
export function discoverExamples(
  root: string | undefined,
  inspect: (source: string) => ExternalInfo,
  plugins: PluginManager,
): {
  id: string;
  manifest: PluginManifest;
  publisher: string;
  tags: string[];
  installed: boolean;
  source: string;
}[] {
  if (!root || !existsSync(root)) return [];
  const out = [];
  for (const name of readdirSync(root).sort()) {
    const dir = path.join(root, name);
    try {
      if (!statSync(dir).isDirectory()) continue;
      const info = inspect(dir);
      out.push({
        id: info.manifest.id,
        manifest: info.manifest,
        publisher: info.publisher ?? "HUHU 示例",
        tags: info.tags,
        installed: plugins.status(info.manifest.id) !== undefined,
        source: dir,
      });
    } catch {
      // 损坏的示例不显示
    }
  }
  return out;
}
