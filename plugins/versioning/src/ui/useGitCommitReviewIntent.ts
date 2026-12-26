import { browserSessionLifetime, queryKey, type EngineClient, type useQueryClient } from "@huhu/workbench";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { approvedCommitStatus, type CommitApproval } from "./git-commit-approval.js";
import type { GitStatus } from "./versioning-location.js";

type Queries = ReturnType<typeof useQueryClient>;
type Context = {
  engine: EngineClient;
  qc: Queries;
  enabled: boolean;
  fetching: boolean;
  route: string;
  message: string;
  candidate: CommitApproval | null;
  isBlocked(): boolean;
  open(approval: CommitApproval, message: string): void;
};
type Request = {
  engine: EngineClient;
  qc: Queries;
  vaultId: string;
  generation: number;
  route: string;
  message: string;
  pin: string;
  deadline: number;
  dispose(): void;
};

// This is only a short-lived LOCAL request to open a read-only review; it
// never represents approval to commit, and does not extend the read timeout.
export const commitReviewOpenLeaseMs = 15_000;
const changedNotice = "原暂存核对未完成或已变化，说明保留，请重新核对。";
const sameContext = (intent: Request, context: Context) =>
  context.enabled &&
  !context.isBlocked() &&
  context.engine === intent.engine &&
  context.qc === intent.qc &&
  context.engine.vaultId === intent.vaultId &&
  context.engine.connectionGeneration === intent.generation &&
  context.route === intent.route &&
  context.message === intent.message &&
  context.candidate?.pin === intent.pin &&
  Date.now() < intent.deadline &&
  !browserSessionLifetime(context.engine.endpoint)?.signal.aborted;

function writableVault(data: unknown): boolean {
  return !!data && typeof data === "object" && "readOnly" in data && data.readOnly === false;
}

export function useGitCommitReviewIntent(context: Context) {
  const latest = useRef(context);
  const requested = useRef<Request | null>(null);
  const [state, setState] = useState({ waiting: false, notice: "" });
  const cancel = useCallback((notice = "") => {
    const intent = requested.current;
    requested.current = null;
    intent?.dispose();
    setState((previous) => (previous.waiting || previous.notice !== notice ? { waiting: false, notice } : previous));
  }, []);
  useLayoutEffect(() => {
    latest.current = context;
    const intent = requested.current;
    if (intent && !sameContext(intent, context)) cancel();
  });
  useLayoutEffect(
    () => () => {
      const intent = requested.current;
      requested.current = null;
      intent?.dispose();
    },
    [],
  );

  function request() {
    const current = latest.current;
    if (
      requested.current ||
      !current.enabled ||
      current.isBlocked() ||
      !current.fetching ||
      !current.message.trim() ||
      !current.candidate ||
      browserSessionLifetime(current.engine.endpoint)?.signal.aborted
    )
      return;
    const cache = current.qc.getQueryCache();
    const key = queryKey(current.engine.vaultId, "git.status");
    const vaultKey = queryKey(current.engine.vaultId, "vault.info", { view: "metadata" });
    const syncKey = queryKey(current.engine.vaultId, "sync.status");
    const query = cache.find<GitStatus>({ queryKey: key, exact: true });
    const vault = cache.find({ queryKey: vaultKey, exact: true });
    const initialSync = cache.find<{ name: string }>({ queryKey: syncKey, exact: true });
    const startingPin = current.candidate.pin;
    const fetch = query?.promise;
    const syncWritable = () =>
      initialSync &&
      cache.find({ queryKey: syncKey, exact: true }) === initialSync &&
      initialSync.state.status === "success" &&
      initialSync.state.fetchStatus !== "paused" &&
      initialSync.state.data &&
      initialSync.state.data.name !== "read-only";
    if (
      !query ||
      !fetch ||
      !syncWritable() ||
      query.state.fetchStatus !== "fetching" ||
      query.state.status !== "success" ||
      approvedCommitStatus(query.state.data)?.pin !== startingPin ||
      !Number.isSafeInteger(query.state.dataUpdateCount) ||
      !vault ||
      vault.state.status !== "success" ||
      !writableVault(vault.state.data)
    )
      return;

    // TanStack coalesces repeat invalidations until a successful read.
    // If already invalidated, this read cannot prove there was no later
    // change. A fresh user action can review the settled result instead.
    if (query.state.isInvalidated) {
      cancel(changedNotice);
      return;
    }
    const startingCount = query.state.dataUpdateCount;
    const cleanups: (() => void)[] = [];
    const intent: Request = {
      engine: current.engine,
      qc: current.qc,
      vaultId: current.engine.vaultId,
      generation: current.engine.connectionGeneration,
      route: current.route,
      message: current.message,
      pin: startingPin,
      deadline: Date.now() + commitReviewOpenLeaseMs,
      dispose: () => {
        for (const cleanup of cleanups.splice(0)) cleanup();
      },
    };
    requested.current = intent;
    setState({ waiting: true, notice: "" });
    const isCurrent = () => requested.current === intent;
    const add = (cleanup: () => void) => {
      if (isCurrent()) cleanups.push(cleanup);
      else cleanup();
    };
    const stillWritable = () =>
      cache.find({ queryKey: vaultKey, exact: true }) === vault &&
      vault.state.status === "success" &&
      writableVault(vault.state.data) &&
      syncWritable();
    const validStatus = () =>
      cache.find({ queryKey: key, exact: true }) === query &&
      query.state.status === "success" &&
      !query.state.isInvalidated &&
      query.state.fetchStatus !== "paused" &&
      approvedCommitStatus(query.state.data)?.pin === startingPin &&
      query.state.dataUpdateCount >= startingCount &&
      query.state.dataUpdateCount <= startingCount + 1 &&
      !(query.state.fetchStatus === "idle" && query.state.dataUpdateCount === startingCount);
    let sawReadSuccess = false;
    add(
      cache.subscribe((event) => {
        if (!isCurrent() || (event.type !== "updated" && event.type !== "removed" && event.type !== "added")) return;
        if (event.query === query) {
          if (
            event.type === "removed" ||
            !validStatus() ||
            (event.type === "updated" && event.action.type === "invalidate")
          ) {
            cancel(changedNotice);
            return;
          }
          if (event.type === "updated" && event.action.type === "success") {
            if (event.action.manual || sawReadSuccess) cancel(changedNotice);
            else sawReadSuccess = true;
          }
        } else if (
          event.query === vault ||
          event.query === initialSync ||
          event.query === cache.find({ queryKey: syncKey, exact: true })
        ) {
          if (event.type === "removed" || !stillWritable()) cancel();
        }
      }),
    );
    add(
      current.engine.onSessionObservation((event) => {
        if (
          isCurrent() &&
          (!event ||
            event.type === "knowledge.policyChanged" ||
            event.type === "safe.locked" ||
            event.type === "engine.closing" ||
            event.type === "sync.statusChanged" ||
            (event.type === "plugin.stateChanged" && "id" in event.payload && event.payload.id === "versioning"))
        )
          cancel();
      }),
    );
    const lifetime = browserSessionLifetime(current.engine.endpoint)?.signal;
    const revoked = () => {
      if (isCurrent()) cancel();
    };
    lifetime?.addEventListener("abort", revoked, { once: true });
    add(() => lifetime?.removeEventListener("abort", revoked));
    const expiry = setTimeout(() => {
      if (isCurrent()) cancel(changedNotice);
    }, commitReviewOpenLeaseMs);
    add(() => clearTimeout(expiry));
    // Observe the exact existing Query promise; never start or restart a read.
    // Nothing is queued against Git; even a successful read just opens review.
    if (
      !isCurrent() ||
      !sameContext(intent, latest.current) ||
      query.state.fetchStatus !== "fetching" ||
      query.promise !== fetch ||
      !stillWritable()
    ) {
      cancel();
      return;
    }
    void fetch.then(
      (result) => {
        if (!isCurrent()) return;
        const next = latest.current;
        const approved = approvedCommitStatus(result);
        if (
          !sameContext(intent, next) ||
          !stillWritable() ||
          !validStatus() ||
          !sawReadSuccess ||
          query.state.fetchStatus !== "idle" ||
          query.state.dataUpdateCount !== startingCount + 1 ||
          !approved ||
          approved.pin !== startingPin
        ) {
          cancel(changedNotice);
          return;
        }
        cancel();
        next.open(approved, intent.message);
      },
      () => {
        if (isCurrent()) cancel(changedNotice);
      },
    );
  }

  return { ...state, request, cancel: () => cancel() };
}
