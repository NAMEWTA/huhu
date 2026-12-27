import { decodeKnowledgeRef, type KnowledgeRef } from "@huhu/contracts";
import { formatVaultInstant } from "@huhu/contracts/vault-time";
import { DialogPresence, Badge, Banner, Button, EmptyState, IconButton } from "@huhu/ui";
import { useWorkbenchTimeZone, useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { ArrowUpRight, Check, Pencil, Quote, Trash2, X } from "lucide-react";
import { useState } from "react";
import { ForgetMemory, MemoryTimeline } from "./KnowledgeLifecycle.js";
import { ProposeSkill } from "./KnowledgeSkills.js";
import { KnowledgeReference } from "./KnowledgeSearchResults.js";
import { KnowledgeTabs, MemoryStateBadge, MemoryTypeBadge } from "./KnowledgeControls.js";
import { MemoryEvidence } from "./KnowledgeMemoryEvidence.js";
import { type Details, type Source, message } from "./knowledge-memory-view-model.js";
import { useMemoryEdit } from "./useMemoryEdit.js";

export function MemoryDetails({
  reference,
  historical,
  reviewing,
  writable: mayWrite,
  select,
  close,
  showClose,
  core,
  sources,
  sourceAction,
  open,
  notice,
  skill,
  forgotten,
}: {
  reference: KnowledgeRef;
  historical: boolean;
  reviewing: boolean;
  writable: boolean;
  select(ref: KnowledgeRef | undefined): void;
  close(): void;
  /** The pane's own back button replaces the close button when the detail is pushed over the list. */
  showClose: boolean;
  core: boolean;
  sources: ReadonlyMap<string, Source>;
  sourceAction(path: string, action: "purposes" | "delete"): void;
  open(path: string, locate?: string): void;
  notice(text: string): void;
  skill(id: string): void;
  forgotten(id: string): void;
}) {
  const { zone } = useWorkbenchTimeZone();
  const api = useEngine();
  const qc = useQueryClient();
  const details = useCapability<Details>("knowledge.read", {
    ref: reference,
    freshness: historical ? "allow_stale" : "required",
  });
  const [revision, setRevision] = useState<KnowledgeRef>();
  const [proposingSkill, setProposingSkill] = useState(false);
  const [forget, setForget] = useState(false);
  const [suppress, setSuppress] = useState(false);
  const [tab, setTab] = useState<"overview" | "evidence" | "timeline">("overview");
  const [latest, setLatest] = useState<Details>();
  const loaded = details.error ? undefined : (latest ?? details.data);
  const changed = !!loaded && (loaded.trust.status === "candidate") !== reviewing;
  const value = changed ? undefined : loaded;
  const readOnly =
    historical || !!value?.historical || value?.trust.status === "superseded" || value?.freshness.state === "stale";
  const writable = mayWrite && !readOnly;
  const candidate = value?.trust.status === "candidate";
  const replacement = value?.evidence.find(
    ({ relation, ref }) => relation === "contradicts" && decodeKnowledgeRef(ref).kind === "memory",
  );
  const prior = useCapability<Details>("knowledge.read", replacement ? { ref: replacement.ref } : {}, {
    enabled: candidate && !!replacement,
  });
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || event.type === "engine.closing") select(undefined);
  });

  const { editDialog, beginEdit, editing, comparison, busy, error, write, review } = useMemoryEdit({
    api,
    qc,
    zone,
    value,
    reference,
    writable,
    replacement: !!replacement,
    prior: prior.data,
    select,
    notice,
    setLatest,
  });
  return (
    <section
      className="notes-kn-detail"
      aria-label={candidate ? "候选详情" : "记忆详情"}
      tabIndex={-1}
      data-detail-focus
    >
      <header className="notes-kn-detail-head">
        {showClose && (
          <span className="notes-kn-detail-close">
            <IconButton label="关闭详情" icon={X} onClick={close} />
          </span>
        )}
        {value && !candidate && (
          <>
            <div className="notes-knowledge-memory-actions">
              <MemoryTypeBadge item={value} />
              <MemoryStateBadge item={value} />
              {readOnly && <Badge tone="warning">历史修订 · 只读</Badge>}
              {!readOnly && core && value.trust.status === "active" && <Badge tone="violet">核心</Badge>}
            </div>
            <h3 className="notes-knowledge-memory-text">{value.content ?? value.title}</h3>
            <p className="notes-kn-meta">
              <code>
                {value.id} · {value.revision}
              </code>
            </p>
            <div className="notes-knowledge-memory-actions">
              {writable && value.trust.status === "active" && (
                <>
                  <Button icon={Pencil} onClick={beginEdit}>
                    更正…
                  </Button>
                  <Button icon={Trash2} onClick={() => setForget(true)}>
                    遗忘…
                  </Button>
                </>
              )}
              {!readOnly && value.path && (
                <Button icon={ArrowUpRight} onClick={() => open(value.path!)}>
                  在编辑器中打开
                </Button>
              )}
              {core && writable && value.trust.status === "active" && (
                <Button variant="ghost" loading={busy} onClick={() => void write("memory.core.remove", {})}>
                  移出核心
                </Button>
              )}
              {writable &&
                value.trust.status === "active" &&
                value.memoryType === "experience" &&
                value.sourceRefs.length > 0 && (
                  <Button variant="ghost" onClick={() => setProposingSkill(true)}>
                    新建技能草案…
                  </Button>
                )}
            </div>
          </>
        )}
      </header>
      {!value ? (
        <div className="notes-kn-detail-body">
          <p role={details.error || changed ? "alert" : "status"}>
            {details.error ? message(details.error) : changed ? "审核状态已变化，请返回列表重新选择。" : "加载记忆…"}
          </p>
        </div>
      ) : candidate ? (
        <>
          <div className="notes-kn-detail-body notes-kn-stack">
            <section className="notes-kn-card">
              <h4>1. 来源原句</h4>
              {value.sourceRefs[0] ? (
                <MemoryEvidence
                  reference={value.sourceRefs[0]}
                  sourceInfo={sources.get(decodeKnowledgeRef(value.sourceRefs[0]).id)}
                  open={open}
                />
              ) : (
                <p className="notes-kn-meta">没有可读取的来源引用。</p>
              )}
              {value.evidenceStatus === "partial" && <Banner>部分来源不可读取，请逐条核对后裁决。</Banner>}
            </section>
            <section className="notes-kn-card">
              <h4>2. 候选内容</h4>
              <p className="notes-knowledge-memory-text">{value.content ?? value.title}</p>
              <div className="notes-knowledge-memory-actions">
                <MemoryTypeBadge item={value} />
                <MemoryStateBadge item={value} />
              </div>
            </section>
            <section className="notes-kn-card">
              <h4>3. 与现有记忆差异</h4>
              {replacement ? (
                <>
                  <Banner>与现有记忆冲突。接纳时选择更正旧版或保留争议。</Banner>
                  {prior.error && <p role="alert">{message(prior.error)}</p>}
                  {comparison !== undefined && (
                    <pre className="notes-knowledge-memory-text" aria-label="候选与既有内容的差异">
                      {comparison || "正文一致。"}
                    </pre>
                  )}
                </>
              ) : (
                <p className="notes-kn-meta">没有需要替换的现有记忆。</p>
              )}
            </section>
            {error && !editing && <Banner tone="danger">{error}</Banner>}
          </div>
          {writable && (
            <footer className="notes-kn-detail-footer">
              <Button
                variant="primary"
                icon={Check}
                loading={busy}
                onClick={() => review(replacement ? "replace" : undefined)}
              >
                {replacement ? "接纳并更正" : "接纳"}
              </Button>
              {replacement && (
                <Button disabled={busy} onClick={() => review("keep")}>
                  接纳并保留争议
                </Button>
              )}
              <Button icon={Pencil} disabled={busy} onClick={beginEdit}>
                修改后接纳…
              </Button>
              <Button
                disabled={busy}
                onClick={() => void write("memory.review", { action: "reject", suppressRepeat: suppress })}
              >
                拒绝
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => setForget(true)}>
                遗忘…
              </Button>
              <label className="notes-kn-switch-row">
                <input type="checkbox" checked={suppress} onChange={(event) => setSuppress(event.target.checked)} />{" "}
                阻止重复提案
              </label>
            </footer>
          )}
        </>
      ) : (
        <>
          <KnowledgeTabs<typeof tab>
            label="记忆详情分区"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "overview", label: "概览" },
              { id: "evidence", label: "证据", count: value.sourceRefs.length },
              { id: "timeline", label: "时间线" },
            ]}
          />
          <div
            className="notes-kn-detail-body notes-kn-stack"
            role="tabpanel"
            aria-label={{ overview: "概览", evidence: "证据", timeline: "时间线" }[tab]}
            tabIndex={0}
          >
            {error && !editing && <Banner tone="danger">{error}</Banner>}
            {tab === "overview" && (
              <>
                {value.trust.epistemic === "disputed" && <Banner>这条记忆存在争议。</Banner>}
                <dl className="notes-kn-facts">
                  <dt>有效时间</dt>
                  <dd>
                    {value.time.validFrom ? formatVaultInstant(value.time.validFrom, zone) : "未指定"} 至{" "}
                    {value.time.validTo ? formatVaultInstant(value.time.validTo, zone) : "未设结束"}
                  </dd>
                  <dt>获知时间</dt>
                  <dd>{formatVaultInstant(value.time.recordedAt, zone)}</dd>
                  <dt>独立证据</dt>
                  <dd>{value.rootEvidenceIds.length} 条</dd>
                  <dt>适用范围</dt>
                  <dd>{Object.values(value.applicability.scope).join(" · ") || "当前资料库"}</dd>
                  <dt>保存依据</dt>
                  <dd>
                    {value.trust.confirmed ? "所有者已确认" : "来源提供"}
                    {value.applicability.condition ? " · " + value.applicability.condition : ""}
                  </dd>
                  {value.path && (
                    <>
                      <dt>文件</dt>
                      <dd>
                        <code>{value.path}</code>
                      </dd>
                    </>
                  )}
                </dl>
              </>
            )}
            {tab === "evidence" && (
              <>
                {value.evidenceStatus === "partial" && <Banner>部分来源已失联或无权读取。</Banner>}
                {value.sourceRefs.length ? (
                  value.sourceRefs.map((ref) => (
                    <MemoryEvidence key={ref} reference={ref} historical={readOnly} open={open} memoryId={value.id} />
                  ))
                ) : (
                  <EmptyState icon={Quote} title="没有来源原句" />
                )}
              </>
            )}
            {tab === "timeline" && <MemoryTimeline reference={value.ref} select={setRevision} />}
          </div>
        </>
      )}
      {editDialog}
      <DialogPresence>
        {(presentation) =>
          revision && (
            <KnowledgeReference
              key={revision}
              presentation={presentation}
              reference={revision}
              historical
              close={() => setRevision(undefined)}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          writable &&
          proposingSkill &&
          value && (
            <ProposeSkill
              presentation={presentation}
              reference={value.ref}
              close={() => setProposingSkill(false)}
              saved={skill}
            />
          )
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          writable &&
          forget &&
          value && (
            <ForgetMemory
              presentation={presentation}
              item={value}
              sourceAction={sourceAction}
              close={() => setForget(false)}
              forgotten={(id) => {
                void qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.search"] });
                void qc.invalidateQueries({ queryKey: [api.vaultId, "memory.cleanup.list"] });
                void qc.invalidateQueries({ queryKey: [api.vaultId, "knowledge.context.get"] });
                forgotten(id);
              }}
            />
          )
        }
      </DialogPresence>
    </section>
  );
}
