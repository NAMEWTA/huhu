import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { HuhuError, errors } from "@huhu/contracts";
import type { GitRunner } from "../git.js";
import { isPrivateGitPath } from "../repository-access.js";
import { isSafePath } from "../safe-git.js";
import { privateConflictReason, resolveCredentialGroups } from "./credential-resolution.js";
import { applyChoices, countConflicts, splitThreeWay, splitThreeWayMyers, type Choice, type Segment } from "./diff3.js";
import {
  clearSession,
  conflictAnalysisAlgorithm,
  loadSession,
  parseConflictNames,
  parseMergeTree,
  saveSession,
  type ConflictAnalysisAlgorithm,
  type ConflictFile,
  type ConflictSession,
  type Stage,
} from "./session.js";

/** 文本冲突的体积上限（与历史记录的文本上限一致）；超过按整文件处理。 */
const MAX_TEXT_BYTES = 10 * 1024 * 1024;
const PREVIEW_CHARS = 4000;

export interface ConflictHooks {
  captureContinuation?: () => Promise<NonNullable<ConflictSession["continuation"]>>;
  /** 覆盖用户内容之前（规格总则 8：必须可恢复）；给出将被改写的路径。 */
  beforeOverwrite?: (paths: string[]) => Promise<void> | void;
  /** 语义文件拼出结果后的校验（kind/frontmatter）；不合法时抛错并指明文件。 */
  validateResolved?: (path: string, text: string) => void;
  validateTree?: (tree: string, localParent: string, remoteParent: string) => Promise<void>;
}

export interface WholeSide {
  exists: boolean;
  mode?: string;
  size?: number;
  binary?: boolean;
  preview?: string;
}
type IndexedSegment =
  | Extract<Segment, { kind: "common" }>
  | (Extract<Segment, { kind: "conflict" }> & { index: number });
export type ConflictFileView =
  | { path: string; kind: "blocks"; segments: IndexedSegment[] }
  | { path: string; kind: "whole"; reason: string; ours: WholeSide; theirs: WholeSide };

export interface ConflictListing {
  id: string;
  createdAt: string;
  localHead: string;
  remoteHead: string;
  files: { path: string; kind: "blocks" | "whole"; blocks: number; reason?: string }[];
}

export type Resolution = { path: string } & ({ blocks: Choice[] } | { whole: "ours" | "theirs" | "delete" });

type Analysis =
  | { kind: "blocks"; segments: Segment[]; ours: Buffer; theirs: Buffer }
  | { kind: "whole"; reason: string };

const stale = () =>
  new HuhuError("VERSION_CONFLICT", "冲突已过期（本地或远端又有变化），请重新同步", {
    details: { currentVersion: "" },
  });

function decodeText(b: Buffer): string | null {
  if (b.byteLength > MAX_TEXT_BYTES) return null;
  if (b.subarray(0, 8000).includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b);
  } catch {
    return null;
  }
}

export class SyncConflicts {
  constructor(
    private readonly root: string,
    private readonly git: GitRunner,
    private readonly identity: { name: string; email: string },
    private readonly hooks: ConflictHooks = {},
  ) {}

  session(): ConflictSession | null {
    return loadSession(this.root);
  }

  cancel(): boolean {
    return clearSession(this.root);
  }

  /** 从固定的父提交预判合并，返回干净的树或冲突会话。 */
  async detect(
    localHead: string,
    remoteHead: string,
    remoteRef: string,
  ): Promise<{ tree: string } | { conflict: ConflictSession } | undefined> {
    const r = await this.git
      .run(["merge-tree", "--write-tree", "-z", localHead, remoteHead], { okCodes: [1] })
      .catch(() => null);
    if (!r) return undefined;
    const { tree, files } = parseMergeTree(r.stdout);
    if (r.code === 0) return { tree };
    if (files.length === 0) return undefined;
    return { conflict: await this.record(localHead, remoteHead, remoteRef, files) };
  }

  async record(
    localHead: string,
    remoteHead: string,
    remoteRef: string,
    files: ConflictFile[],
    safeGeneration = false,
  ): Promise<ConflictSession> {
    const analysisAlgorithm = "myers-v1" as const;
    // Bound peak simultaneous blob/line windows across a multi-file conflict set.
    const projected: ConflictFile[] = [];
    for (const file of files) projected.push({ ...file, summary: await this.summarize(file, analysisAlgorithm) });
    const s: ConflictSession = {
      id: `cf-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      localHead,
      remoteHead,
      remoteRef,
      ...(this.hooks.captureContinuation && { continuation: await this.hooks.captureContinuation() }),
      analysisAlgorithm,
      files: projected,
      ...(safeGeneration ? { safeGeneration } : {}),
    };
    saveSession(this.root, s);
    return s;
  }

  private blob(st: Stage | null): Promise<Buffer | null> {
    return st ? this.git.runBuffer(["cat-file", "blob", st.oid]) : Promise.resolve(null);
  }

  private async analyze(f: ConflictFile, algorithm: ConflictAnalysisAlgorithm | null): Promise<Analysis> {
    if (!algorithm) return { kind: "whole", reason: "冲突分析版本不受支持，请重新同步" };
    if (isSafePath(f.path)) return { kind: "whole", reason: "保险箱资料属于整代冲突，需在同步前保全同一侧的完整版本" };
    if (isPrivateGitPath(f.path)) return { kind: "whole", reason: privateConflictReason(f.path) };
    if (f.wholeReason) return { kind: "whole", reason: f.wholeReason };
    if (!f.base || !f.ours || !f.theirs)
      return { kind: "whole", reason: !f.ours || !f.theirs ? "一方删除了该文件" : "双方各自新增了该文件" };
    if (f.base.mode !== f.ours.mode || f.ours.mode !== f.theirs.mode)
      return { kind: "whole", reason: "文件类型或权限发生了变化" };
    if (f.ours.mode !== "100644" && f.ours.mode !== "100755") return { kind: "whole", reason: "符号链接或子模块" };
    const [b, o, t] = (await Promise.all([this.blob(f.base), this.blob(f.ours), this.blob(f.theirs)])) as [
      Buffer,
      Buffer,
      Buffer,
    ];
    const [bs, os_, ts] = [decodeText(b), decodeText(o), decodeText(t)];
    if (bs === null || os_ === null || ts === null) return { kind: "whole", reason: "二进制文件或体积过大" };
    const segments = algorithm === "legacy-lcs" ? splitThreeWay(bs, os_, ts) : splitThreeWayMyers(bs, os_, ts);
    if (!segments) return { kind: "whole", reason: "文件改动过大，无法逐块比较" };
    // Git explicitly recorded three-stage conflict objects. A different
    // shortest script can be ambiguous even if it returns no conflict block.
    // Only new sessions conservatively require a person to choose the file.
    if (algorithm === "myers-v1" && countConflicts(segments) === 0)
      return { kind: "whole", reason: "Git 已报告冲突，无法确认逐块对齐，请选择整文件版本" };
    return { kind: "blocks", segments, ours: o, theirs: t };
  }

  private need(): ConflictSession {
    const s = this.session();
    if (!s) throw errors.invalidInput("当前没有待解决的同步冲突");
    return s;
  }

  private async summarize(
    file: ConflictFile,
    algorithm: ConflictAnalysisAlgorithm | null,
  ): Promise<NonNullable<ConflictFile["summary"]>> {
    const analysis = await this.analyze(file, algorithm).catch(
      () => ({ kind: "whole", reason: "读取冲突内容失败（对象库缺失，请重新同步）" }) as const,
    );
    return analysis.kind === "blocks"
      ? { kind: "blocks", blocks: countConflicts(analysis.segments) }
      : { kind: "whole", blocks: 0, reason: analysis.reason };
  }

  async list(): Promise<ConflictListing | null> {
    const s = this.session();
    if (!s) return null;
    const files: ConflictListing["files"] = [];
    const algorithm = conflictAnalysisAlgorithm(s);
    for (const f of s.files) files.push({ path: f.path, ...(await this.summarize(f, algorithm)) });
    return { id: s.id, createdAt: s.createdAt, localHead: s.localHead, remoteHead: s.remoteHead, files };
  }

  private async side(st: Stage | null): Promise<WholeSide> {
    if (!st) return { exists: false };
    const b = (await this.blob(st)) as Buffer;
    const text = decodeText(b);
    return {
      exists: true,
      mode: st.mode,
      size: b.byteLength,
      binary: text === null,
      ...(text !== null && b.byteLength <= 1024 * 1024 ? { preview: text.slice(0, PREVIEW_CHARS) } : {}),
    };
  }

  private identityEnv(): NodeJS.ProcessEnv {
    return {
      GIT_AUTHOR_NAME: this.identity.name,
      GIT_AUTHOR_EMAIL: this.identity.email,
      GIT_COMMITTER_NAME: this.identity.name,
      GIT_COMMITTER_EMAIL: this.identity.email,
    };
  }

  async mergeVerifiedTree(localHead: string, remoteHead: string, tree: string): Promise<string> {
    const { stdout } = await this.git.run(
      ["commit-tree", tree, "-p", localHead, "-p", remoteHead, "-m", "HUHU 同步：合并远端变更"],
      { env: this.identityEnv() },
    );
    const commit = stdout.trim();
    await this.applyMerge(localHead, commit, "huhu merge verified tree");
    return commit;
  }

  async read(p: string): Promise<ConflictFileView> {
    const session = this.need();
    const f = session.files.find((x) => x.path === p);
    if (!f) throw errors.invalidInput("该文件不在当前冲突中");
    const a = await this.analyze(f, conflictAnalysisAlgorithm(session));
    if (a.kind === "whole") {
      const side =
        isSafePath(p) || isPrivateGitPath(p)
          ? (st: Stage | null) => (st ? { exists: true, mode: st.mode, binary: true } : { exists: false })
          : (st: Stage | null) => this.side(st);
      return { path: p, kind: "whole", reason: a.reason, ours: await side(f.ours), theirs: await side(f.theirs) };
    }
    let n = 0;
    return {
      path: p,
      kind: "blocks",
      segments: a.segments.map((s) => (s.kind === "conflict" ? { ...s, index: n++ } : s)),
    };
  }

  /** 应用逐块选择并生成合并提交（不经过带冲突标记的工作区）。返回新提交 OID。 */
  async resolve(sessionId: string, resolutions: Resolution[], beforeApply?: () => Promise<void>): Promise<string> {
    const s = this.need();
    if (s.id !== sessionId) throw stale();
    const algorithm = conflictAnalysisAlgorithm(s);
    if (!algorithm) throw errors.invalidInput("冲突分析版本不受支持，请重新同步");
    if (s.safeGeneration || s.files.some((file) => isSafePath(file.path)))
      throw errors.invalidInput("保险箱发生整代冲突，无法按文件解决；本地与远端版本均已保留");
    // 重验：本地分支没动、远端对象还在、重新预判的冲突文件集合与会话一致
    const head = await this.git.run(["rev-parse", "--verify", "HEAD"]).then(
      (r) => r.stdout.trim(),
      () => "",
    );
    if (head !== s.localHead) {
      clearSession(this.root);
      throw stale();
    }
    const remoteOk = await this.git.run(["cat-file", "-e", `${s.remoteHead}^{commit}`]).then(
      () => true,
      () => false,
    );
    if (!remoteOk) {
      clearSession(this.root);
      throw stale();
    }
    const mt = await this.git
      .run(["merge-tree", "--write-tree", "--name-only", "-z", s.localHead, s.remoteHead], { okCodes: [1] })
      .catch(() => null);
    const semantic = s.files.every((f) => f.wholeReason);
    const now = mt?.code === 1 ? parseConflictNames(mt.stdout) : null;
    const want = s.files.map((f) => f.path).sort((a, b) => a.localeCompare(b));
    if (!mt || (semantic ? mt.code !== 0 : !now || now.length !== want.length || now.some((n, i) => n !== want[i]))) {
      clearSession(this.root);
      throw stale();
    }
    const mergedTree = mt.stdout.split("\0")[0] as string;

    // 输入必须恰好覆盖会话里的每个文件
    const byPath = new Map(resolutions.map((r) => [r.path, r]));
    if (
      byPath.size !== resolutions.length ||
      resolutions.length !== s.files.length ||
      s.files.some((f) => !byPath.has(f.path))
    )
      throw errors.invalidInput("必须为每个冲突文件给出解决方式，且不能包含其他文件");

    type Plan = {
      path: string;
      action: { kind: "text"; text: string; mode: string } | { kind: "stage"; stage: Stage } | { kind: "remove" };
    };
    const plans: Plan[] = [];
    const credentials = await resolveCredentialGroups(this.git, s, byPath);
    for (const f of s.files) {
      if (isPrivateGitPath(f.path)) continue;
      const r = byPath.get(f.path) as Resolution;
      const a = await this.analyze(f, algorithm);
      if ("blocks" in r) {
        if (a.kind !== "blocks") throw errors.invalidInput(`${f.path} 只能整文件选择`);
        if (r.blocks.length !== countConflicts(a.segments)) throw errors.invalidInput(`${f.path} 的冲突块选择数量不对`);
        const text = applyChoices(a.segments, r.blocks);
        try {
          this.hooks.validateResolved?.(f.path, text);
        } catch (e) {
          throw errors.invalidInput(`${f.path} 解决后的内容不合法：${e instanceof Error ? e.message : String(e)}`);
        }
        plans.push({ path: f.path, action: { kind: "text", text, mode: (f.ours as Stage).mode } });
      } else {
        if (a.kind === "blocks") throw errors.invalidInput(`${f.path} 需要逐块选择`);
        const st = r.whole === "ours" ? f.ours : r.whole === "theirs" ? f.theirs : null;
        plans.push({ path: f.path, action: st ? { kind: "stage", stage: st } : { kind: "remove" } });
      }
    }

    // Credential recovery is via the two immutable Git parents. Never copy keys into file history.
    if (plans.length) await this.hooks.beforeOverwrite?.(plans.map((plan) => plan.path));

    const dir = mkdtempSync(path.join(os.tmpdir(), "huhu-cf-"));
    const env = { GIT_INDEX_FILE: path.join(dir, "index"), ...this.identityEnv() };
    let commit: string;
    try {
      await this.git.run(["read-tree", mergedTree], { env });
      if (credentials.size) {
        const remove = "0".repeat(s.localHead.length);
        const input = [...credentials].map(([file, stage]) =>
          stage ? `${stage.mode} ${stage.oid}\t${file}\0` : `0 ${remove}\t${file}\0`,
        );
        await this.git.run(["update-index", "-z", "--index-info"], { env, input: input.join("") });
      }
      for (const { path: file, action } of plans) {
        if (action.kind === "remove") await this.git.run(["update-index", "--force-remove", "--", file], { env });
        else if (action.kind === "stage")
          await this.git.run(
            ["update-index", "--add", "--cacheinfo", `${action.stage.mode},${action.stage.oid},${file}`],
            { env },
          );
        else {
          const oid = (await this.git.run(["hash-object", "-w", "--stdin"], { env, input: action.text })).stdout.trim();
          await this.git.run(["update-index", "--add", "--cacheinfo", `${action.mode},${oid},${file}`], { env });
        }
      }
      const tree = (await this.git.run(["write-tree"], { env })).stdout.trim();
      await this.hooks.validateTree?.(tree, s.localHead, s.remoteHead);
      commit = (
        await this.git.run(["commit-tree", tree, "-p", s.localHead, "-p", s.remoteHead, "-m", "HUHU 同步：解决冲突"], {
          env,
        })
      ).stdout.trim();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    await beforeApply?.();
    await this.applyMerge(s.localHead, commit, "huhu resolve conflicts");
    clearSession(this.root);
    return commit;
  }

  private async applyMerge(localHead: string, commit: string, message: string): Promise<void> {
    // Git refuses to overwrite dirty or untracked files while applying the verified tree.
    await this.git.run(["read-tree", "-m", "-u", localHead, commit]).catch((e: unknown) => {
      const m = e instanceof Error ? e.message : String(e);
      if (/overwritten|not uptodate|untracked|local changes|would lose/i.test(m))
        throw new HuhuError(
          "INVALID_INPUT",
          `无法应用解决结果：本地有未提交的改动会被覆盖，请先保存或处理这些文件（${m}）`,
          { retryable: false },
        );
      throw e; // index.lock、超时等：保留原始错误（可重试）
    });
    try {
      await this.git.run(["update-ref", "-m", message, "HEAD", commit, localHead]);
    } catch (e) {
      const back = await this.git.run(["read-tree", "-m", "-u", commit, localHead]).then(
        () => null,
        (e2: unknown) => e2,
      ); // 回到解决前
      if (back)
        throw new HuhuError(
          "INTERNAL",
          `提交解决结果失败且回退也失败，请检查 Git 页的状态后重新同步（${e instanceof Error ? e.message : String(e)}）`,
          { retryable: false },
        );
      throw e;
    }
  }
}
