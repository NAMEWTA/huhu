import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { directoryIdentity, OperationLog, Vault, type OpStep } from "../src/index.js";

async function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-owned-skill-directory-"));
  const vault = await Vault.open(root, { create: true });
  const stage = ".huhu/local/fresh-fixture";
  const target = ".agents/skills/自建";
  const pointer = ".huhu/local/fixture-source.json";
  mkdirSync(path.join(root, ".huhu/local"), { recursive: true });
  mkdirSync(path.join(root, ".agents/skills"), { recursive: true });
  mkdirSync(path.join(root, stage));
  const log = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
  const steps: OpStep[] = [
    { action: "write", path: stage + "/SKILL.md", bytes: Buffer.from("fixture"), expectedVersion: null },
    {
      action: "rename",
      from: stage,
      path: target,
      ownedFreshDirectory: {
        directoryIdentity: directoryIdentity(path.join(root, stage)),
        sourceParentIdentity: directoryIdentity(path.join(root, ".huhu/local")),
        targetParentIdentity: directoryIdentity(path.join(root, ".agents/skills")),
      },
    },
    { action: "write", path: pointer, bytes: Buffer.from("source receipt"), expectedVersion: null },
  ];
  const close = async () => {
    try {
      await vault.close();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  return { root, vault, log, stage, target, pointer, steps, close };
}

test("复制已完成技能安装的资料库，已清理的名字不在新目录重新核销", async () => {
  const f = await fixture();
  const copy = mkdtempSync(path.join(tmpdir(), "huhu-settled-copy-"));
  try {
    const receipt = await f.log.run("settled-copy", "fixture-owned-skill", f.steps, {
      retainCommitProof: true,
      exclusiveCreateMove: true,
      beforeOwnedDirectoryPublish: () => {
        expect(existsSync(path.join(f.root, f.stage, "SKILL.md"))).toBe(true);
      },
    });
    expect(receipt.state).toBe("committed");
    expect(receipt.diagnostics).toBeUndefined();
    await f.vault.close();
    cpSync(f.root, copy, { recursive: true });
    const vault = await Vault.open(copy);
    try {
      const log = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
      const file = path.join(copy, f.target, "SKILL.md");
      const claimed = path.join(path.dirname(file), path.basename(receipt.steps[0]!.creationStage!));
      writeFileSync(claimed, "other owner", { flag: "wx" });
      expect(log.recover()).toEqual([]);
      const saved = log.load(receipt.opId);
      expect(saved).toMatchObject({ state: "committed", retainCommitProof: true, stagingCleared: true });
      expect(log.purgeRetained(new Set([f.pointer]))).toBe(0);
      expect(log.load(receipt.opId)).toEqual(saved);
      expect(saved?.diagnostics).toBeUndefined();
      expect(readFileSync(claimed, "utf8")).toBe("other owner");
      expect(readFileSync(file, "utf8")).toBe("fixture");
    } finally {
      await vault.close();
    }
  } finally {
    await f.close();
    rmSync(copy, { recursive: true, force: true });
  }
});

test("全新个人技能目录以真正无覆盖目录移动提交，提交后普通新增文件不被认作该来源", async () => {
  const f = await fixture();
  const { root, log, stage, target, pointer, steps } = f;
  try {
    let reached = false;
    const result = await log.run("fresh-success", "fixture-owned-skill", steps, {
      retainCommitProof: true,
      exclusiveCreateMove: true,
      beforeOwnedDirectoryPublish: () => {
        reached = true;
      },
    });
    expect(reached).toBe(true);
    expect(result.state).toBe("committed");
    expect(result.diagnostics).toBeUndefined();
    expect(log.load(result.opId)?.diagnostics).toBeUndefined();
    expect(existsSync(path.join(root, stage))).toBe(false);
    expect(readFileSync(path.join(root, target, "SKILL.md"), "utf8")).toBe("fixture");
    expect(
      log.ownsCommittedFreshDirectory(result.opId, result.kind, stage, target, {
        currentDirectory: true,
        originalChild: true,
      }),
    ).toBe(true);
    expect(log.ownsCommittedWrite(result.opId, result.kind, pointer)).toBe(true);
    writeFileSync(path.join(root, target, "user-added.md"), "ordinary new user file");
    expect(
      log.ownsCommittedFreshDirectory(result.opId, result.kind, stage, target, {
        currentDirectory: true,
        originalChild: true,
      }),
    ).toBe(true);
    expect(log.ownsCommittedWrite(result.opId, result.kind, target + "/user-added.md")).toBe(false);
    writeFileSync(path.join(root, target, "SKILL.md"), "ordinary current edit");
    expect(
      log.ownsCommittedFreshDirectory(result.opId, result.kind, stage, target, {
        currentDirectory: true,
        originalChild: true,
      }),
    ).toBe(true);
    renameSync(path.join(root, target, "SKILL.md"), path.join(root, target, "old.md"));
    writeFileSync(path.join(root, target, "SKILL.md"), "ordinary current edit");
    expect(
      log.ownsCommittedFreshDirectory(result.opId, result.kind, stage, target, {
        currentDirectory: true,
        originalChild: true,
      }),
    ).toBe(false);
    expect(readFileSync(path.join(root, target, "user-added.md"), "utf8")).toBe("ordinary new user file");
  } finally {
    await f.close();
  }
});

test("实际目录发布后用户普通添文件，撤销只可标待处理，不移动删除原目录或新增内容", async () => {
  const f = await fixture();
  const { root, log, stage, target, pointer, steps } = f;
  try {
    let afterMove = false;
    await expect(
      log.run("fresh-interrupted", "fixture-owned-skill", steps, {
        retainCommitProof: true,
        exclusiveCreateMove: true,
        beforeOwnedDirectoryPublish: () => undefined,
        afterPublish: (i) => {
          if (i === 1) {
            afterMove = true;
            writeFileSync(path.join(root, target, "user-added.md"), "keep ordinary addition");
          }
        },
        beforeFinalize: () => {
          throw new Error("fixture final authorization lost");
        },
      }),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "needs_attention" } });
    expect(afterMove).toBe(true);
    expect(log.load("fresh-interrupted")?.state).toBe("needs_attention");
    expect(readFileSync(path.join(root, target, "user-added.md"), "utf8")).toBe("keep ordinary addition");
    expect(readFileSync(path.join(root, target, "SKILL.md"), "utf8")).toBe("fixture");
    expect(existsSync(path.join(root, pointer))).toBe(false);
    expect(existsSync(path.join(root, stage))).toBe(false);
    expect(log.recover()).toEqual([]);
    expect(readFileSync(path.join(root, target, "user-added.md"), "utf8")).toBe("keep ordinary addition");
    expect(
      log.ownsCommittedFreshDirectory("fresh-interrupted", "fixture-owned-skill", stage, target, {
        currentDirectory: true,
        originalChild: true,
      }),
    ).toBe(false);
  } finally {
    await f.close();
  }
});

test("无普通外部变更时最后拒绝可完整撤销；同名已有目录永不覆盖", async () => {
  const f = await fixture();
  const { root, log, stage, target, pointer, steps } = f;
  try {
    let finalize = false;
    await expect(
      log.run("fresh-denied", "fixture-owned-skill", steps, {
        retainCommitProof: true,
        exclusiveCreateMove: true,
        beforeOwnedDirectoryPublish: () => undefined,
        beforeFinalize: () => {
          finalize = true;
          throw new Error("ordinary final authorization refused");
        },
      }),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "rolled_back" } });
    expect(finalize).toBe(true);
    expect(log.load("fresh-denied")?.state).toBe("rolled_back");
    expect(existsSync(path.join(root, target))).toBe(false);
    expect(existsSync(path.join(root, pointer))).toBe(false);
    expect(existsSync(path.join(root, stage))).toBe(false);
  } finally {
    await f.close();
  }
  const second = await fixture();
  try {
    mkdirSync(path.join(second.root, second.target));
    writeFileSync(path.join(second.root, second.target, "SKILL.md"), "existing ordinary file");
    await expect(
      second.log.run("fresh-conflict", "fixture-owned-skill", second.steps, {
        retainCommitProof: true,
        exclusiveCreateMove: true,
        beforeOwnedDirectoryPublish: () => undefined,
      }),
    ).rejects.toThrow();
    expect(readFileSync(path.join(second.root, second.target, "SKILL.md"), "utf8")).toBe("existing ordinary file");
    expect(existsSync(path.join(second.root, second.pointer))).toBe(false);
  } finally {
    await second.close();
  }
});
