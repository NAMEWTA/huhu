import { ContentButton } from "@huhu/ui/controls";
import { Paperclip } from "lucide-react";
import type { TaskDto } from "@huhu/contracts";
import {
  compactReferenceIncludes,
  createCompactReferenceCatalog,
  type CompactReferenceCatalog,
  type CompactReferenceResolution,
  type CompactReferenceStatus,
} from "@huhu/editor/compact-reference";
import { useTaskReferences } from "./TaskReferences.js";
type References = TaskDto["references"];
type Open = (path: string, stillCurrent: () => boolean) => void;
interface RowsProps {
  references: References;
  status: CompactReferenceStatus;
  catalog: CompactReferenceCatalog;
  resolve(target: string): CompactReferenceResolution;
  onOpen: Open;
  onRetry?(): void;
}

export function TaskReferenceRows({ references, status, catalog, resolve, onOpen, onRetry }: RowsProps) {
  const open = (raw: string, path: string) => {
    const current = () => compactReferenceIncludes(resolve(raw), path);
    if (current()) onOpen(path, current);
  };
  return (
    <section className="tasks-detail-section" data-testid="detail-references">
      <div className="tasks-detail-section-head">
        <h3>相关资源</h3>
      </div>
      {status === "loading" ? (
        <p role="status">正在核对资源…</p>
      ) : status === "unavailable" ? (
        <div role="status">
          无法核对资源，请重试{onRetry ? <ContentButton onClick={onRetry}>重试</ContentButton> : null}
        </div>
      ) : null}
      <ul className="tasks-detail-card tasks-detail-links">
        {references.map((r) => {
          const found = status === "ready" ? catalog.resolve(r.path) : ({ state: status } as const);
          return (
            <li key={r.from + ":" + r.path} title={r.path}>
              {"path" in found ? (
                <>
                  <ContentButton variant="link" onClick={() => open(r.path, found.path)}>
                    <Paperclip size={14} aria-hidden />
                    <span className="tasks-reference-label">{r.path}</span>
                  </ContentButton>
                  {found.path !== r.path ? <small>{found.path}</small> : null}
                </>
              ) : (
                <>
                  <span className="tasks-reference-target">
                    <Paperclip size={14} aria-hidden />
                    <span className="tasks-reference-label">{r.path}</span>
                  </span>
                  {found.state === "ambiguous" ? (
                    <>
                      <small>多个符合的资源，请选择</small>
                      <ul>
                        {found.candidates.map((path) => (
                          <li key={path}>
                            <ContentButton variant="link" onClick={() => open(r.path, path)}>
                              <span className="tasks-reference-label">{path}</span>
                            </ContentButton>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : found.state === "unresolved" ? (
                    <>
                      <small data-testid="reference-missing">当前获准列表中未找到</small>
                      <small data-testid="reference-create-unavailable">
                        {/\.mdx$/i.test(r.path)
                          ? "当前新建能力仅支持 .md，不会把 .mdx 改成 .md。"
                          : "未能证明目标真实缺失与写权限；请在知识库确认父目录后新建。"}
                      </small>
                    </>
                  ) : null}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
export function TaskRelatedReferences({ references, onOpen }: { references: References; onOpen: Open }) {
  const { pages, status, resolve, retry, subscription } = useTaskReferences(true);
  return (
    <>
      {subscription}
      <TaskReferenceRows
        references={references}
        status={status}
        catalog={createCompactReferenceCatalog(pages)}
        resolve={resolve}
        onOpen={onOpen}
        onRetry={retry}
      />
    </>
  );
}
