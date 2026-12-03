import { randomUUID } from "node:crypto";
import { type OperationLog, type OpStep, type VaultFiles } from "@huhu/vault";
import { checkSkillPath, readSkillBundle } from "@huhu/vault/bundled-skills";

export async function syncBundledSkills(files: VaultFiles, operations: OperationLog): Promise<string[]> {
  const problems: string[] = [];
  if (files.readOnly) return problems;
  try {
    for (const skill of readSkillBundle()) {
      try {
        const steps: OpStep[] = [];
        for (const entry of skill.files) {
          if (!entry.bytes) throw new Error(entry.error);
          checkSkillPath(files.root, entry.path);
          const current = files.read(entry.path);
          if (current?.bytes.equals(entry.bytes)) continue;
          steps.push({ action: "write", path: entry.path, bytes: entry.bytes, expectedVersion: current?.version ?? null });
        }
        if (steps.length)
          await operations.run(`skills-${randomUUID()}`, "install-bundled-skill", steps, {
            beforeCommit: () => steps.forEach((step) => checkSkillPath(files.root, step.path)),
            beforePublish: (index) => checkSkillPath(files.root, steps[index]!.path),
          });
      } catch (error) {
        problems.push(`${skill.name} · ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  return problems;
}
