import { readFileSync } from "node:fs";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import { invalidateForEvent, queryKey, refreshCapabilityRead } from "../src/engine-client/query.js";

function heldRead() {
  let resolve!: (value: number) => void;
  const promise = new Promise<number>((ready) => {
    resolve = ready;
  });
  return { promise, resolve };
}

function cache() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
}

test("the added exact refresh shares the existing query owner without growing its event router", () => {
  const count = (name: string) =>
    readFileSync(new URL("../src/engine-client/" + name, import.meta.url), "utf8").split("\n").length - 1;
  expect(count("query.ts")).toBeLessThanOrEqual(500);
  expect(count("query-refresh.ts")).toBeLessThanOrEqual(500);
});

test("two views share a trailing read; aborting one view does not cancel the other", async () => {
  const qc = cache();
  const first = heldRead();
  const next = heldRead();
  const read = vi
    .fn()
    .mockImplementationOnce(() => first.promise)
    .mockImplementationOnce(() => next.promise);
  const key = queryKey("vault-a", "tasks.picker", { query: "desk" });
  const observer = new QueryObserver(qc, { queryKey: key, queryFn: read });
  const unsubscribe = observer.subscribe(() => {});
  const a = new AbortController();
  const b = new AbortController();
  try {
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    const stopped = refreshCapabilityRead(qc, "vault-a", "tasks.picker", { query: "desk" }, a.signal);
    const remaining = refreshCapabilityRead(qc, "vault-a", "tasks.picker", { query: "desk" }, b.signal);
    a.abort();
    await stopped;
    expect(read).toHaveBeenCalledTimes(1);
    first.resolve(1);
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    next.resolve(2);
    await remaining;
    expect(qc.getQueryData(key)).toBe(2);
    expect(read).toHaveBeenCalledTimes(2);
  } finally {
    a.abort();
    b.abort();
    first.resolve(1);
    next.resolve(2);
    unsubscribe();
    qc.clear();
  }
});

test("an exact refresh does not fetch a sibling input or a different Vault", async () => {
  const qc = cache();
  const desired = vi.fn(async () => "one");
  const sibling = vi.fn(async () => "sibling");
  const foreign = vi.fn(async () => "other vault");
  const subscriptions = [
    new QueryObserver(qc, { queryKey: queryKey("a", "tasks.picker", { query: "one" }), queryFn: desired }),
    new QueryObserver(qc, { queryKey: queryKey("a", "tasks.picker", { query: "two" }), queryFn: sibling }),
    new QueryObserver(qc, { queryKey: queryKey("b", "tasks.picker", { query: "one" }), queryFn: foreign }),
  ].map((observer) => observer.subscribe(() => {}));
  try {
    await vi.waitFor(() => expect(qc.isFetching()).toBe(0));
    await refreshCapabilityRead(qc, "a", "tasks.picker", { query: "one" }, new AbortController().signal);
    expect(desired).toHaveBeenCalledTimes(2);
    expect(sibling).toHaveBeenCalledTimes(1);
    expect(foreign).toHaveBeenCalledTimes(1);
  } finally {
    for (const stop of subscriptions) stop();
    qc.clear();
  }
});

test("B07 规则写入只刷新同库的显示偏好，真实笔记事件仍刷新首页和资料库", async () => {
  const qc = cache();
  const reads: string[] = [];
  const observe = (vault: string, name: string) => {
    const key = queryKey(vault, name);
    qc.setQueryData(key, 0);
    const observer = new QueryObserver(qc, {
      queryKey: key,
      queryFn: async () => reads.push(vault + "/" + name),
    });
    return observer.subscribe(() => {});
  };
  const stops = [
    ...[
      "notes.hidden.get",
      "notes.list",
      "vault.indexSnapshot",
      "home.summary",
      "home.notes.recent",
      "health.events",
    ].map((name) => observe("a", name)),
    observe("b", "notes.hidden.get"),
  ];
  const changed = (kind: string) =>
    invalidateForEvent(qc, "a", { type: "entity.changed", payload: { kind, op: "updated", id: "" } });
  try {
    await changed("notes-display-rules");
    expect(reads).toEqual(["a/notes.hidden.get"]);
    reads.length = 0;
    await changed("note");
    expect(reads).toEqual(
      expect.arrayContaining(["a/notes.list", "a/home.summary", "a/home.notes.recent", "a/vault.indexSnapshot"]),
    );
    expect(reads).not.toContain("b/notes.hidden.get");
  } finally {
    for (const stop of stops) stop();
    qc.clear();
  }
});

test("工具密钥变更只刷新同资料库的状态，不触发计费请求", async () => {
  const qc = cache();
  const here = queryKey("vault-a", "tools.deepseek.read");
  const other = queryKey("vault-b", "tools.deepseek.read");
  const search = queryKey("vault-a", "tools.webSearch.query");
  try {
    for (const key of [here, other, search]) qc.setQueryData(key, 1);
    await invalidateForEvent(qc, "vault-a", {
      type: "entity.changed",
      payload: { kind: "tools-deepseek", id: "default", op: "updated" },
    });
    expect(qc.getQueryState(here)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(other)?.isInvalidated).toBe(false);
    expect(qc.getQueryState(search)?.isInvalidated).toBe(false);
    qc.setQueryData(here, 2);
    await invalidateForEvent(qc, "vault-a", {
      type: "sync.statusChanged",
      payload: { status: "idle", ahead: 0, behind: 0, conflicts: 0 },
    });
    expect(qc.getQueryState(here)?.isInvalidated).toBe(true);
    expect(qc.getQueryState(other)?.isInvalidated).toBe(false);
    expect(qc.getQueryState(search)?.isInvalidated).toBe(false);
  } finally {
    qc.clear();
  }
});
