import type { KnowledgeCapabilityInput, KnowledgeCapabilityOutput, KnowledgeRef } from "@huhu/contracts";
import {
  DialogPresence,
  type DialogPresentation,
  Badge,
  Banner,
  Button,
  Dialog,
  EmptyState,
  Field,
  IconButton,
} from "@huhu/ui";
import { DataTable, type DataTableColumn } from "@huhu/ui/data-table";
import { MasterDetailPane, type MasterDetailLayout } from "@huhu/ui/master-detail";
import { buildDiffRows } from "@huhu/ui/diff-model";
import { useCapability, useEngine, useEngineEvents, useQueryClient } from "@huhu/workbench";
import { FileText, RefreshCw, X } from "lucide-react";
import { DETAIL_BREAKPOINT, DETAIL_MASTER_WIDTH } from "./KnowledgeControls.js";
import { lazy, Suspense, useId, useMemo, useRef, useState } from "react";

type List = KnowledgeCapabilityOutput<"memory.skills.list">;
type Skill = List["skills"][number];
type Read = KnowledgeCapabilityOutput<"memory.skills.read">;
type Export = KnowledgeCapabilityOutput<"memory.skills.export">;
type Action = KnowledgeCapabilityInput<"memory.skills.review">["action"];
const DraftPreview = lazy(() =>
  import("@huhu/editor/rich").then((module) => ({ default: module.CompactMarkdownView })),
);
const states: Record<Skill["state"], string> = {
  draft: "待审核",
  approved: "已启用",
  rejected: "已拒绝",
  suspended: "已停用",
};
const reasons: Record<NonNullable<Skill["reason"]>, string> = {
  "evidence-unavailable": "来源授权、修订或证据已不可用。",
  "evidence-changed": "来源授权已变更，请重新核对证据和批准版本。",
  disabled: "已手动停用。",
  revoked: "批准已撤销。",
  "draft-missing": "工作副本已移走、无法读取或超出大小上限。",
  "unapproved-edit": "工作副本有未批准的改动，当前仍使用原批准版本。",
};
const diagnosticLabels: Record<Read["diagnostics"][number], string> = {
  format: "请检查 Agent Skills 文件名、描述与 YAML 格式。",
  section: "请补齐适用场景、环境与前提、步骤、禁用条件、验证与成功判据、失败案例。",
  "sensitive-data": "请清理疑似凭据或私人数据。",
};
const columns: DataTableColumn<Skill>[] = [
  { id: "title", header: "技能", cell: (row) => row.title },
  {
    id: "state",
    header: "状态",
    width: 96,
    cell: (row) => (
      <Badge tone={row.state === "approved" ? "success" : row.state === "draft" ? "warning" : "neutral"}>
        {states[row.state]}
      </Badge>
    ),
  },
  {
    id: "hash",
    header: "生效 hash",
    width: 132,
    cell: (row) =>
      row.state === "approved" && row.approved ? (
        <code title={row.approved.contentHash}>{row.approved.contentHash.slice(0, 12)}</code>
      ) : (
        "—"
      ),
  },
];
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
const template = "## 适用场景\n\n## 环境与前提\n\n## 步骤\n\n## 禁用条件\n\n## 验证与成功判据\n\n## 失败案例\n";

export function ProposeSkill({
  presentation,
  reference,
  close,
  saved,
}: { reference: KnowledgeRef; close(): void; saved(id: string): void } & { presentation?: DialogPresentation }) {
  const api = useEngine();
  const id = useId();
  const [title, setTitle] = useState("");
  const [draft, setDraft] = useState(template);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api.call<KnowledgeCapabilityOutput<"memory.skills.propose">>(
        "memory.skills.propose",
        { experienceRef: reference, title, draft },
        { write: true },
      );
      saved(result.skillId);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      compact
      {...(presentation ?? { open: true })}
      title="从经验新建技能草案"
      wide
      error={error || undefined}
      onClose={() => {
        if (!busy) close();
      }}
      actions={
        <>
          <Button onClick={close} disabled={busy}>
            取消
          </Button>
          <Button form={id} type="submit" variant="primary" loading={busy}>
            提交草案
          </Button>
        </>
      }
    >
      <form
        id={id}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field label="技能名称" htmlFor={id + "-title"}>
          <input
            id={id + "-title"}
            className="hu-input"
            required
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label="技能 Markdown" htmlFor={id + "-draft"}>
          <p id={id + "-help"}>写明实际验证结果，移除凭据和私人原句。审批通过后，获准的 Agent 才能读取。</p>
          <textarea
            id={id + "-draft"}
            aria-describedby={id + "-help"}
            className="hu-input"
            rows={13}
            required
            maxLength={24000}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
        </Field>
      </form>
    </Dialog>
  );
}

export function KnowledgeSkillsPanel({
  writable,
  selected,
  select,
}: {
  writable: boolean;
  selected: string | undefined;
  select(id: string | undefined): void;
}) {
  const api = useEngine();
  const cache = useQueryClient();
  const [cursor, setCursor] = useState<string>();
  const listRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<MasterDetailLayout>("split");
  function refresh() {
    setCursor(undefined);
    void cache.invalidateQueries({ queryKey: [api.vaultId, "memory.skills.list"] });
    void cache.invalidateQueries({ queryKey: [api.vaultId, "memory.skills.read"] });
  }
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged" || event.type === "vault.fileChanged") refresh();
  });
  const list = useCapability<List>("memory.skills.list", { limit: 20, ...(cursor && { cursor }) });
  return (
    <MasterDetailPane
      className="notes-kn-pane"
      masterClassName="notes-kn-master"
      breakpoint={DETAIL_BREAKPOINT}
      masterWidth={DETAIL_MASTER_WIDTH}
      open={!!selected}
      onBack={() => select(undefined)}
      backLabel="技能列表"
      resolveReturnFocus={() =>
        listRef.current?.querySelector<HTMLElement>('tr[tabindex="0"]') ??
        listRef.current?.querySelector<HTMLElement>("button")
      }
      onLayoutChange={setLayout}
      testId="knowledge-skills-pane"
      master={
        <div ref={listRef} className="notes-kn-list">
          <div className="notes-kn-toolbar">
            <h3>Skills 草案</h3>
            <div className="notes-kn-toolbar-end">
              <Button icon={RefreshCw} onClick={refresh}>
                刷新技能
              </Button>
            </div>
          </div>
          {list.error && <p role="alert">{errorMessage(list.error)}</p>}
          <DataTable
            label="技能列表"
            rows={list.error ? [] : (list.data?.skills ?? [])}
            columns={columns}
            rowKey={(row) => row.skillId}
            selectedKey={selected ?? null}
            onSelect={(row) => select(row.skillId)}
            onOpen={(row) => select(row.skillId)}
            loading={list.isLoading}
            empty={<EmptyState icon={FileText} title="没有可读技能" />}
          />
          {(cursor || list.data?.nextCursor) && (
            <div className="notes-knowledge-memory-actions">
              {cursor && <Button onClick={() => setCursor(undefined)}>回到首页</Button>}
              {list.data?.nextCursor && <Button onClick={() => setCursor(list.data?.nextCursor)}>下一页</Button>}
            </div>
          )}
        </div>
      }
      detail={
        selected ? (
          <SkillDetails
            key={selected}
            skillId={selected}
            entry={list.error ? undefined : list.data?.skills.find((row) => row.skillId === selected)}
            writable={writable}
            close={() => select(undefined)}
            showClose={layout === "split"}
          />
        ) : (
          <div className="notes-kn-empty">
            <EmptyState icon={FileText} title="选择一项技能查看审核详情" />
          </div>
        )
      }
    />
  );
}

function SkillDetails({
  skillId,
  entry,
  writable,
  close,
  showClose,
}: {
  skillId: string;
  entry?: Skill | undefined;
  writable: boolean;
  close(): void;
  showClose: boolean;
}) {
  const api = useEngine();
  const cache = useQueryClient();
  const id = useId();
  const details = useCapability<Read>("memory.skills.read", { skillId, ...(writable && { edition: "draft" }) });
  const [confirmation, setConfirmation] = useState<Pick<Read, "revision" | "contentHash">>();
  const [approved, setApproved] = useState<Read>();
  const [edit, setEdit] = useState<{ text: string; revision: string; contentHash: string }>();
  const [evidence, setEvidence] = useState<{ title: string; content?: string | undefined }>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const row = entry ?? details.data;
  const reviewDraft = details.error ? undefined : details.data;
  const changed = edit !== undefined && edit.text !== reviewDraft?.content;
  const diff = useMemo(() => {
    const current = reviewDraft?.content;
    if (
      !approved?.content ||
      current === undefined ||
      row?.state !== "approved" ||
      approved.contentHash !== row.approved?.contentHash
    )
      return;
    try {
      const { unified } = buildDiffRows(approved.content, current);
      return unified
        .filter((line) => line.kind !== "same")
        .map((line) => (line.kind === "add" ? "+ " : "− ") + line.text)
        .join("\n");
    } catch (failure) {
      return errorMessage(failure);
    }
  }, [approved, reviewDraft?.content, row?.state, row?.approved?.contentHash]);
  useEngineEvents((event) => {
    if (event.type === "knowledge.policyChanged") {
      setApproved(undefined);
      setEvidence(undefined);
      setConfirmation(undefined);
    }
  });

  async function act(action: Action | "save" | "export" | "compare", exact?: Pick<Read, "revision" | "contentHash">) {
    if (!row || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (action === "compare") {
        const version = await api.call<Read>("memory.skills.read", {
          skillId,
          edition: "active",
          revision: row.approved?.revision,
        });
        setApproved(version);
      } else if (action === "export" && row.approved) {
        const output = await api.call<Export>("memory.skills.export", { skillId, ...row.approved });
        const file = output.files[0];
        if (!file) throw new Error("没有可下载的技能文件");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([file.content], { type: "text/markdown" }));
        link.download = "SKILL.md";
        link.click();
        URL.revokeObjectURL(link.href);
        setNotice("将 SKILL.md 放入 " + skillId + " 文件夹。");
      } else if (action !== "export") {
        const usesDraft = action === "approve" || action === "reject" || action === "save";
        const contentHash = usesDraft ? (exact?.contentHash ?? reviewDraft?.contentHash) : row.approved?.contentHash;
        if (!contentHash) return;
        const expectedRevision = usesDraft ? (exact?.revision ?? reviewDraft!.revision) : row.revision;
        if (action === "save") {
          if (!edit) return;
          await api.call(
            "memory.skills.update",
            {
              skillId,
              expectedRevision: edit.revision,
              contentHash: edit.contentHash,
              draft: edit.text,
            },
            { write: true },
          );
        } else
          await api.call("memory.skills.review", { skillId, expectedRevision, contentHash, action }, { write: true });
        setEdit(undefined);
        setApproved(undefined);
        await cache.invalidateQueries({ queryKey: [api.vaultId, "memory.skills.list"] });
        await cache.invalidateQueries({ queryKey: [api.vaultId, "memory.skills.read"] });
        setNotice(action === "save" ? "草案已保存。" : "审核状态已更新。");
      }
    } catch (failure) {
      setError(errorMessage(failure));
      await details.refetch();
      await cache.invalidateQueries({ queryKey: [api.vaultId, "memory.skills.list"] });
    } finally {
      setBusy(false);
    }
  }

  if (!row)
    return (
      <section className="notes-kn-detail" aria-label="技能审核详情" tabIndex={-1} data-detail-focus>
        <header className="notes-kn-detail-head">
          {showClose && <IconButton icon={X} label="关闭技能详情" onClick={close} />}
        </header>
        <p role={details.error ? "alert" : "status"}>{details.error ? errorMessage(details.error) : "加载技能…"}</p>
      </section>
    );
  return (
    <section aria-label="技能审核详情" className="notes-kn-detail" tabIndex={-1} data-detail-focus>
      <header className="notes-kn-detail-head">
        {showClose && (
          <span className="notes-kn-detail-close">
            <IconButton icon={X} label="关闭技能详情" onClick={close} />
          </span>
        )}
        <h3>{row.title}</h3>
        <div className="notes-knowledge-memory-actions">
          <Badge tone={row.state === "approved" ? "success" : "warning"}>{states[row.state]}</Badge>
          <span className="notes-kn-meta">
            {row.revision} · {row.scope.projectId ?? row.scope.scopeId ?? "Vault"}
          </span>
        </div>
      </header>
      <div className="notes-kn-detail-body notes-kn-stack">
        {row.reason && <Banner>{reasons[row.reason]}</Banner>}
        {reviewDraft && (
          <p>
            当前内容 hash <code title={reviewDraft.contentHash}>{reviewDraft.contentHash.slice(0, 12)}</code>
          </p>
        )}
        {row.approved && (
          <p>
            批准版本 {row.approved.revision} ·{" "}
            <code title={row.approved.contentHash}>{row.approved.contentHash.slice(0, 12)}</code>
          </p>
        )}
        {reviewDraft && <p>许可证 {reviewDraft.license ?? "未声明"}</p>}
        {row.sourceRefs.length > 0 && (
          <div className="notes-knowledge-memory-actions">
            {row.sourceRefs.map((ref, index) => (
              <Button
                key={ref}
                onClick={() => {
                  setEvidence(undefined);
                  setError("");
                  void api
                    .call<KnowledgeCapabilityOutput<"knowledge.read">>("knowledge.read", { ref })
                    .then(setEvidence, (failure) => setError(errorMessage(failure)));
                }}
              >
                打开证据 {index + 1}
              </Button>
            ))}
          </div>
        )}
        {evidence && (
          <div>
            <h4>{evidence.title}</h4>
            <p className="notes-knowledge-memory-text">{evidence.content ?? "证据正文不可用。"}</p>
          </div>
        )}
        {details.error && !reviewDraft && <p role="alert">{errorMessage(details.error)}</p>}
        {writable && reviewDraft && (
          <section className="notes-kn-card">
            <h4>敏感信息与结构检查</h4>
            {!reviewDraft.diagnostics.includes("sensitive-data") && (
              <p>自动检查未发现常见凭据格式。批准前请核对私人内容。</p>
            )}
            {reviewDraft.diagnostics.map((item) => (
              <p key={item}>{diagnosticLabels[item]}</p>
            ))}
          </section>
        )}
        {reviewDraft?.content && (
          <section className="notes-kn-card notes-kn-wiki-block">
            <h4>工作副本预览</h4>
            <Suspense fallback={<p role="status">读取工作副本…</p>}>
              <DraftPreview id={id + "-draft"} value={reviewDraft.content} />
            </Suspense>
          </section>
        )}
        {reviewDraft?.content && writable && (
          <form
            id={id}
            onSubmit={(event) => {
              event.preventDefault();
              void act("save");
            }}
          >
            <Field label="待审核工作副本" htmlFor={id + "-text"}>
              <p id={id + "-help"}>先保存编辑，再批准上方显示的 hash。审核时请核对验证步骤、结果和来源。</p>
              <textarea
                id={id + "-text"}
                aria-describedby={id + "-help"}
                className="hu-input"
                rows={12}
                required
                maxLength={24000}
                value={edit?.text ?? reviewDraft.content}
                onChange={(event) =>
                  setEdit({
                    revision: edit?.revision ?? reviewDraft.revision,
                    contentHash: edit?.contentHash ?? reviewDraft.contentHash,
                    text: event.target.value,
                  })
                }
              />
            </Field>
          </form>
        )}
        {diff !== undefined && (
          <div>
            <h4>工作副本相对于批准版的差异</h4>
            <pre className="notes-knowledge-memory-text">{diff || "内容一致。"}</pre>
          </div>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && <Banner tone="danger">{error}</Banner>}
      </div>
      <footer className="notes-kn-detail-footer">
        {writable && reviewDraft && (
          <>
            <Button form={id} type="submit" disabled={busy || !changed}>
              保存草案
            </Button>
            {changed && (
              <Button disabled={busy} onClick={() => setEdit(undefined)}>
                放弃未保存编辑
              </Button>
            )}
            <Button
              variant="primary"
              onClick={() => setConfirmation({ revision: reviewDraft.revision, contentHash: reviewDraft.contentHash })}
              disabled={busy || changed || row.reason === "evidence-unavailable" || reviewDraft.diagnostics.length > 0}
            >
              批准并启用此版本
            </Button>
            <Button onClick={() => void act("reject")} disabled={busy || changed}>
              拒绝工作副本
            </Button>
          </>
        )}
        {row.approved && row.state === "approved" && (
          <>
            {writable && (
              <Button onClick={() => void act("compare")} disabled={busy}>
                对照批准版
              </Button>
            )}
            <Button onClick={() => void act("export")} disabled={busy}>
              导出批准版
            </Button>
            {writable && (
              <Button onClick={() => void act("disable")} disabled={busy}>
                停用
              </Button>
            )}
          </>
        )}
        {writable && row.approved && row.reason === "disabled" && (
          <Button onClick={() => void act("enable")} disabled={busy}>
            重新启用
          </Button>
        )}
        {writable && row.approved && (
          <Button onClick={() => void act("revoke")} disabled={busy}>
            撤销批准
          </Button>
        )}
      </footer>
      <DialogPresence>
        {(presentation) =>
          confirmation && (
            <Dialog
              compact
              {...presentation}
              title="批准这个内容 hash？"
              onClose={() => setConfirmation(undefined)}
              actions={
                <>
                  <Button onClick={() => setConfirmation(undefined)}>取消</Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setConfirmation(undefined);
                      void act("approve", confirmation);
                    }}
                  >
                    批准
                  </Button>
                </>
              }
            >
              <p>获准的 Agent 将读取此版本。后续编辑需要重新审核。</p>
              <p className="notes-knowledge-memory-text">
                <code>{confirmation.contentHash}</code>
              </p>
            </Dialog>
          )
        }
      </DialogPresence>
    </section>
  );
}
