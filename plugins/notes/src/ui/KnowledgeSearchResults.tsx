import type { KnowledgeCapabilityInput, KnowledgeCapabilityOutput, KnowledgeRef } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Badge, Banner, Button, Dialog, type DialogPresentation, EmptyState } from "@huhu/ui";
import { useWorkbenchTimeZone, useCapability } from "@huhu/workbench";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { MemoryStateBadge } from "./KnowledgeControls.js";

type Search = KnowledgeCapabilityOutput<"knowledge.search">;
type Session = KnowledgeCapabilityOutput<"knowledge.sessions.search">;
type Read = KnowledgeCapabilityOutput<"knowledge.read">;
type Query = KnowledgeCapabilityInput<"knowledge.search">;
const corpora = { raw: "原文", wiki: "Wiki", memory: "记忆" };
const routes: Record<Search["route"]["reason"], string> = {
  explicit_view: "使用指定视图",
  wiki_match: "使用现行 Wiki",
  memory_match: "命中已接纳记忆",
  mixed_match: "命中 Wiki 与记忆",
  no_match: "没有匹配项",
};
const freshness = { current: "当前", stale: "过期", unknown: "未核实", pending: "待更新", missing: "缺少版本" };
const gaps = {
  pending_sources: "仍有来源待处理",
  parse_failed: "部分来源解析失败",
  unsupported_format: "部分格式未支持",
  truncated: "读取截断",
  source_unreachable: "来源不可达",
  check_budget: "已达到新鲜度核对预算",
  index_lag: "索引待追平",
  no_manifest: "尚未生成 Wiki",
};
const sessionStatus = {
  exact: "窗口已核对",
  partial: "部分片段可用",
  truncated: "窗口已截断",
  missingSource: "来源不可达",
};

export type Target = { ref: KnowledgeRef; historical?: boolean | undefined; cursor?: string | undefined };

export function KnowledgeReference({
  presentation,
  reference,
  historical = false,
  close,
  open,
}: {
  reference: KnowledgeRef;
  historical?: boolean | undefined;
  close(): void;
  open?: (path: string, locate?: string) => void;
} & { presentation?: DialogPresentation }) {
  const { zone } = useWorkbenchTimeZone();
  const [trail, setTrail] = useState<Target[]>([{ ref: reference, historical }]);
  const target = trail.at(-1)!;
  const result = useCapability<Read>("knowledge.read", {
    ref: target.ref,
    freshness: target.historical ? "allow_stale" : "required",
    ...(target.cursor && { cursor: target.cursor }),
    budget: { maxBytes: 12000 },
  });
  const item = result.error || result.isFetching ? undefined : result.data;
  const readOnly = !!(target.historical || item?.historical || item?.freshness.state === "stale");
  const push = (next: Target) => setTrail([...trail, next]);
  return (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      wide
      title={item?.title ?? "准确版本"}
      ariaLabel="准确版本"
      onClose={close}
      actions={
        <>
          {trail.length > 1 && <Button onClick={() => setTrail(trail.slice(0, -1))}>返回上一条</Button>}
          <Button onClick={close}>关闭</Button>
        </>
      }
    >
      <div className="notes-kn-stack">
        {result.error && <p role="alert">{result.error.message} 请关闭后重新检索。</p>}
        {result.isFetching && <p role="status">正在读取准确版本…</p>}
        {item && (
          <>
            <div className="notes-knowledge-memory-actions">
              <Badge tone="blue">{corpora[item.corpus]}</Badge>
              {readOnly ? (
                <Badge tone="warning">历史修订 · 只读</Badge>
              ) : (
                <Badge>{freshness[item.freshness.state]}</Badge>
              )}
              <code>{item.revision}</code>
              <span className="notes-kn-meta">获知于 {formatVaultInstant(item.time.recordedAt, zone)}</span>
            </div>
            {item.path && <p className="notes-wiki-path">{item.path}</p>}
            <blockquote className="notes-kn-quote notes-knowledge-memory-text">
              {item.content ?? "此版本的正文不可用。"}
            </blockquote>
            {item.truncated && (
              <p role="status" className="notes-kn-meta">
                仅显示预算内的内容。
              </p>
            )}
            <div className="notes-knowledge-memory-actions">
              {item.nextCursor && (
                <Button onClick={() => push({ ...target, cursor: item.nextCursor })}>继续读取</Button>
              )}
              {open && item.path && !readOnly && item.freshness.state === "current" && (
                <Button
                  icon={ArrowUpRight}
                  onClick={() => {
                    close();
                    open(item.path!);
                  }}
                >
                  打开源文件
                </Button>
              )}
              {item.sourceRefs
                .filter((ref) => !trail.some((entry) => entry.ref === ref))
                .map((ref, index) => (
                  <Button key={ref} onClick={() => push({ ref, historical: readOnly })}>
                    打开证据 {index + 1}
                  </Button>
                ))}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

const lanes = { fts: "词法", exact: "精确命中" };
// The engine orders and deduplicates the complete visible result before slicing it into pages.
export function visibleHits(data: Search, view: Query["view"]) {
  return data.hits.filter((hit) => {
    if (hit.trust.status !== "active" && !(hit.historical && hit.trust.status === "superseded")) return false;
    return view === "auto" ? hit.corpus !== "raw" : hit.corpus === view;
  });
}

export function SearchStatus({ data, count }: { data: Search; count: number }) {
  const wiki = data.route.requested === "auto" || data.route.requested === "wiki";
  const historical = data.hits.some((hit) => hit.historical);
  return (
    <div className="notes-kn-card" role="status">
      <div className="notes-knowledge-memory-actions">
        <strong>{historical ? "按历史修订检索" : routes[data.route.reason]}</strong>
        {data.route.used.map((used) => (
          <Badge key={used} tone="blue">
            {corpora[used]}
          </Badge>
        ))}
        <span className="notes-kn-meta">本页 {count} 条命中</span>
      </div>
      <p className="notes-kn-meta">
        {[
          wiki && data.freshness.state === "stale" ? "Wiki 待更新" : undefined,
          wiki && data.freshness.state === "unknown" ? "Wiki 新鲜度未核实" : undefined,
          data.coverage.state === "complete" ? "覆盖完整" : gaps[data.coverage.reason],
          data.index.partial ? "索引待追平" : undefined,
          data.index.relaxed ? "已放宽匹配" : undefined,
          data.budget.budgetExceeded ? "已达到读取上限，请缩小范围" : undefined,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {data.coverage.state !== "complete" && data.coverage.gaps.map(({ reason }, index) => <p key={index}>{reason}</p>)}
      {wiki && (!count || data.coverage.state !== "complete") && <p>如需核对原件，请选择「原文」后重新检索。</p>}
    </div>
  );
}

export function DocumentResults({
  data,
  view,
  select,
}: {
  data: Search;
  view: Query["view"];
  select(target: Target): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const hits = visibleHits(data, view);
  return (
    <section className="notes-kn-stack" aria-label={(view === "auto" ? "Wiki 与记忆" : corpora[view]) + "检索结果"}>
      <SearchStatus data={data} count={hits.length} />
      {hits.length ? (
        <ul className="notes-knowledge-search-results">
          {hits.map((hit) => (
            <li className="notes-kn-card" key={hit.ref}>
              <div className="notes-knowledge-memory-actions">
                <Badge tone="blue">{corpora[hit.corpus]}</Badge>
                {hit.corpus === "memory" && <MemoryStateBadge item={hit} />}
                {hit.historical && <Badge tone="warning">历史修订 · 只读</Badge>}
                {hit.corpus === "wiki" && hit.trust.epistemic === "disputed" && <Badge tone="warning">争议</Badge>}
                <Badge tone={hit.freshness.state === "current" ? "success" : "warning"}>
                  {freshness[hit.freshness.state]}
                </Badge>
                <span className="notes-kn-meta">
                  {formatVaultInstant(hit.time.validFrom ?? hit.time.recordedAt, zone)}
                  {hit.time.validTo ? " 至 " + formatVaultInstant(hit.time.validTo, zone) : ""} ·{" "}
                  {hit.rootEvidenceIds.length} 条独立证据
                </span>
              </div>
              <h3>
                <Button
                  variant="ghost"
                  onClick={() =>
                    select({ ref: hit.ref, historical: hit.historical || hit.freshness.state === "stale" })
                  }
                >
                  {hit.title}
                </Button>
              </h3>
              {hit.snippet && (
                <blockquote className="notes-kn-quote notes-knowledge-memory-text">{hit.snippet}</blockquote>
              )}
              <div className="notes-knowledge-memory-actions">
                <span className="notes-kn-meta">命中依据</span>
                {hit.relevance.lanes.map((lane) => (
                  <Badge key={lane}>{lanes[lane]}</Badge>
                ))}
                {hit.sourceRefs[0] && (
                  <Button
                    variant="ghost"
                    icon={ArrowUpRight}
                    onClick={() =>
                      select({ ref: hit.sourceRefs[0]!, historical: hit.historical || hit.freshness.state === "stale" })
                    }
                  >
                    打开证据
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={
            data.budget.budgetExceeded
              ? "本次预算内没有可显示的结果"
              : data.coverage.state === "complete"
                ? "没有匹配的知识"
                : "当前可用范围内没有匹配项"
          }
        />
      )}
    </section>
  );
}

export function SessionResults({ sessions, select }: { sessions: Session; select(target: Target): void }) {
  const { zone } = useWorkbenchTimeZone();
  return (
    <>
      <Banner tone="blue">
        {sessionStatus[sessions.status]} · {sessions.sessions.length} 个会话
      </Banner>
      {sessions.sessions.length ? (
        <ul className="notes-knowledge-search-results">
          {sessions.sessions.map((session) => (
            <li className="notes-kn-card" key={session.sourceId}>
              <h3>
                {session.session.machine} · {session.session.sessionId}
              </h3>
              <p className="notes-kn-meta">
                {sessionStatus[session.status]} · {formatVaultInstant(session.updatedAt, zone)}
              </p>
              {session.hits.map((hit) => (
                <Button key={hit.ref} variant="ghost" onClick={() => select({ ref: hit.ref })}>
                  {hit.text}
                </Button>
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="没有可读的匹配会话" />
      )}
    </>
  );
}
