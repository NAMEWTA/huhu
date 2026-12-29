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

test("重开和桌面重连均保留待恢复的技能原件，其他技能仍安装", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "engine-skill-recovery-"));
  const source = path.join(root, "bundled");
  const managed = ".agents/skills/demo/SKILL.md";
  const external = "安装中途写入的独立内容";
  const opId = "skills-interrupted";
  const kind = "install-bundled-skill";
  let vault = await Vault.open(root, { create: true });
  try {
    for (const name of ["demo", "demo-extra"]) {
      mkdirSync(path.join(source, name), { recursive: true });
      writeFileSync(path.join(source, name, "SKILL.md"), `---\nname: ${name}\ndescription: example\n---\n# Demo\n`);
    }
    writeFileSync(path.join(source, "catalog.json"), JSON.stringify(discoverSkillIndex(source)));
    vi.stubEnv("HUHU_BUNDLED_SKILLS_DIR", source);
    const install = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
    await expect(
      install.run(
        opId,
        kind,
        [{ action: "write", path: managed, bytes: Buffer.from("first"), expectedVersion: null }],
        {
          afterStep() {
            writeFileSync(path.join(root, managed), external);
            throw new Error("中断安装");
          },
        },
      ),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "needs_attention" } });
    await vault.close();
    vault = await Vault.open(root);
    const operations = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
    operations.recover();
    const pending = operations.load(opId);
    expect(pending?.state).toBe("needs_attention");
    for (let round = 0; round < 2; round++) {
      const problems = await syncBundledSkills(vault.files, operations);
      expect(readFileSync(path.join(root, managed), "utf8")).toBe(external);
      expect(operations.load(opId)).toEqual(pending);
      expect(problems).toEqual([expect.stringMatching(/demo .*恢复/u)]);
      expect(readFileSync(path.join(root, ".agents/skills/demo-extra/SKILL.md"), "utf8")).toContain("name: demo-extra");
    }
  } finally {
    vi.unstubAllEnvs();
    await vault.close();
    rmSync(root, { recursive: true, force: true });
  }
});
