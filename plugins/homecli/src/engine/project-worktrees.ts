import { realpathSync, statSync } from "node:fs";
import path from "node:path";
import { errors } from "@huhu/contracts";
import { protectedKindOf } from "@huhu/vault";
import { z } from "zod";
import { SpaceSchema } from "../shared/space.js";
import { runWorkspaceGit } from "./review.js";

export const WorktreeSchema = z.strictObject({
  root: z.string().min(1).max(4096),
  branch: z.string().nullable(),
  head: z.string().nullable(),
  primary: z.boolean(),
  availability: z.enum(["available", "missing"]),
});
export const WorktreeListingSchema = z.strictObject({
  repository: z.string(),
  worktrees: z.array(WorktreeSchema),
  observedAt: z.string().optional(),
});
export const WorktreeLocationSchema = z.strictObject({
  spaceId: z.string(),
  spaceRevision: z.int().positive(),
  worktree: WorktreeSchema,
});
export const RegisteredSpaceSchema = SpaceSchema.extend({ worktree: WorktreeSchema.optional() });
export type Worktree = z.infer<typeof WorktreeSchema>;
export type WorktreeListing = z.infer<typeof WorktreeListingSchema>;
export type WorktreeLocation = z.infer<typeof WorktreeLocationSchema>;
export type RegisteredSpace = z.infer<typeof RegisteredSpaceSchema>;

export type GitDirectoryRead = (
  directory: string,
  args: string[],
) => Promise<{ code: number | null | undefined; stdout: string; stderr: string }>;
type Paths = Readonly<Pick<typeof path, "isAbsolute" | "normalize" | "relative">>;

export function localGit(signal?: AbortSignal): GitDirectoryRead {
  return (directory, args) => runWorkspaceGit(directory, args, signal);
}

export function localWorktreeDirectory(requested: string): string | null {
  if (!path.isAbsolute(requested) || /[\r\n\0]/u.test(requested)) return null;
  try {
    const real = realpathSync(requested);
    return statSync(real).isDirectory() ? real : null;
  } catch {
    return null;
  }
}

export function assertLocalCheckoutAllowed(root: string) {
  if (protectedKindOf(root.split(path.sep).slice(1).join("/")))
    throw errors.permissionDenied("受保护目录不可用于 worktree");
  return root;
}

function missingGitWorktree(stderr: string) {
  return !stderr.trim() || /not a git repository|must be run in a work tree|not found|not recognized/iu.test(stderr);
}

export async function gitProject(git: GitDirectoryRead, directory: string, paths: Paths, signal?: AbortSignal) {
  const result = await git(directory, ["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir"]);
  signal?.throwIfAborted();
  if (result.code !== 0) {
    if (missingGitWorktree(result.stderr)) return null;
    throw errors.invalidInput(result.stderr.trim().slice(0, 700));
  }
  const [root, commonDir, ...extra] = result.stdout.replace(/\r?\n$/u, "").split(/\r?\n/u);
  if (!root || !commonDir || extra.length || !paths.isAbsolute(root) || !paths.isAbsolute(commonDir))
    throw errors.invalidInput("Git 未返回可核对的检出与公共目录");
  return { root: paths.normalize(root), commonDir: paths.normalize(commonDir) };
}

export async function gitWorktrees(
  git: GitDirectoryRead,
  root: string,
  paths: Paths,
  canonical?: (directory: string) => string | null,
  signal?: AbortSignal,
): Promise<Worktree[]> {
  const result = await git(root, ["worktree", "list", "--porcelain", "-z"]);
  signal?.throwIfAborted();
  if (result.code !== 0) throw errors.invalidInput("无法读取 Git 工作树清单");
  return result.stdout.split("\0\0").flatMap((record, index) => {
    const [first, ...fields] = record.split("\0");
    if (!first?.startsWith("worktree ") || fields.includes("bare")) return [];
    const directory = paths.normalize(first.slice("worktree ".length));
    if (!paths.isAbsolute(directory)) throw errors.invalidInput("Git 返回了无法核对的检出路径");
    const verified = canonical?.(directory);
    const branch =
      fields.find((field) => field.startsWith("branch refs/heads/"))?.slice("branch refs/heads/".length) ?? null;
    const head = fields.find((field) => field.startsWith("HEAD "))?.slice("HEAD ".length) ?? null;
    return [
      {
        root: verified ?? directory,
        branch,
        head,
        primary: index === 0,
        availability:
          (canonical && !verified) || fields.some((field) => field === "prunable" || field.startsWith("prunable "))
            ? "missing"
            : "available",
      },
    ];
  });
}

export async function registrationProject(
  git: GitDirectoryRead,
  directory: string,
  paths: Paths,
  canonical?: (directory: string) => string | null,
  signal?: AbortSignal,
) {
  const probe = await git(directory, ["rev-parse", "--is-inside-work-tree"]);
  signal?.throwIfAborted();
  if (probe.code !== 0) {
    if (missingGitWorktree(probe.stderr)) return { root: directory };
    throw errors.invalidInput(probe.stderr.trim().slice(0, 700));
  }
  const inside = probe.stdout.trim();
  if (inside === "false") return { root: directory };
  if (inside !== "true") throw errors.invalidInput("Git 未返回可核对的工作树状态");
  const project = await gitProject(git, directory, paths, signal);
  if (!project) throw errors.invalidInput("所选目录的 Git 项目身份已变化");
  const worktrees = await gitWorktrees(git, project.root, paths, canonical, signal);
  const selected = worktrees.find(
    ({ root, availability }) => availability === "available" && paths.relative(root, project.root) === "",
  );
  const primary = worktrees.find(({ primary, availability }) => primary && availability === "available");
  if (!selected || (worktrees.some(({ primary }) => primary) && !primary))
    throw errors.invalidInput("Git 主工作树或所选检出待核对");
  const owner = primary ?? worktrees.find(({ availability }) => availability === "available") ?? selected;
  if (!paths.relative(owner.root, selected.root)) return { root: owner.root };
  const origin = await gitProject(git, owner.root, paths, signal);
  if (!origin || paths.relative(origin.root, owner.root) || paths.relative(origin.commonDir, project.commonDir))
    throw errors.invalidInput("主工作树与所选检出的 Git 项目身份不一致");
  return { root: owner.root, worktree: selected };
}

export async function verifyGitCheckout(
  git: GitDirectoryRead,
  source: string,
  selected: string,
  paths: Paths,
  canonical?: (directory: string) => string | null,
  signal?: AbortSignal,
) {
  if (!paths.isAbsolute(selected) || /[\r\n\0]/u.test(selected)) throw errors.invalidInput("请选择工作树的绝对路径");
  const project = await gitProject(git, source, paths, signal);
  if (!project || paths.relative(source, project.root) !== "")
    throw errors.invalidInput("当前 Space 没有可核对的 Git 项目");
  const tree = (await gitWorktrees(git, project.root, paths, canonical, signal)).find(
    ({ root, availability }) => availability === "available" && paths.relative(root, selected) === "",
  );
  if (!tree) throw errors.notFound("原工作树已移动、移除或目录不可用");
  const checkout = await gitProject(git, tree.root, paths, signal);
  if (!checkout || paths.relative(checkout.root, tree.root) || paths.relative(checkout.commonDir, project.commonDir))
    throw errors.invalidInput("原工作树的 Git 项目身份已变化");
  return tree;
}

export async function verifyLocalCheckout(source: string, requested: string, signal?: AbortSignal) {
  const current = localWorktreeDirectory(requested);
  if (current !== requested) throw errors.notFound("本机工作树目录已移动或不可用");
  assertLocalCheckoutAllowed(current);
  return verifyGitCheckout(localGit(signal), source, current, path, localWorktreeDirectory, signal);
}
