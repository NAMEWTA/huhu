import { errors, HuhuError } from "@huhu/contracts";
import { launchHash } from "./launch-binding.js";
import { LIMITS } from "./review.js";

export type WorkbenchGit = (
  args: string[],
  input?: string,
) => Promise<{ code: number | null | undefined; stdout: string; stderr?: string }>;
type ChangedFile = { state: string; path: string };

// Git for Windows supplies the same shell for shell aliases and temporary hooks.
const snapshotScript = `!f() {
  set -eu
  umask 077
  operation=$1 head=$2 focus=$3
  shift 3
  scratch=$(mktemp -d) || exit 1
  trap 'rm -rf -- "$scratch"' EXIT
  trap 'exit 1' HUP INT TERM
  if command -v cygpath >/dev/null 2>&1; then scratch=$(cygpath -m "$scratch"); fi
  objects=$(git rev-parse --path-format=absolute --git-path objects)
  mkdir -p -- "$scratch/objects/info"
  printf '%s\n' "$objects" > "$scratch/objects/info/alternates"
  export GIT_OBJECT_DIRECTORY="$scratch/objects" GIT_INDEX_FILE="$scratch/review"
  baseline() {
    if [ -n "$head" ]; then git read-tree "$head"; else git read-tree --empty; fi
  }
  baseline
  if [ "$operation" = diff ]; then baselineTree=$(git write-tree); fi
  git update-index --add --remove -z --stdin
  git write-tree
  case "$operation" in
    diff)
      git --no-pager --literal-pathspecs diff --cached --no-ext-diff --no-textconv --no-color --ignore-submodules=none "$baselineTree" -- "$focus"
      ;;
    select)
      git --literal-pathspecs ls-files --stage -z -- "$@" > "$scratch/selected"
      export GIT_INDEX_FILE="$scratch/selection"
      baseline
      git update-index --force-remove -- "$@"
      git update-index -z --index-info < "$scratch/selected"
      git write-tree
      ;;
  esac
}; f`;

// The hook sees Git’s locked candidate index for --only, after its final worktree read.
const commitScript = `!f() {
  set -eu
  umask 077
  marker=$1
  export HUHU_GIT_HEAD="$2" HUHU_GIT_BRANCH="$3" HUHU_GIT_TREE="$4"
  msg=$5
  shift 5
  scratch=$(mktemp -d) || exit 1
  trap 'rm -rf -- "$scratch"' EXIT
  trap 'exit 1' HUP INT TERM
  if command -v cygpath >/dev/null 2>&1; then scratch=$(cygpath -m "$scratch"); fi
  export HUHU_GIT_CHECK="$scratch/review-check"
  cat > "$scratch/pre-commit" <<'HOOK'
#!/bin/sh
set -eu
head=$(git rev-parse --verify --quiet HEAD || :)
branch=$(git symbolic-ref -q HEAD || :)
tree=$(git write-tree)
if [ "$head" != "$HUHU_GIT_HEAD" ] || [ "$branch" != "$HUHU_GIT_BRANCH" ] || [ "$tree" != "$HUHU_GIT_TREE" ]; then
  printf 'conflict\n' > "$HUHU_GIT_CHECK"
  exit 1
fi
printf 'verified\n' > "$HUHU_GIT_CHECK"
HOOK
  chmod +x "$scratch/pre-commit"
  if [ "$marker" = yes ]; then
    git --literal-pathspecs add --intent-to-add --pathspec-from-file=- --pathspec-file-nul
  fi
  if ! git -c core.hooksPath="$scratch" --literal-pathspecs commit --only -m "$msg" -- "$@" >&2; then
    if [ -f "$HUHU_GIT_CHECK" ] && [ "$(cat "$HUHU_GIT_CHECK")" = conflict ]; then
      printf 'conflict\n'
      exit 0
    fi
    exit 1
  fi
  [ -f "$HUHU_GIT_CHECK" ] && [ "$(cat "$HUHU_GIT_CHECK")" = verified ]
  git rev-parse --verify HEAD
}; f`;

const objectId = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
function fileInput(paths: string[]) {
  return paths.length ? paths.join("\0") + "\0" : "";
}

export async function workbenchGitStatus(git: WorkbenchGit, filter: (path: string) => boolean = () => true) {
  const raw = await git(["status", "--porcelain=v1", "-z", "--untracked-files=all", "--no-renames"]);
  if (raw.code !== 0) throw errors.invalidInput("无法读取工作区变更");
  const files = raw.stdout
    .split("\0")
    .filter(Boolean)
    .map((line) => ({ state: line.slice(0, 2), path: line.slice(3) }))
    .filter(({ path }) => filter(path));
  if (files.length > LIMITS.files) throw errors.invalidInput("仓库变更过多，无法核对完整提交范围");
  return files;
}

async function context(git: WorkbenchGit) {
  const head = await git(["rev-parse", "--verify", "--quiet", "HEAD"]);
  const branch = await git(["symbolic-ref", "--quiet", "HEAD"]);
  if ((head.code !== 0 && head.code !== 1) || (branch.code !== 0 && branch.code !== 1))
    throw errors.invalidInput("无法核对 Git 分支");
  const commit = head.stdout.trim();
  if ((head.code === 0 && !objectId.test(commit)) || (head.code !== 0 && commit))
    throw errors.invalidInput("无法核对 Git HEAD");
  return { head: commit, branch: branch.stdout.trim() };
}

type GitReview = { head: string; branch: string; files: ChangedFile[]; scope: readonly string[] };

async function capture(
  git: WorkbenchGit,
  review: GitReview,
  action: "status" | "diff" | "select",
  focus = "",
  selected: string[] = [],
) {
  const result = await git(
    [
      "-c",
      "alias.huhu-reviewed-snapshot=" + snapshotScript,
      "huhu-reviewed-snapshot",
      action,
      review.head,
      focus,
      ...selected,
    ],
    fileInput(review.files.map(({ path }) => path)),
  );
  const boundary = result.stdout.indexOf("\n");
  const tree = result.stdout.slice(0, boundary).trim();
  if (result.code !== 0 || boundary < 0 || !objectId.test(tree)) throw errors.invalidInput("无法核对工作区文件内容");
  return {
    revision: launchHash([review.scope, review.head, review.branch, review.files, tree]),
    value: result.stdout.slice(boundary + 1),
  };
}

export function workbenchGit(git: WorkbenchGit, scope: readonly string[], filter?: (path: string) => boolean) {
  async function review(): Promise<GitReview> {
    const base = await context(git);
    return { ...base, files: await workbenchGitStatus(git, filter), scope };
  }
  return {
    async status() {
      const checked = await review();
      const { revision } = await capture(git, checked, "status");
      return { files: checked.files, branch: checked.branch.replace(/^refs\/heads\//u, ""), revision };
    },
    async diff(path: string, revision: string) {
      const checked = await review();
      if (!checked.files.some((file) => file.path === path)) throw errors.notFound("该文件已无可预览的变更");
      const snapshot = await capture(git, checked, "diff", path);
      if (snapshot.revision !== revision) throw errors.versionConflict(snapshot.revision);
      return snapshot.value.slice(0, LIMITS.filePatchBytes);
    },
    async commit(paths: string[], message: string, revision: string, signal?: AbortSignal) {
      const checked = await review();
      const selected = [...new Set(paths)];
      if (!selected.length || selected.some((path) => !checked.files.some((file) => file.path === path))) {
        const current = await capture(git, checked, "status");
        if (current.revision !== revision) throw errors.versionConflict(current.revision);
        throw errors.invalidInput("请选择当前仓库中已核对的变更文件");
      }
      const expected = await capture(git, checked, "select", "", selected);
      if (expected.revision !== revision) throw errors.versionConflict(expected.revision);
      const tree = expected.value.trim();
      if (!objectId.test(tree)) throw errors.invalidInput("无法核对所选文件的暂存内容");
      const untracked = checked.files
        .filter(({ state, path }) => state === "??" && selected.includes(path))
        .map(({ path }) => path);
      signal?.throwIfAborted();
      const result = await git(
        [
          "-c",
          "alias.huhu-reviewed-commit=" + commitScript,
          "huhu-reviewed-commit",
          untracked.length ? "yes" : "no",
          checked.head,
          checked.branch,
          tree,
          message,
          ...selected,
        ],
        fileInput(untracked),
      );
      const receipt = result.stdout.trim();
      signal?.throwIfAborted();
      if (receipt === "conflict") throw new HuhuError("VERSION_CONFLICT", "文件已被修改");
      if (result.code !== 0 || !objectId.test(receipt))
        throw errors.invalidInput("提交失败，请核对 Git 身份、分支和文件状态");
      return { commit: receipt };
    },
  };
}

export async function workbenchGitSummary(git: WorkbenchGit) {
  const [status, directories] = await Promise.all([
    git(["status", "--porcelain=v2", "--branch", "--untracked-files=no", "--no-renames"]),
    git(["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"]),
  ]);
  if (status.code !== 0) return null;
  const words = status.stdout.split(/\r?\n/u);
  const branch = words.find((line) => line.startsWith("# branch.head "))?.slice(14) ?? "";
  const counts = /^# branch\.ab \+(\d+) -(\d+)$/mu.exec(status.stdout);
  const [gitDir, common] = directories.stdout.trim().split(/\r?\n/u);
  return {
    branch,
    ahead: Number(counts?.[1] ?? 0),
    behind: Number(counts?.[2] ?? 0),
    linked: directories.code === 0 && !!gitDir && !!common && gitDir !== common,
  };
}
