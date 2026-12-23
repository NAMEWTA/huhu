import type { Space } from "../shared/space.js";
import { gitProject, gitWorktrees, type GitDirectoryRead } from "./project-worktrees.js";
import { targetPath, type TargetPlatform } from "./target-machine.js";
import { containsTerminalDirectory, directoryKey } from "./workbench-spaces.js";

type Project = NonNullable<Awaited<ReturnType<typeof gitProject>>>;
type Checkout = { spaceId: string; root: string; branch?: string; repository: string | null };
type Source = {
  os: TargetPlatform;
  spaces: Pick<Space, "id" | "root" | "revision">[];
  git: GitDirectoryRead;
  canonical(directory: string): string | null | Promise<string | null>;
  signal: AbortSignal;
};

export function deepestCheckout(
  os: TargetPlatform,
  candidates: readonly Checkout[],
  directory: string,
): Checkout | undefined {
  let match: Checkout | undefined;
  let longest = -1;
  let tied = false;
  for (const candidate of candidates) {
    if (candidate.root.length < longest || !containsTerminalDirectory(os, candidate.root, directory)) continue;
    if (candidate.root.length === longest) tied = true;
    else {
      match = candidate;
      longest = candidate.root.length;
      tied = false;
    }
  }
  return tied ? undefined : match;
}

const freshness = 15_000;

export class ExternalSessionOwnership {
  private revision = 0;
  private sources = new Map<
    string,
    {
      configuration: string;
      expires: number;
      checkouts: Checkout[];
      probes: Map<string, { directory: string; project: Project | null }>;
    }
  >();

  invalidate(machine?: string) {
    this.revision++;
    if (machine === undefined) this.sources.clear();
    else this.sources.delete(machine);
  }

  async resolve(machine: string, source: Source, directories: readonly string[]) {
    const { os, spaces, git, canonical, signal } = source;
    const paths = targetPath(os);
    const configuration = JSON.stringify([os, spaces.map(({ id, root, revision }) => [id, root, revision])]);
    const revision = this.revision;
    let index = this.sources.get(machine);
    if (!index || index.expires <= Date.now() || index.configuration !== configuration) {
      const checkouts: Checkout[] = [];
      for (const space of spaces) {
        try {
          const root = await canonical(space.root);
          if (!root || paths.relative(root, space.root)) continue;
          const project = await gitProject(git, root, paths, signal);
          if (!project) checkouts.push({ spaceId: space.id, root, repository: null });
          else if (!paths.relative(root, project.root)) {
            const trees = await gitWorktrees(git, root, paths, undefined, signal);
            for (const tree of trees) {
              if (tree.availability !== "available") continue;
              checkouts.push({
                spaceId: space.id,
                root: tree.root,
                ...(tree.branch && { branch: tree.branch }),
                repository: project.commonDir,
              });
            }
          }
        } catch {
          signal.throwIfAborted();
        }
      }
      index = { configuration, expires: Date.now() + freshness, checkouts, probes: new Map() };
      if (revision === this.revision) this.sources.set(machine, index);
    }

    const owners = new Map<string, Checkout>();
    for (const directory of new Set(directories)) {
      // Probe only a launch path within a registered root or a listed checkout.
      if (!deepestCheckout(os, index.checkouts, directory)) continue;
      const key = directoryKey(os, directory);
      try {
        let verified = index.probes.get(key);
        if (!verified) {
          const actual = await canonical(directory);
          if (!actual) continue;
          const project = await gitProject(git, actual, paths, signal);
          verified = { directory: actual, project };
          index.probes.set(key, verified);
        }
        const match = deepestCheckout(os, index.checkouts, verified.directory);
        if (!match) continue;
        const { project } = verified;
        if (
          match.repository === null
            ? project !== null
            : !project ||
              paths.relative(match.repository, project.commonDir) ||
              paths.relative(match.root, project.root)
        )
          continue;
        owners.set(directory, match);
      } catch {
        signal.throwIfAborted();
      }
    }
    return owners;
  }
}
