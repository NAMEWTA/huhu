import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { digest, discoverSkillIndex, SKILL_INDEX, sourceSkillsDirectory } from "@huhu/vault/bundled-skills";

const [mode = "cli", packaged] = process.argv.slice(2);
if (mode !== "cli" && mode !== "desktop" && !(mode === "verify" && packaged))
  throw new Error("需要 cli、desktop 或 verify <发行资源目录>");
const target =
  mode === "verify"
    ? path.resolve(packaged!)
    : path.resolve(import.meta.dirname, mode === "desktop" ? "../../desktop/dist/skills" : "../dist/skills");
const source = sourceSkillsDirectory();
const index = discoverSkillIndex(source);
const assets = new Map<string, Buffer>();
for (const skill of index) {
  for (const file of skill.files) {
    const rel = path.posix.join(skill.name, file.path);
    const bytes = readFileSync(path.join(mode === "verify" ? target : source, rel));
    if (digest(bytes) !== file.sha256) throw new Error(`发行技能资源与源码不一致 ${rel}`);
    assets.set(rel, bytes);
  }
}
const json = Buffer.from(`${JSON.stringify(index, null, 2)}\n`);
assets.set(SKILL_INDEX, json);

// Walk only the build's output directory. Two concurrent workspace CLI builds can publish the same files.
function prune(directory: string, prefix = ""): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const rel = path.posix.join(prefix, entry.name);
    const dest = path.join(directory, entry.name);
    if (entry.isFile() && assets.has(rel)) continue;
    if (entry.isDirectory() && [...assets.keys()].some((file) => file.startsWith(rel + "/"))) {
      prune(dest, rel);
      continue;
    }
    if (mode === "verify") throw new Error(`发行目录含清单外的资源 ${rel}`);
    rmSync(dest, { recursive: true, force: true });
  }
}

if (mode === "verify") {
  prune(target);
  if (!readFileSync(path.join(target, SKILL_INDEX)).equals(json)) throw new Error(`发行技能清单与源码不一致 ${target}`);
} else {
  mkdirSync(target, { recursive: true });
  prune(target);
  const staging = mkdtempSync(path.join(path.dirname(target), ".bundle-skills-"));
  try {
    const next = path.join(staging, "file");
    for (const [rel, bytes] of assets) {
      const dest = path.join(target, rel);
      mkdirSync(path.dirname(dest), { recursive: true });
      writeFileSync(next, bytes);
      renameSync(next, dest);
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
