import { Button, useCrossfadePaneActive, useNarrowNavigation } from "@huhu/ui";
import { createPlanIntentId, queryKey, useCapability, type useEngine } from "@huhu/workbench";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useApprovedGitMutation, type GitReadback } from "./approved-unstage.js";
import {
  approvedCommitStatus,
  isStaged,
  isUnmerged,
  type CommitApproval,
  type CommitReview,
} from "./git-commit-approval.js";
import { useGitCommitReviewIntent } from "./useGitCommitReviewIntent.js";
import { t } from "./i18n.js";
import type { WorkbenchRepositoryBaseline } from "../shared/workbench-baseline.js";
import { useGitDiscardAction } from "./useGitDiscardAction.js";
import { useAct } from "./useVersioningAction.js";
import type { GitStatus, VersionLocation } from "./versioning-location.js";

type GitArea = "worktree" | "staged";
type GitFile = GitStatus["files"][number];
type IndexTransition = {
  area: "staged" | "worktree";
  confirmed: boolean;
  rows: { file: GitFile; index: number }[];
  intentKey?: string;
  listFilter?: string;
};
const hasChanges = (file: GitFile) => file.worktree !== " " || file.index === "?";
const commitDrafts = new WeakMap<ReturnType<typeof useEngine>, { message: string; intentKey?: string }>();

export interface GitPageProps {
  writable: boolean;
  viewActive: boolean;
  location: VersionLocation;
  select(update: Partial<VersionLocation>): void;
}
export function useGitPage({ writable, viewActive, location, select }: GitPageProps) {
  const { engine, qc, act, error, pending, clearError } = useAct();
  const graphOpen = location.git?.split("/")[1] === "commits";
  const pathTarget = graphOpen ? (location.gitReturn ?? "git/worktree") : location.git;
  const graphTrigger = useRef<HTMLButtonElement>(null);
  const returnArea = useRef<GitArea | null>(null);
  const areaTabs = useRef<Record<GitArea, HTMLButtonElement | null>>({ worktree: null, staged: null });
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (wasOpen.current && !graphOpen) {
      const area = returnArea.current;
      (area ? areaTabs.current[area] : graphTrigger.current)?.focus({ preventScroll: true });
      returnArea.current = null;
    }
    wasOpen.current = graphOpen;
  }, [graphOpen]);
  const narrow = useNarrowNavigation();
  const status = useCapability<GitStatus>("git.status", {});
  // External Git clients and ordinary filesystem writes need not pass through
  // our mutation hooks. Reconcile the exact read on each real presentation of
  // the changes surface; the graph, hidden tabs and repeated renders do not poll.
  const displayedStatus = useRef<
    { engine: typeof engine; vault: string; generation: typeof engine.connectionGeneration } | undefined
  >(undefined);
  useEffect(() => {
    if (!viewActive || location.tab !== "git" || graphOpen) {
      displayedStatus.current = undefined;
      return;
    }
    const last = displayedStatus.current;
    if (last?.engine === engine && last.vault === engine.vaultId && last.generation === engine.connectionGeneration)
      return;
    displayedStatus.current = { engine, vault: engine.vaultId, generation: engine.connectionGeneration };
    // Presentation is a read, not a change. Keep the query's invalidation
    // edge available for repository changes arriving during this refresh.
    void qc.refetchQueries({ queryKey: queryKey(engine.vaultId, "git.status"), exact: true, type: "active" });
  }, [engine, engine.vaultId, engine.connectionGeneration, graphOpen, location.tab, qc, viewActive]);

  const vault = useCapability<{ root: string }>("vault.location", {});
  const [confirmation, setConfirmation] = useState<CommitReview | null>(null);
  const commitTrigger = useRef<HTMLButtonElement>(null);
  const cancelCommit = useRef<HTMLButtonElement>(null);
  const [msg, setMsg] = useState(() => commitDrafts.get(engine)?.message ?? "");
  const updateMessage = (message: string) => {
    reviewIntent.cancel();
    commitDrafts.set(engine, { message });
    setMsg(message);
  };
  const [returnedFrom, setReturnedFrom] = useState<string | null>(null);
  const [, group, ...identity] = pathTarget?.split("/") ?? [];
  const area: GitArea = group === "staged" ? group : "worktree";
  const [fileQuery, setFileQuery] = useState("");
  const [fileLayout, setFileLayout] = useState<"list" | "tree">("list");
  const [transition, setTransition] = useState<IndexTransition | null>(null);
  const selectedRow = useRef<HTMLButtonElement>(null);
  const listSearch = useRef<HTMLInputElement>(null);
  const selected = identity.join("/");
  const files = status.data?.files ?? [];
  const staged = files.filter(isStaged);
  const changes = files.filter(hasChanges);
  const areaFiles = area === "staged" ? staged : changes;
  const fileTerm = fileQuery.trim().toLowerCase();
  const matchesFile = (file: GitFile) =>
    file.path.toLowerCase().includes(fileTerm) || !!file.from?.toLowerCase().includes(fileTerm);
  const shown = areaFiles.filter(matchesFile);
  const target = shown.find((f) => f.path === selected) ?? shown[0] ?? null;
  const diffLabel = target ? `文件差异 ${target.path}` : "Git 差异";
  const verifiedStaged = area === "staged" ? status.data?.workbenchRepository : null;
  const diff = useCapability<{ diff: string; workbenchRepository?: WorkbenchRepositoryBaseline }>(
    verifiedStaged ? "git.staged.preview" : "git.diff",
    target
      ? verifiedStaged
        ? { path: target.path, expected: verifiedStaged }
        : { path: target.path, staged: area === "staged" }
      : {},
    { enabled: !!target && !graphOpen },
  );
  const stagedPreviewMatches =
    !verifiedStaged || JSON.stringify(diff.data?.workbenchRepository) === JSON.stringify(verifiedStaged);
  const active = useCrossfadePaneActive() && viewActive;
  const mutation = useApprovedGitMutation(engine, active, refreshGit);
  const receipt = mutation.value;
  const checking = receipt.phase === "sending" && receipt.target.kind === "commit";
  // A previously verified staged set keeps a keyboard target during an ordinary
  // refetch, but only the current settled read can ever open the review.
  const knownApproval = status.isSuccess && !status.isError ? approvedCommitStatus(status.data) : null;
  const currentApproval = status.isFetching || status.isPaused ? null : knownApproval;
  useLayoutEffect(() => {
    if (!active || receipt.phase === "idle" || receipt.target.kind !== "commit") return;
    const draft = commitDrafts.get(engine);
    if (
      receipt.phase === "completed" &&
      !receipt.needsRefresh &&
      receipt.postMatched &&
      draft?.intentKey === receipt.target.intentKey
    ) {
      commitDrafts.set(engine, { message: "" });
      setMsg("");
    }
  }, [active, engine, receipt]);
  const stagedListActive =
    active &&
    !graphOpen &&
    area === "staged" &&
    fileLayout === "list" &&
    !status.isError &&
    status.data?.isRepo === true;

  // Animation belongs to this visible list and original intent only. A
  // recovered receipt is equivalent to a direct one; neither alone proves
  // that the chosen rows disappeared from the refreshed staging area.
  useLayoutEffect(() => {
    setTransition((current) => {
      if (!current || current.area !== "staged") return current;
      if (
        !stagedListActive ||
        current.listFilter !== fileTerm ||
        receipt.phase === "idle" ||
        receipt.target.kind !== "unstage" ||
        current.intentKey !== receipt.target.intentKey ||
        receipt.phase === "failed" ||
        receipt.phase === "not-accepted"
      )
        return null;
      if (receipt.phase !== "completed" || receipt.needsRefresh) return current;
      const latest = qc.getQueryData<GitStatus>(queryKey(engine.vaultId, "git.status"));
      if (!latest?.isRepo) return null;
      const remaining = new Set(latest.files.filter(isStaged).map((file) => file.path));
      const gone = current.rows.filter(({ file }) => !remaining.has(file.path));
      if (!gone.length) return null;
      if (current.confirmed && gone.length === current.rows.length) return current;
      return { ...current, confirmed: true, rows: gone };
    });
  }, [stagedListActive, fileTerm, receipt, qc, engine, status.data]);
  const unmerged = files.some(isUnmerged);
  const blocked = !active || !writable || unmerged || pending !== null || mutation.blocked;
  const reviewEnabled = !blocked && !confirmation && !graphOpen && area === "staged" && location.tab === "git";
  const waitingCommitApproval = reviewEnabled && !!msg.trim() && status.isFetching && !!knownApproval;
  function openCommitReview(approval: CommitApproval, message: string) {
    clearError();
    setConfirmation({ ...approval, message, intentKey: createPlanIntentId() });
  }
  const reviewIntent = useGitCommitReviewIntent({
    engine,
    qc,
    enabled: reviewEnabled,
    fetching: status.isFetching,
    route: JSON.stringify([
      location.tab,
      location.git,
      pathTarget,
      selected,
      fileQuery,
      fileLayout,
      returnedFrom,
      narrow,
    ]),
    message: msg,
    candidate: knownApproval,
    isBlocked: mutation.isBlocked,
    open: openCommitReview,
  });
  const stale =
    confirmation &&
    (!currentApproval || currentApproval.pin !== confirmation.pin || !writable || msg !== confirmation.message);

  const discard = useGitDiscardAction({
    engine,
    target: area === "worktree" ? target : null,
    discardBaseline: status.data?.workbenchRepository,
    active: active && !graphOpen && area === "worktree",
    writable,
    statusReady: status.isSuccess && !status.isError && !status.isFetching,
    blocked: blocked || !!confirmation || graphOpen,
    isBlocked: mutation.isBlocked,
    submit: (approval, intentKey) => mutation.submit(approval, 1, "discard:" + approval.path, intentKey),
    resolveReturnFocus: () => selectedRow.current ?? listSearch.current ?? areaTabs.current.worktree,
  });

  function commit() {
    if (blocked || mutation.isBlocked() || !confirmation || stale) return;
    const { message, paths, expected, intentKey } = confirmation;
    // No optimistic write or second status refresh: native admission compares
    // the exact PIN and full path collection while holding its real locks.
    const submitted = mutation.submit({ message, paths, expected }, paths.length, "commit", intentKey);
    if (submitted) {
      commitDrafts.set(engine, { message, intentKey: submitted });
      setConfirmation(null);
    }
  }

  function selectTarget(git: string) {
    reviewIntent.cancel();
    setReturnedFrom(null);
    select({ git });
  }

  const unstageAvailable = area !== "staged" || !!verifiedStaged?.index;
  const indexLabel = area === "staged" ? t.git.unstage : t.git.stage;
  const countId = useId();
  async function refreshPreview() {
    reviewIntent.cancel();
    const latest = await status.refetch();
    if (!target || latest.isError || !latest.data) return;
    // A changed baseline changes the query key; only retry the same query when it still matches.
    if (!verifiedStaged || JSON.stringify(latest.data.workbenchRepository) === JSON.stringify(verifiedStaged))
      await diff.refetch();
  }
  async function refreshGit(): Promise<GitReadback | null> {
    const result = await status.refetch({ cancelRefetch: true, throwOnError: true });
    if (result?.isError) throw new Error("Git 状态未核验");
    void qc.invalidateQueries({
      predicate: ({ queryKey: [vaultId, capability] }) => vaultId === engine.vaultId && capability === "git.diff",
    });
    const latest = qc.getQueryData<GitStatus>(queryKey(engine.vaultId, "git.status"));
    return latest?.isRepo && latest.workbenchRepository
      ? {
          baseline: latest.workbenchRepository,
          staged: latest.files.filter(isStaged).length,
          unstaged: latest.files.filter(hasChanges).map((file) => file.path),
        }
      : null;
  }

  async function moveIndex(chosen: GitFile[], key: string) {
    reviewIntent.cancel();
    if (blocked || mutation.isBlocked() || !chosen.length || !unstageAvailable) return;
    const affected = new Set(chosen.map((file) => file.path));
    const paths = [
      ...new Set(
        chosen.flatMap((file) =>
          area === "staged" && file.index === "R" && file.from ? [file.path, file.from] : [file.path],
        ),
      ),
    ];
    if (area === "staged") {
      if (!verifiedStaged) return;
      clearError();
      const intentKey = mutation.submit({ paths: [...paths].sort(), expected: verifiedStaged }, chosen.length, key);
      if (intentKey && stagedListActive) {
        setTransition({
          area,
          confirmed: false,
          intentKey,
          listFilter: fileTerm,
          rows: shown.flatMap((file, index) => (affected.has(file.path) ? [{ file, index }] : [])),
        });
      } else if (intentKey) setTransition(null);
      return;
    }
    setTransition({
      area,
      confirmed: false,
      rows: shown.flatMap((file, index) => (affected.has(file.path) ? [{ file, index }] : [])),
    });
    const receipt = await act(
      "git.stage",
      { paths },
      {
        key,
        success: `已${indexLabel} ${chosen.length} 个文件`,
        refresh: refreshGit,
      },
    );
    const currentFiles = qc.getQueryData<GitStatus>(queryKey(engine.vaultId, "git.status"))?.files;
    const remaining = new Set(currentFiles?.filter(hasChanges).map((file) => file.path));
    setTransition((current) =>
      receipt && current && currentFiles
        ? { ...current, confirmed: true, rows: current.rows.filter(({ file }) => !remaining.has(file.path)) }
        : null,
    );
  }

  function rowAction(file: GitFile) {
    const key = `file:${file.path}`;
    return (
      <Button
        controlSize="compact"
        disabled={blocked || !unstageAvailable}
        loading={pending === key || (mutation.value.phase === "sending" && mutation.value.key === key)}
        onClick={() => void moveIndex([file], key)}
      >
        {indexLabel}
      </Button>
    );
  }

  const rows = shown.map((file) => ({ file, exiting: false }));
  const currentStagedTransition =
    stagedListActive &&
    !!transition &&
    transition.listFilter === fileTerm &&
    receipt.phase !== "idle" &&
    receipt.target.kind === "unstage" &&
    transition.intentKey === receipt.target.intentKey &&
    receipt.phase !== "failed" &&
    receipt.phase !== "not-accepted";
  if (transition?.area === area && (area === "worktree" || currentStagedTransition)) {
    const remaining = new Set(areaFiles.map((f) => f.path));
    for (const { file, index } of transition.rows) {
      if (!remaining.has(file.path) && matchesFile(file))
        rows.splice(index, 0, { file, exiting: transition.confirmed });
    }
  }

  return {
    act,
    error,
    pending,
    graphOpen,
    pathTarget,
    graphTrigger,
    returnArea,
    areaTabs,
    narrow,
    status,
    vault,
    confirmation,
    commitTrigger,
    msg,
    updateMessage,
    returnedFrom,
    setReturnedFrom,
    area,
    fileQuery,
    setFileQuery,
    fileLayout,
    setFileLayout,
    setTransition,
    selectedRow,
    listSearch,
    selected,
    files,
    staged,
    changes,
    areaFiles,
    shown,
    target,
    diffLabel,
    verifiedStaged,
    diff,
    stagedPreviewMatches,
    mutation,
    currentApproval,
    unmerged,
    blocked,
    reviewEnabled,
    waitingCommitApproval,
    openCommitReview,
    reviewIntent,
    discard,
    selectTarget,
    unstageAvailable,
    countId,
    refreshPreview,
    refreshGit,
    moveIndex,
    rowAction,
    rows,
    active,
    setConfirmation,
    cancelCommit,
    checking,
    stale,
    commit,
  } as const;
}
