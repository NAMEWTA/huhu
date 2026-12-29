import { randomUUID } from "node:crypto";
import { type OperationLog, type OpStep, type VaultFiles } from "@huhu/vault";
import { checkSkillPath, readSkillBundle } from "@huhu/vault/bundled-skills";

const installKind = "install-bundled-skill";
const installPrefix = "skills-";

export async function syncBundledSkills(
  files: VaultFiles,
  operations: OperationLog,
  signal?: AbortSignal,
): Promise<string[]> {
  const problems: string[] = [];
  if (files.readOnly) return problems;
  signal?.throwIfAborted();
  try {
    // Recovery can leave an interrupted installation for manual review. A fresh
    // repair must not adopt its disputed bytes as the expected version.
    const pending = operations
      .list(installPrefix)
      .filter((op) => op.kind === installKind && (op.state === "needs_attention" || op.state === "prepared"));
    for (const skill of readSkillBundle()) {
      signal?.throwIfAborted();
      try {
        const steps: OpStep[] = [];
        for (const entry of skill.files) {
          if (!entry.bytes) throw new Error(entry.error);
          checkSkillPath(files.root, entry.path);
          const current = files.read(entry.path);
          if (current?.bytes.equals(entry.bytes)) continue;
          steps.push({
            action: "write",
            path: entry.path,
            bytes: entry.bytes,
            expectedVersion: current?.version ?? null,
          });
        }
        if (pending.some((op) => op.steps.some((step) => step.path.startsWith(skill.directory + "/")))) {
          problems.push(skill.name + " · 上次安装仍待恢复，请先核对恢复详情");
          continue;
        }
        const check = (index: number) => {
          signal?.throwIfAborted();
          checkSkillPath(files.root, steps[index]!.path);
        };
        if (steps.length)
          await operations.run(installPrefix + randomUUID(), installKind, steps, {
            ...(process.platform === "win32" &&
              steps.length > 1 &&
              !files.exists(skill.directory) && { newTree: skill.directory, beforeReserve: check }),
            beforeCommit: () => {
              signal?.throwIfAborted();
              steps.forEach((step) => checkSkillPath(files.root, step.path));
            },
            beforePublish: check,
          });
      } catch (error) {
        problems.push(`${skill.name} · ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  } catch (error) {
    signal?.throwIfAborted();
    problems.push(error instanceof Error ? error.message : String(error));
  }
  signal?.throwIfAborted();
  return problems;
}
