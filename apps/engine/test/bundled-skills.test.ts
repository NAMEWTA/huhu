import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { Vault, OperationLog } from "@huhu/vault";
import { discoverSkillIndex } from "@huhu/vault/bundled-skills";
import { expect, test, vi } from "vitest";
import { syncBundledSkills } from "../src/bundled-skills.js";

test("逐字节修复技能，保留用户文件并上报发行清单不符", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "engine-skills-"));
  const source = path.join(root, "bundled");
  const skill = path.join(source, "demo/SKILL.md");
  const content = "---\nname: demo\ndescription: example\n---\n# Demo\n";
  const target = path.join(root, ".agents/skills/demo");
  const dest = path.join(target, "SKILL.md");
  const v = await Vault.open(root, { create: true });
  try {
    mkdirSync(path.dirname(skill), { recursive: true });
    writeFileSync(skill, content);
    writeFileSync(path.join(source, "catalog.json"), JSON.stringify(discoverSkillIndex(source)));
    vi.stubEnv("HUHU_BUNDLED_SKILLS_DIR", source);
    const operations = new OperationLog(v.files, path.join(v.stateDir, "operations"));
    const sync = () => syncBundledSkills(v.files, operations);
    expect(await sync()).toEqual([]);
    writeFileSync(path.join(target, "personal"), "keep");
    writeFileSync(dest, content.replace("Demo", "demo"));
    expect(await sync()).toEqual([]);
    expect(readFileSync(dest, "utf8")).toBe(content);
    expect(readFileSync(path.join(target, "personal"), "utf8")).toBe("keep");
    writeFileSync(skill, content.replace("Demo", "demo"));
    expect(await sync()).toEqual([expect.stringContaining("内容摘要")]);
    expect(readFileSync(dest, "utf8")).toBe(content);
  } finally {
    vi.unstubAllEnvs();
    await v.close();
    rmSync(root, { recursive: true, force: true });
  }
});
