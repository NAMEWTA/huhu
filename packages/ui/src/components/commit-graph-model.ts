import type { HistoryCommit, HistoryRef } from "../git-history/read.js";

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
  let colorIndex = 2;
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
      outgoing.push({ id, color: refColors.get(parent === 0 ? commit.id : id) ?? colorIndex++ % 5 });
    }
    frontier = outgoing;
    const color = (firstParent ? outgoing[index]?.color : incoming[index]?.color) ?? refColors.get(commit.id) ?? 0;
    return { commit, incoming, outgoing, index, color, kind: commit.id === head ? "head" : commit.parents.length > 1 ? "merge" : "commit" } as const;
  });
}

export function commitSelection(commits: readonly HistoryCommit[], head: string | null, requested: string | undefined) {
  return requested ?? commits.find(({ id }) => id === head)?.id ?? commits[0]?.id;
}
