import type { EventPayload, KnowledgeCapabilityOutput, KnowledgeRef } from "@huhu/contracts";
import { Button } from "@huhu/ui";
import { useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { useState } from "react";
import { MemoryTypeBadge } from "./KnowledgeControls.js";

type Search = KnowledgeCapabilityOutput<"knowledge.search">;

export function useSourceMemories(path: string, cursor?: string) {
  const engine = useEngine();
  const cache = useQueryClient();
  useEngineEvents((event) => {
    const queryKey = [engine.vaultId, "knowledge.search", { sourcePath: path }];
    if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") {
      void cache.resetQueries({ queryKey });
      return;
    }
    if (event.type === "vault.fileChanged") {
      const change = event.payload as EventPayload<"vault.fileChanged">;
      if (
        change.path === path ||
        ("from" in change && change.from === path) ||
        /(?:^|\/)mem-[0-9a-f]{32}\.md$/.test(change.path)
      ) {
        void cache.invalidateQueries({ queryKey });
      }
    }
  });
  return useCapability<Search>("knowledge.search", {
    view: "memory",
    query: "*",
    sourcePath: path,
    limit: 20,
    ...(cursor && { cursor }),
  });
}

export function SourceMemories({ path, open }: { path: string; open(ref: KnowledgeRef): void }) {
  const [cursor, setCursor] = useState<string>();
  useEngineEvents(({ type }) => {
    if (type === "knowledge.policyChanged" || type === "engine.closing") setCursor(undefined);
  });
  const result = useSourceMemories(path, cursor);
  const rows = result.error
    ? []
    : (result.data?.hits.filter((hit) => hit.corpus === "memory" && hit.trust.status === "active" && !hit.historical) ??
      []);
  return (
    <section className="notes-knowledge-notes-section" aria-label="关联记忆">
      <h4>关联记忆</h4>
      {result.error ? (
        <>
          <p role="alert">{result.error.message}</p>
          {cursor && <Button onClick={() => setCursor(undefined)}>返回第一页</Button>}
        </>
      ) : result.isLoading ? (
        <p role="status">正在读取关联记忆…</p>
      ) : (
        <>
          {!rows.length && (
            <p>{result.data?.coverage.state === "complete" ? "没有关联记忆。" : "当前覆盖范围内没有找到关联记忆。"}</p>
          )}
          <ul className="notes-kn-source-memories">
            {rows.map((row) => (
              <li key={row.ref}>
                <Button
                  variant="ghost"
                  layout="item"
                  title={row.title}
                  aria-label={row.snippet || row.title}
                  onClick={() => open(row.ref)}
                >
                  <span className="hu-flex-fill">{row.snippet || row.title}</span>
                  <span aria-hidden>
                    <MemoryTypeBadge item={row} />
                  </span>
                </Button>
                <small className="notes-kn-meta">
                  {row.freshness.state === "current" ? "当前" : row.freshness.state === "stale" ? "过期" : "待核对"} ·{" "}
                  {row.revision}
                </small>
                {row.sourcePassages?.some(({ state }) => state === "unavailable") && <span>原文选区已无法定位</span>}
              </li>
            ))}
          </ul>
          {result.data?.budget.budgetExceeded && <p role="status">已达到本次读取上限。</p>}
          {cursor && <Button onClick={() => setCursor(undefined)}>返回第一页</Button>}
          {result.data?.nextCursor && <Button onClick={() => setCursor(result.data?.nextCursor)}>下一页</Button>}
        </>
      )}
    </section>
  );
}
