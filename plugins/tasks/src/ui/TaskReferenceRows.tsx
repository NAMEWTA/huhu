import { ContentButton } from "@huhu/ui/controls";
import { Paperclip } from "lucide-react";
import { NoteReferenceCreateResult, type TaskDto } from "@huhu/contracts";
import { browserSessionLifetime, useEngine, useHasCapability } from "@huhu/workbench";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  explicitMarkdownSpelling,
  TaskReferenceCreate,
  type TaskReferenceCreationPort,
} from "./TaskReferenceCreate.js";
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
  creation?: TaskReferenceCreationPort;
  createdPaths?: ReadonlySet<string>;
}

export function TaskReferenceRows({
  references,
  status,
  catalog,
  resolve,
  onOpen,
  onRetry,
  creation,
  createdPaths,
}: RowsProps) {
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
            <li key={r.from + ":" + r.path} title={r.path} tabIndex={-1}>
              {"path" in found ? (
                <>
                  <ContentButton variant="link" linkLayout="full-row" onClick={() => open(r.path, found.path)}>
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
                            <ContentButton variant="link" linkLayout="full-row" onClick={() => open(r.path, path)}>
                              <span className="tasks-reference-label">{path}</span>
                            </ContentButton>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : found.state === "unresolved" ? (
                    <>
                      <small data-testid="reference-missing">当前获准列表中未找到</small>
                      {createdPaths?.has(r.path) ? (
                        <small role="status">
                          笔记已创建，正在重新核对授权资源。
                          {onRetry ? <ContentButton onClick={onRetry}>重试核对</ContentButton> : null}
                        </small>
                      ) : creation && r.kind === "file" && explicitMarkdownSpelling(r.path) ? (
                        <>
                          <small>需先核对目标真实缺失和已授权的现有父目录。</small>
                          <TaskReferenceCreate
                            target={r.path}
                            creation={creation}
                            stillMissing={() => resolve(r.path).state === "unresolved"}
                          />
                        </>
                      ) : (
                        <small data-testid="reference-create-unavailable">
                          {/\.mdx$/i.test(r.path)
                            ? "当前新建能力仅支持 .md，不会把 .mdx 改成 .md。"
                            : "未能证明目标真实缺失与写权限；请在知识库确认父目录后新建。"}
                        </small>
                      )}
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
export function TaskRelatedReferences({
  references,
  onOpen,
  canCreate = false,
}: {
  references: References;
  onOpen: Open;
  canCreate?: boolean;
}) {
  const { pages, status, resolve, retry, subscription } = useTaskReferences(true);
  const catalog = useMemo(() => createCompactReferenceCatalog(pages), [pages]);
  const engine = useEngine();
  const generation = engine.connectionGeneration;
  const vaultId = engine.vaultId;
  const lifetime = browserSessionLifetime(engine.endpoint)?.signal;
  const canPrepare = useHasCapability("notes.referenceCreate");
  const active = canCreate && canPrepare && status === "ready" && !lifetime?.aborted;
  const current = useRef({ engine, generation, active });
  current.current = { engine, generation, active };
  const focusOwner = useRef<{ engine: typeof engine; generation: number; vaultId: string } | null>(null);
  const retryRef = useRef(retry);
  retryRef.current = retry;
  const [createdPaths, setCreatedPaths] = useState<ReadonlySet<string>>(() => new Set());
  useLayoutEffect(() => {
    const owner = { engine, generation, vaultId };
    focusOwner.current = owner;
    setCreatedPaths(new Set());
    return () => {
      if (focusOwner.current === owner) focusOwner.current = null;
      if (current.current.engine === engine && current.current.generation === generation)
        current.current = { engine, generation, active: false };
    };
  }, [engine, generation, vaultId]);
  useLayoutEffect(() => {
    if (status !== "ready") return;
    setCreatedPaths((previous) => {
      const unresolved = [...previous].filter((path) => catalog.resolve(path).state === "unresolved");
      return unresolved.length === previous.size ? previous : new Set(unresolved);
    });
  }, [catalog, status]);
  const creation = useMemo<TaskReferenceCreationPort>(() => {
    const ownsFocus = () =>
      current.current.engine === engine &&
      current.current.generation === generation &&
      focusOwner.current?.engine === engine &&
      focusOwner.current.generation === generation &&
      focusOwner.current.vaultId === vaultId &&
      engine.vaultId === vaultId &&
      !browserSessionLifetime(engine.endpoint)?.signal.aborted;
    const live = () => ownsFocus() && current.current.active;
    return {
      current: live,
      focusCurrent: ownsFocus,
      prepare: async (path, signal) =>
        NoteReferenceCreateResult.parse(
          await engine.call("notes.referenceCreate", { action: "prepare", path }, { write: true, signal }),
        ),
      create: async (path, confirmation, signal) =>
        NoteReferenceCreateResult.parse(
          await engine.call("notes.referenceCreate", { action: "create", path, confirmation }, { write: true, signal }),
        ),
      cancel: async (path, confirmation) =>
        NoteReferenceCreateResult.parse(
          await engine.call("notes.referenceCreate", { action: "cancel", path, confirmation }, { write: true }),
        ),
      onCreated: (path) => {
        if (!live()) return;
        setCreatedPaths((previous) => new Set([...previous, path]));
        retryRef.current();
      },
    };
  }, [engine, generation, vaultId]);
  return (
    <>
      {subscription}
      <TaskReferenceRows
        references={references}
        status={status}
        catalog={catalog}
        resolve={resolve}
        onOpen={onOpen}
        onRetry={retry}
        {...(active && { creation })}
        createdPaths={createdPaths}
      />
    </>
  );
}
