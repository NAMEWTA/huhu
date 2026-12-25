import { type CommitGraphSelection } from "@huhu/ui/commit-graph-view";
import type { WorkbenchRepositoryBaseline } from "../shared/workbench-baseline.js";

export interface GitStatus {
  isRepo: boolean;
  installed?: boolean;
  branch: string | null;
  workbenchRepository?: WorkbenchRepositoryBaseline | null;
  files: { path: string; index: string; worktree: string; from?: string }[];
}

export type Tab = "history" | "git" | "sync" | "conflicts";
export type VersionLocation = {
  tab: Tab;
  history: string | null;
  git: string | null;
  graph?: CommitGraphSelection;
  gitReturn?: string;
};
