import { existsSync, lstatSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { OperationLog, Vault } from "../src/index.js";

test("显式无覆盖移动在双步事务每次授权时仅一个实际目录项，末步失败完整回滚", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-exclusive-create-"));
  const vault = await Vault.open(root, { create: true });
  const log = new OperationLog(vault.files, path.join(vault.stateDir, "operations"));
  const body = "fixture-body.txt";
  const pointer = ".huhu/local/fixture-proof.json";
  const steps = [body, pointer].map((relative) => ({
    action: "write" as const,
    path: relative,
    bytes: Buffer.from("synthetic"),
    expectedVersion: null,
  }));
  try {
    const observed: number[] = [];
    await expect(
      log.run("exclusive-rollback", "fixture-two-step", steps, {
        exclusiveCreateMove: true,
        beforePublish: (index) => {
          if (index === 1) observed.push(lstatSync(path.join(root, body)).nlink);
        },
        beforeFinalize: () => {
          observed.push(lstatSync(path.join(root, body)).nlink, lstatSync(path.join(root, pointer)).nlink);
          throw new Error("fixture final authorization lost");
        },
      }),
    ).rejects.toMatchObject({ code: "WRITE_PARTIAL", details: { state: "rolled_back" } });
    expect(observed).toEqual([1, 1, 1]);
    expect(log.load("exclusive-rollback")?.state).toBe("rolled_back");
    expect(existsSync(path.join(root, body))).toBe(false);
    expect(existsSync(path.join(root, pointer))).toBe(false);
    expect(log.recover()).toEqual([]);
    const accepted = await log.run("exclusive-success", "fixture-two-step", steps, {
      exclusiveCreateMove: true,
      retainCommitProof: true,
      beforeFinalize: () => {
        expect(lstatSync(path.join(root, body)).nlink).toBe(1);
        expect(lstatSync(path.join(root, pointer)).nlink).toBe(1);
      },
    });
    expect(accepted.state).toBe("committed");
    expect(log.ownsCommittedWrite(accepted.opId, accepted.kind, body)).toBe(true);
    expect(log.ownsCommittedWrite(accepted.opId, accepted.kind, pointer)).toBe(true);
    writeFileSync(path.join(root, body), "ordinary external modification");
    expect(log.ownsCommittedWrite(accepted.opId, accepted.kind, body)).toBe(true);
    await expect(
      log.run("exclusive-conflict", "fixture-two-step", steps, { exclusiveCreateMove: true }),
    ).rejects.toThrow();
    expect(vault.files.read(body)?.bytes.toString("utf8")).toBe("ordinary external modification");
    renameSync(path.join(root, body), path.join(root, "original.txt"));
    writeFileSync(path.join(root, body), "ordinary external modification", { flag: "wx" });
    expect(log.ownsCommittedWrite(accepted.opId, accepted.kind, body)).toBe(false);
    expect(log.ownsCommittedWrite(accepted.opId, accepted.kind, pointer)).toBe(true);
  } finally {
    await vault.close();
    rmSync(root, { recursive: true, force: true });
  }
});
