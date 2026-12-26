import { type KnowledgeRef } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { Badge, Banner, Button } from "@huhu/ui";
import { useWorkbenchTimeZone, useCapability } from "@huhu/workbench";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { type Result, type Details, type Source, message, describeSource } from "./knowledge-memory-view-model.js";

export function MemoryEvidence({
  reference,
  open,
  memoryId,
  sourceInfo,
  historical = false,
}: {
  reference: KnowledgeRef;
  historical?: boolean;
  open(path: string, locate?: string): void;
  memoryId?: string;
  sourceInfo?: Source | undefined;
}) {
  const { zone } = useWorkbenchTimeZone();
  const [cursor, setCursor] = useState<string>();
  const source = useCapability<Details>("knowledge.read", {
    ref: reference,
    freshness: historical ? "allow_stale" : "required",
    budget: { maxBytes: 6000 },
  });
  const item = source.error ? undefined : source.data;
  const current = !historical && !item?.historical && item?.freshness.state === "current";
  const locate = current && !!memoryId && !!item?.path;
  const passages = useCapability<Result>(
    "knowledge.search",
    { view: "memory", query: "*", sourcePath: item?.path, limit: 20, ...(cursor && { cursor }) },
    { enabled: locate },
  );
  const match =
    locate && !passages.error
      ? passages.data?.hits.find((hit) => hit.id === memoryId && hit.trust.status === "active" && !hit.historical)
      : undefined;
  const passage = match?.sourcePassages?.find(({ state }) => state === "located");
  const quote = passage?.state === "located" ? passage.passage.exact : item?.content;
  return (
    <div className="notes-kn-card">
      {source.error ? (
        <Banner>{message(source.error)}</Banner>
      ) : !item ? (
        <p role="status">正在读取来源…</p>
      ) : (
        <>
          <div className="notes-knowledge-memory-actions">
            <Badge tone="blue">
              {item.corpus === "raw"
                ? "原文"
                : item.contentKind === "evidence"
                  ? "证据"
                  : item.corpus === "wiki"
                    ? "Wiki"
                    : "记忆"}
            </Badge>
            {describeSource(sourceInfo, item.path ?? item.title)}
          </div>
          {sourceInfo?.locator.kind === "session" && (
            <p className="notes-kn-meta">会话 {sourceInfo.locator.session.sessionId} · 第三方资料</p>
          )}
          <p className="notes-kn-meta">
            <code>{item.revision}</code> · {formatVaultInstant(item.time.recordedAt, zone)}
          </p>
          {quote ? (
            <blockquote className="notes-kn-quote notes-knowledge-memory-text">{quote}</blockquote>
          ) : (
            <p>默认读取上限内无原句。</p>
          )}
          {item.freshness.state === "stale" && <Badge tone="warning">历史原文</Badge>}
          {locate && passages.error && <p role="alert">{message(passages.error)}</p>}
          {locate && !match && !passages.error && passages.data?.nextCursor && (
            <Button onClick={() => setCursor(passages.data?.nextCursor)}>继续查找选区</Button>
          )}
          {locate && cursor && !match && <Button onClick={() => setCursor(undefined)}>返回第一页</Button>}
          {item.path && current && (
            <Button
              icon={ArrowUpRight}
              onClick={() => open(item.path!, passage?.state === "located" ? passage.passage.exact : undefined)}
            >
              {passage?.state === "located" ? "在来源笔记中定位" : "打开来源文件"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
