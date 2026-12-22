import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, vi } from "vitest";
import { readSkillBundle, sourceSkillsDirectory } from "../src/bundled-skills.js";

vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, readFileSync: vi.fn(fs.readFileSync) };
});

test("开发态发现和读取共用同一次读出的字节，重开时重新读取每个清单文件", () => {
  vi.stubEnv("HUHU_BUNDLED_SKILLS_DIR", undefined);
  try {
    const root = sourceSkillsDirectory();
    for (let round = 0; round < 2; round++) {
      const read = vi.mocked(readFileSync);
      read.mockClear();
      const files = readSkillBundle().flatMap((skill) => skill.files);
      expect(files.length).toBeGreaterThan(0);
      const counts = new Map<string, number>();
      for (const [file] of read.mock.calls) {
        const name = String(file);
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      for (const file of files) {
        expect(file.error).toBeUndefined();
        expect(counts.get(path.join(root, file.path.slice(".agents/skills/".length)))).toBe(1);
      }
    }
  } finally {
    vi.unstubAllEnvs();
  }
});
