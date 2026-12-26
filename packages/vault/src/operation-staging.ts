import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmdirSync, rmSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { CREATION_STAGE_PREFIX, normalizeRelPath } from "./paths.js";
import { directoryIdentity, publicationIdentity, VaultFiles, versionOf } from "./write.js";
import {
  type StepRecord,
  type OpRecord,
  atOrBelow,
  entryIdentity,
  type Diagnostic,
  present,
  requireEvidence,
  created,
  matchesNewIdentity,
  matchesEntry,
  Journal,
} from "./operation-journal.js";

export class OperationStaging {
  constructor(private readonly files: VaultFiles) {}
  private stagePath(op: OpRecord, index: number, relative: string): string {
    if (op.state !== "committed") {
      // Undoing an earlier directory move also relocates the later
      // step's retained original, discarded entry and creation stage.
      for (let i = index - 1; i >= 0; i--) {
        const step = op.steps[i]!;
        if (step.undone && step.from && atOrBelow(relative, step.path))
          relative = step.from + relative.slice(step.path.length);
      }
      return relative;
    }
    for (const step of op.steps.slice(index + 1)) {
      if (step.action === "rename" && step.from && atOrBelow(relative, step.from)) {
        relative = step.path + relative.slice(step.from.length);
      }
    }
    return relative;
  }

  entryPath(rel: string): string {
    if (normalizeRelPath(rel) !== rel) throw errors.pathOutsideVault(rel);
    const parent = path.posix.dirname(rel);
    return path.join(parent === "." ? realpathSync(this.files.root) : this.files.abs(parent), path.posix.basename(rel));
  }

  /** 大小写不敏感的文件系统支持查找原路径别名；回滚需核对实际拼写。 */
  hasExactName(rel: string): boolean {
    const absolute = this.entryPath(rel);
    const parent = path.dirname(absolute);
    return (
      existsSync(parent) &&
      readdirSync(parent).some((name) => name.normalize("NFC") === path.basename(absolute).normalize("NFC"))
    );
  }

  verifyNewIdentity(step: StepRecord, file: string, peer?: string) {
    const info = lstatSync(file, { bigint: true });
    requireEvidence(step.creationStageIdentity, "有暂存条目但未登记句柄身份");
    requireEvidence(info.isFile() && matchesNewIdentity(step, publicationIdentity(info)), "暂存文件类型或身份不符");
    requireEvidence(
      info.nlink === 1n ||
        (info.nlink === 2n && peer && peer !== file && entryIdentity(peer) === step.creationStageIdentity),
      "暂存文件存在意外硬链接",
    );
    return info;
  }

  verifyNew(step: StepRecord, file: string, peer?: string, allowEmpty = false) {
    const info = this.verifyNewIdentity(step, file, peer);
    requireEvidence(
      (allowEmpty && info.size === 0n) || versionOf(readFileSync(file)) === step.afterVersion,
      "暂存内容不符",
    );
  }

  clean(j: Journal, only?: ReadonlySet<string>) {
    const op = j.record;
    if (op.state === "committed" && op.stagingCleared && !op.diagnostics) return { complete: true, cleared: 0 };
    const { problems: diagnostics, cleared } = this.inspect(j.record, j, only);
    if (diagnostics.length) {
      console.error("[huhu] operation cleanup deferred", j.record.opId, diagnostics);
      if (JSON.stringify(diagnostics) !== JSON.stringify(j.record.diagnostics))
        j.save((next) => {
          next.diagnostics = diagnostics;
        });
      return { complete: false, cleared };
    }
    // 已提交并不代表清理成功。只在逐项核实后登记，复制资料库后也不再认领同名文件。
    const settled = op.state === "committed" && op.steps.some((s) => s.creationStage || s.renameStage || s.retained);
    if (!only && (settled || op.diagnostics))
      j.save((next) => {
        if (settled) next.stagingCleared = true;
        delete next.diagnostics;
      });
    return { complete: true, cleared };
  }

  // A dry run examines *all* registered names, including prepared steps.
  // Only a settled record may supply a journal for destructive cleanup.
  inspect(op: OpRecord, j?: Journal, only?: ReadonlySet<string>, refuseExisting = false) {
    let cleared = 0;
    const problems: Diagnostic[] = [];
    for (const [i, s] of op.steps.entries()) {
      if (only && !only.has(s.path) && !(s.from && only.has(s.from))) continue;
      let relative = s.path;
      const at = (name: string) => this.stagePath(op, i, name);
      const locate = (name: string, parentIdentity: string | undefined) => {
        relative = at(name);
        const file = this.entryPath(relative);
        // A planned name may precede its parent registration. Once registered,
        // only that same directory can prove the entry is absent.
        if (parentIdentity !== undefined) {
          requireEvidence(directoryIdentity(path.dirname(file)) === parentIdentity, "暂存父目录身份不符");
        } else {
          requireEvidence(
            s.phase === "prepared" && !s.creationStageIdentity && !s.renameStageDirectoryIdentity && !present(file),
            "暂存父目录身份未登记",
          );
          return;
        }
        if (!present(file)) return;
        requireEvidence(!refuseExisting, "仍有待清理条目");
        requireEvidence(this.hasExactName(relative), "暂存条目拼写不符");
        return file;
      };
      const remove = (file: string, dir = false) => {
        if (!j) return;
        j.check();
        if (dir) rmdirSync(file);
        else rmSync(file);
        j.check();
      };
      try {
        if (s.creationStage) {
          const stage = s.creationStage;
          for (const name of created(s) ? [stage, stage + "-rollback"] : [stage]) {
            const file = locate(name, s.stageParentIdentity);
            if (!file) continue;
            requireEvidence(path.basename(stage).startsWith(CREATION_STAGE_PREFIX), "暂存文件名称不符");
            let peer: string | undefined;
            if (created(s)) {
              const later = op.steps
                .slice(i + 1)
                .findIndex((other) => other.retained?.originalIdentity === s.creationStageIdentity);
              const retained = later < 0 ? undefined : op.steps[i + later + 1]!.retained;
              const link = op.state !== "committed" ? stage + "-rollback" : s.path;
              peer = this.entryPath(
                name !== stage
                  ? at(stage)
                  : retained && op.state === "committed"
                    ? this.stagePath(op, i + later + 1, retained.dir + "/original")
                    : at(link),
              );
            }
            requireEvidence(entryIdentity(file) === s.creationStageIdentity, "暂存条目缺少匹配的句柄身份");
            this.verifyNew(s, file, peer, name === stage && s.phase === "prepared");
            remove(file);
          }
        }
        if (s.renameStage) {
          const directory = locate(path.posix.dirname(s.renameStage), s.renameParentIdentity);
          if (directory) {
            requireEvidence(directoryIdentity(directory) === s.renameStageDirectoryIdentity, "中转目录身份不符");
            requireEvidence(readdirSync(directory).length === 0, "中转目录非空");
            remove(directory, true);
          }
        }
        if (s.retained) {
          const r = s.retained;
          const directory = locate(r.dir, r.parentIdentity);
          if (!directory) continue;
          const verifyDir = () =>
            requireEvidence(
              path.basename(directory).startsWith(CREATION_STAGE_PREFIX) &&
                directoryIdentity(path.dirname(directory)) === r.parentIdentity &&
                directoryIdentity(directory) === r.dirIdentity,
              "保留目录身份不符",
            );
          verifyDir();
          for (const name of readdirSync(directory)) {
            relative = at(r.dir + "/" + name);
            const file = path.join(directory, name);
            verifyDir();
            if (name === "original") {
              requireEvidence(
                op.state === "committed" &&
                  matchesEntry(file, r.originalIdentity, s.beforeVersion) &&
                  lstatSync(file).nlink === 1,
                "原件身份、链接数或版本不符",
              );
            } else {
              requireEvidence(name === "discarded" && s.action === "write", "保留目录出现意外条目");
              this.verifyNew(s, file);
            }
            remove(file);
          }
          relative = at(r.dir);
          verifyDir();
          if (j) requireEvidence(readdirSync(directory).length === 0, "保留目录非空");
          remove(directory, true);
          if (j) cleared++;
        }
        if (j && op.state === "rolled_back" && s.ownedFreshDirectory && s.from) {
          relative = s.from;
          const stage = this.entryPath(s.from);
          if (present(stage)) {
            requireEvidence(
              directoryIdentity(path.dirname(stage)) === s.ownedFreshDirectory.sourceParentIdentity &&
                directoryIdentity(stage) === s.ownedFreshDirectory.directoryIdentity &&
                readdirSync(stage).length === 0,
              "个人技能暂存目录尚不能安全清理",
            );
            remove(stage, true);
          }
        }
      } catch (error) {
        j?.scope.checkLost();
        problems.push({ step: i, path: relative, reason: String(error) });
      }
    }
    return { problems, cleared };
  }
}
