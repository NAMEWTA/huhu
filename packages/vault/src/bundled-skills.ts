import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { normalizeRelPath, protectedKindOf } from "./paths.js";
import { parseFrontmatter } from "./semantic/frontmatter.js";
import { z } from "zod";

const SKILLS_ROOT = ".agents/skills";
export const SKILL_INDEX = "catalog.json";
export const digest = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");

const skillName = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
/** A supplemental reservation check for new workbench personal skill names. */
export const isBundledSkillName = (value: string): boolean => skillName.safeParse(value).success;
const indexSchema = z
  .array(
    z.object({
      name: skillName,
      title: z.string().min(1),
      description: z.string().min(1),
      files: z.array(z.object({ path: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/) })).min(1),
    }),
  )
  .min(1);
type SkillIndex = z.infer<typeof indexSchema>;
type BundledFile = { path: string; bytes: Buffer; error?: never } | { path: string; bytes?: never; error: string };
interface BundledSkill {
  name: string;
  directory: string;
  files: BundledFile[];
}

export function checkSkillPath(root: string, relative: string): void {
  let current = root;
  const parts = relative.split("/");
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    const entry = lstatSync(current, { throwIfNoEntry: false });
    if (!entry) break;
    if (index === parts.length - 1 ? !entry.isFile() : !entry.isDirectory())
      throw new Error(`技能路径不是普通目录或文件 ${relative}`);
  }
}

export function sourceSkillsDirectory(): string {
  const entry = createRequire(import.meta.url).resolve("@huhu/vault/bundled-skills");
  return path.resolve(path.dirname(entry), "../../../skills");
}

function validateIndex(input: unknown): SkillIndex {
  const index = indexSchema.parse(input);
  const names = new Set<string>();
  for (const skill of index) {
    normalizeRelPath(skill.name);
    if (names.has(skill.name)) throw new Error(`重复的技能名 ${skill.name}`);
    names.add(skill.name);
    const paths = new Set<string>();
    for (const file of skill.files) {
      const key = file.path.normalize("NFC").toLowerCase();
      if (normalizeRelPath(file.path) !== file.path || protectedKindOf(file.path) || paths.has(key))
        throw new Error(`技能资源路径无效或重复 ${skill.name}/${file.path}`);
      paths.add(key);
    }
    if (!skill.files.some((file) => file.path === "SKILL.md")) throw new Error(`缺少 ${skill.name}/SKILL.md`);
  }
  return index;
}

function sourceFiles(directory: string, prefix = ""): string[] {
  return readdirSync(path.join(directory, prefix), { withFileTypes: true }).flatMap((entry) => {
    const rel = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) return sourceFiles(directory, rel);
    if (!entry.isFile()) throw new Error(`技能资源必须是普通文件 ${path.join(directory, rel)}`);
    return [rel];
  });
}

function checkLinks(name: string, rel: string, markdown: string, paths: Set<string>): void {
  const prose = markdown.replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, "").replace(/`[^`\n]+`/g, "");
  for (const match of prose.matchAll(/\]\(\s*(?:<([^>]+)>|([^\s)]+))/g)) {
    const href = (match[1] ?? match[2])!.split(/[?#]/)[0];
    if (!href || /^[a-z][a-z\d+.-]*:/i.test(href)) continue;
    const target = path.posix.join(path.posix.dirname(rel), decodeURIComponent(href));
    if (href.startsWith("/") || !paths.has(target)) throw new Error(`${name}/${rel} 的包内链接无效 ${href}`);
  }
}

/** 只有发布资源和开发检出可作为来源。安装目标 Vault 不参与发现。 */
export function discoverSkillIndex(root: string, sourceBytes?: Map<string, Buffer>): SkillIndex {
  const skills: SkillIndex = [];
  for (const entry of readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, "en"))) {
    const directory = path.join(root, entry.name);
    if (!entry.isDirectory() || !lstatSync(path.join(directory, "SKILL.md"), { throwIfNoEntry: false })) continue;
    const paths = sourceFiles(directory).sort();
    const source = readFileSync(path.join(directory, "SKILL.md"));
    const { data, doc, errors } = parseFrontmatter(source.toString("utf8"));
    if (errors.length || data.name !== entry.name || typeof data.description !== "string")
      throw new Error(`${entry.name}/SKILL.md 的 name 或 description 无效`);
    const targets = new Set(paths);
    for (const rel of paths) {
      for (let parent = path.posix.dirname(rel); parent !== "."; parent = path.posix.dirname(parent))
        targets.add(parent);
    }
    const files = ["SKILL.md", ...paths.filter((p) => p !== "SKILL.md")].map((rel) => {
      const bytes = rel === "SKILL.md" ? source : readFileSync(path.join(directory, rel));
      sourceBytes?.set(entry.name + "/" + rel, bytes);
      if (rel.endsWith(".md")) checkLinks(entry.name, rel, bytes.toString("utf8"), targets);
      return { path: rel, sha256: digest(bytes) };
    });
    skills.push({
      name: entry.name,
      title: /^#\s+(.+)$/m.exec(doc.body)?.[1]?.trim() || entry.name,
      description: data.description,
      files,
    });
  }
  return validateIndex(skills);
}

export function readSkillBundle(directory = process.env["HUHU_BUNDLED_SKILLS_DIR"]): BundledSkill[] {
  const root = directory ?? sourceSkillsDirectory();
  // Only reuse bytes hashed during this discovery, never a previous open.
  const source = new Map<string, Buffer>();
  const index =
    directory === undefined
      ? discoverSkillIndex(root, source)
      : validateIndex(JSON.parse(readFileSync(path.join(root, SKILL_INDEX), "utf8")));
  return index.map((skill) => {
    const directory = `${SKILLS_ROOT}/${skill.name}`;
    const files = skill.files.map((entry): BundledFile => {
      const rel = `${directory}/${entry.path}`;
      try {
        checkSkillPath(root, `${skill.name}/${entry.path}`);
        const discovered = source.get(skill.name + "/" + entry.path);
        if (discovered) return { path: rel, bytes: discovered };
        const bytes = readFileSync(path.join(root, skill.name, entry.path));
        if (digest(bytes) !== entry.sha256) throw new Error("内容摘要与发行清单不一致");
        return { path: rel, bytes };
      } catch (error) {
        return { path: rel, error: `${rel} · ${error instanceof Error ? error.message : String(error)}` };
      }
    });
    return { name: skill.name, directory, files };
  });
}

export function guideManual(bundle: BundledSkill[]): string {
  const guide = bundle.find((skill) => skill.name === "huhu-guide");
  if (!guide) throw new Error("发行资源中缺少 Huhu 操作指南 huhu-guide");
  return guide.files
    .filter(
      (file) =>
        file.path === `${guide.directory}/SKILL.md` ||
        (file.path.startsWith(`${guide.directory}/references/`) && file.path.endsWith(".md")),
    )
    .map((file) => {
      if (!file.bytes) throw new Error(file.error);
      return `# ${file.path}\n\n${file.bytes.toString("utf8")}`;
    })
    .join("\n\n---\n\n");
}
