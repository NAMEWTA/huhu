import type { GitHistoryRequest, GitHistoryResponse } from "@huhu/contracts/git-history";
import { useEffect, useRef, useState } from "react";
import { graphRows, type GraphRow } from "./commit-graph-model.js";

export type LoadGitHistory = (request: GitHistoryRequest, signal: AbortSignal) => Promise<GitHistoryResponse>;

type HistoryData = Extract<GitHistoryResponse, { kind: "history" }>;
type Series = { ref: string; revision: number; load: LoadGitHistory };
type PageResult = {
  series: Series;
  data?: HistoryData;
  rows: readonly GraphRow[];
  pending: boolean;
  error?: string;
};
const same = (a: Series, b: Series) => a.ref === b.ref && a.revision === b.revision && a.load === b.load;
const changedPage = () => new Error("提交图谱续页不一致，请刷新提交。");
const maxSeekPages = 10;

/** The selected loader, ref and explicit refresh own a contiguous series of verified pages. */
export function useGitHistoryPages(
  ref: string,
  limit: number,
  revision: number,
  requested: string | undefined,
  load: LoadGitHistory,
) {
  const [result, setResult] = useState<PageResult>();
  const latest = useRef<PageResult | null>(null);

  useEffect(() => {
    const series: Series = { ref, revision, load };
    const controller = new AbortController();
    const last = latest.current;
    // Previously confirmed rows are retained only during another page of the
    // same series. A different authenticated loader/ref/refresh shows no old list.
    let state: PageResult = last && same(last.series, series) ? last : { series, rows: [], pending: true };
    const target = Number.isSafeInteger(limit) && limit > 0 ? limit : 100;
    let seeks = 0;
    const seeking = () =>
      !!requested && !state.data?.commits.some(({ id }) => id === requested) && seeks < maxSeekPages;
    const shouldRead = () =>
      !state.error && (!state.data || (!!state.data.next && (state.data.commits.length < target || seeking())));
    const publish = (next: PageResult) => {
      if (controller.signal.aborted) return;
      state = next;
      latest.current = next;
      setResult(next);
    };
    publish({ ...state, pending: shouldRead() });

    async function append() {
      try {
        while (shouldRead() && !controller.signal.aborted) {
          const prior = state.data;
          const need = Math.max(0, target - (prior?.commits.length ?? 0));
          const pageLimit = Math.min(1000, Math.max(need, seeking() ? 100 : 1));
          if (!need) seeks++;
          const page = await load(
            { kind: "history", ref, limit: pageLimit, ...(prior?.next ? { cursor: prior.next } : {}) },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          if (
            page.kind !== "history" ||
            !Array.isArray(page.commits) ||
            page.commits.length > pageLimit ||
            (page.next !== null &&
              (typeof page.next !== "string" || !page.next || page.commits.length !== pageLimit)) ||
            (page.continuationError && page.next !== null) ||
            (prior &&
              (prior.head !== page.head ||
                prior.branch !== page.branch ||
                JSON.stringify(prior.refs) !== JSON.stringify(page.refs) ||
                page.next === prior.next ||
                !page.commits.length))
          )
            throw changedPage();
          const commits = [...(prior?.commits ?? []), ...page.commits];
          if (new Set(commits.map(({ id }) => id)).size !== commits.length) throw changedPage();

          const combined = { ...page, commits };
          state = {
            series,
            data: combined,
            rows: graphRows(commits, combined.refs, combined.head, state.rows),
            pending: true,
          };
          publish({ ...state, pending: shouldRead() });
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          // A rejected continuation cannot establish that the old graph is
          // current. Keep the selected OID outside this hook and require refresh.
          publish({
            series,
            rows: [],
            pending: false,
            error: failure instanceof Error ? failure.message : String(failure),
          });
        }
      }
    }
    if (shouldRead()) void append();
    return () => controller.abort();
  }, [ref, limit, revision, requested, load]);

  return result && same(result.series, { ref, revision, load }) ? result : undefined;
}
