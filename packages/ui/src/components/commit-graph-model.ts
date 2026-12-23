import type { HistoryCommit, HistoryRef } from "@huhu/contracts/git-history";

type Lane = { id: string; color: number };

export function graphRefs(refs: readonly HistoryRef[], branch: string | null) {
  const rank = (ref: HistoryRef) => (ref.id === branch ? 0 : ref.kind === "remote" ? 1 : ref.kind === "branch" ? 2 : 3);
  return [...refs].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** 按 Orca 的父提交 frontier 推进拓扑行。一个父 ID 允许有多条尚未汇合的边。 */
export function graphRows(commits: readonly HistoryCommit[], refs: readonly HistoryRef[], head: string | null) {
  const refColors = new Map(refs.filter((ref) => ref.kind === "remote").map((ref) => [ref.commit, 1]));
  if (head) refColors.set(head, 0);
  let frontier: Lane[] = [];
  let colorIndex = 0;
  return commits.map((commit) => {
    const incoming = frontier;
    const outgoing: Lane[] = [];
    const lane = incoming.findIndex(({ id }) => id === commit.id);
    const index = lane < 0 ? incoming.length : lane;
    const firstParent = commit.parents[0];
    let continued = false;
    for (const node of incoming) {
      if (node.id !== commit.id) outgoing.push(node);
      else if (!continued && firstParent) {
        outgoing.push({ id: firstParent, color: refColors.get(commit.id) ?? node.color });
        continued = true;
      }
    }
    for (let parent = continued ? 1 : 0; parent < commit.parents.length; parent++) {
      const id = commit.parents[parent]!;
      outgoing.push({
        id,
        color:
          refColors.get(parent === 0 ? commit.id : id) ?? (index === 0 && parent === 0 ? 0 : 1 + (colorIndex++ % 4)),
      });
    }
    frontier = outgoing;
    const color = (firstParent ? outgoing[index]?.color : incoming[index]?.color) ?? refColors.get(commit.id) ?? 0;
    return {
      commit,
      incoming,
      outgoing,
      index,
      color,
      kind: commit.id === head ? "head" : commit.parents.length > 1 ? "merge" : "commit",
    } as const;
  });
}

export function commitSelection(commits: readonly HistoryCommit[], head: string | null, requested: string | undefined) {
  if (!commits.length) return undefined;
  return requested ?? commits.find(({ id }) => id === head)?.id ?? commits[0]?.id;
}

export type GraphRow = ReturnType<typeof graphRows>[number];

export const laneX = (lane: number) => 10 + 15 * lane;

/** Every pending edge enters at the previous row's outgoing slot. Only edges to this commit converge here. */
export function graphPaths({ incoming, outgoing, index, commit, color }: GraphRow) {
  const center = laneX(index);
  const paths: { d: string; color: number }[] = [];
  let next = 0;
  for (const [slot, node] of incoming.entries()) {
    const x = laneX(slot);
    if (node.id === commit.id) {
      paths.push({ color: node.color, d: `M${x} 0 C${x} 16 ${center} 12 ${center} 28` });
      if (slot === index && commit.parents.length) next++;
    } else {
      const end = laneX(next++);
      paths.push({ color: node.color, d: x === end ? `M${x} 0 V56` : `M${x} 0 C${x} 16 ${end} 40 ${end} 56` });
    }
  }
  if (commit.parents.length) paths.push({ color, d: `M${center} 28 V56` });
  // Secondary parents are appended, including repeated destinations that have yet to converge.
  for (let slot = outgoing.length - commit.parents.length + 1; slot < outgoing.length; slot++) {
    const end = laneX(slot);
    paths.push({ color: outgoing[slot]!.color, d: `M${center} 28 C${center} 44 ${end} 40 ${end} 56` });
  }
  return paths;
}
